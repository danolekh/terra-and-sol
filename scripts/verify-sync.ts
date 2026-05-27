/**
 * Read-only integrity sweep for the local-D1 → prod (remote D1 + R2) mirror.
 *
 * Node-side checks (this script):
 *   1. Local D1 (.wrangler/state) per-table row counts — the baseline the prod
 *      mirror was built from.
 *   2. Image-reference integrity: every media_assets.storage_key + each
 *      variants[].key exists as an object in R2 (prod) — and MinIO if it's up.
 *      Reports missing (broken images) and orphans (bloat).
 *
 * Remote D1 counts + PRAGMA foreign_key_check + products_fts parity are run
 * separately via `wrangler d1 execute --remote --command` (see runbook) and
 * compared against the local counts printed here. Postgres is intentionally
 * NOT consulted (being retired; PG→D1 fidelity was confirmed at mirror time
 * by pg-to-d1's own foreign_key_check).
 *
 * Usage: tsx scripts/verify-sync.ts
 */
import { config as loadEnv } from "dotenv";
import Database from "better-sqlite3";
import { globSync } from "node:fs";
import { S3Client, ListObjectsV2Command } from "@aws-sdk/client-s3";

loadEnv({ path: [".env.local", ".env"] });

function need(name: string): string {
  const v = process.env[name];
  if (!v) throw new Error(`${name} not set in .env`);
  return v;
}

// Same table set as pg-to-d1.ts (excludes the products_fts virtual table).
const TABLES = [
  "categories", "artisans", "users", "media_assets", "carts",
  "attribute_values", "products", "variants", "category_attributes",
  "product_attributes", "variant_attributes", "product_images",
  "product_image_filters", "artisan_images", "artisan_hours", "artisan_qa",
  "category_facet_indexes", "cart_items", "sessions", "reviews", "favorites",
  "addresses", "email_preferences", "orders", "order_items",
] as const;

function findLocalD1File(): string {
  const matches = globSync(
    ".wrangler/state/v3/d1/miniflare-D1DatabaseObject/*.sqlite",
  ).filter((p) => !p.endsWith("metadata.sqlite"));
  if (matches.length === 0) throw new Error("No local D1 SQLite file found.");
  if (matches.length > 1) throw new Error(`Ambiguous D1 file: ${matches.join(", ")}`);
  return matches[0];
}

function reportLocalCounts(): void {
  console.log("=== Local D1 row counts (mirror baseline) ===");
  const sqlite = new Database(findLocalD1File(), { readonly: true });
  try {
    // products_fts parity is checkable locally too.
    const tables = [...TABLES, "products_fts"];
    for (const t of tables) {
      let n = -1;
      try {
        n = (sqlite.prepare(`SELECT count(*) c FROM "${t}"`).get() as { c: number }).c;
      } catch { n = -1; }
      console.log(t.padEnd(24) + String(n).padStart(8));
    }
    const fk = sqlite.prepare("PRAGMA foreign_key_check").all();
    console.log(`\nlocal foreign_key_check: ${fk.length === 0 ? "clean" : `${fk.length} VIOLATIONS`}`);
  } finally {
    sqlite.close();
  }
}

async function listAllKeys(client: S3Client, bucket: string): Promise<Set<string>> {
  const keys = new Set<string>();
  let token: string | undefined;
  do {
    const resp = await client.send(
      new ListObjectsV2Command({ Bucket: bucket, ContinuationToken: token }),
    );
    for (const o of resp.Contents ?? []) if (o.Key) keys.add(o.Key);
    token = resp.IsTruncated ? resp.NextContinuationToken : undefined;
  } while (token);
  return keys;
}

function referencedKeys(): { keys: Set<string>; assetCount: number } {
  const sqlite = new Database(findLocalD1File(), { readonly: true });
  try {
    const rows = sqlite
      .prepare("SELECT storage_key, variants FROM media_assets")
      .all() as Array<{ storage_key: string; variants: string | null }>;
    const keys = new Set<string>();
    for (const r of rows) {
      keys.add(r.storage_key);
      if (r.variants) {
        try {
          for (const v of JSON.parse(r.variants) as Array<{ key: string }>) {
            if (v?.key) keys.add(v.key);
          }
        } catch { /* ignore malformed */ }
      }
    }
    return { keys, assetCount: rows.length };
  } finally {
    sqlite.close();
  }
}

async function imageIntegrity(): Promise<void> {
  const { keys, assetCount } = referencedKeys();
  console.log(`\n=== Image-reference integrity (${assetCount} assets → ${keys.size} keys) ===`);

  const stores: Array<{ label: string; make: () => { client: S3Client; bucket: string } }> = [
    {
      label: "R2 (prod)",
      make: () => ({
        bucket: need("R2_BUCKET"),
        client: new S3Client({
          endpoint: need("R2_ENDPOINT"),
          region: "auto",
          credentials: { accessKeyId: need("R2_ACCESS_KEY_ID"), secretAccessKey: need("R2_SECRET_ACCESS_KEY") },
        }),
      }),
    },
    {
      label: "MinIO (local)",
      make: () => ({
        bucket: need("S3_BUCKET"),
        client: new S3Client({
          endpoint: need("S3_ENDPOINT"),
          region: need("S3_REGION"),
          forcePathStyle: true,
          credentials: { accessKeyId: need("S3_ACCESS_KEY"), secretAccessKey: need("S3_SECRET_KEY") },
        }),
      }),
    },
  ];

  for (const s of stores) {
    try {
      const { client, bucket } = s.make();
      const have = await listAllKeys(client, bucket);
      const missing = [...keys].filter((k) => !have.has(k));
      const orphans = [...have].filter((k) => !keys.has(k));
      console.log(
        `${s.label}: ${have.size} objects | missing(broken): ${missing.length} | orphans(bloat): ${orphans.length}`,
      );
      if (missing.length) {
        console.log("  MISSING:\n    " + missing.slice(0, 10).join("\n    ") + (missing.length > 10 ? `\n    …+${missing.length - 10}` : ""));
      }
    } catch (err) {
      console.log(`${s.label}: skipped (${(err as Error).message.split("\n")[0]})`);
    }
  }
}

async function main(): Promise<void> {
  reportLocalCounts();
  await imageIntegrity();
}

main().catch((err) => {
  console.error("verify-sync failed:", err);
  process.exitCode = 1;
});
