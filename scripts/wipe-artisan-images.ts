/**
 * One-off wipe of ALL artisan images on the local authoring side, so the
 * artisan scope can be re-ingested from scratch.
 *
 * Clears three things:
 *   1. Postgres — `artisan_images` rows + the `media_assets` they reference
 *      (artisan assets are always keyed `artisans/<slug>/<uuid>.<ext>`, so the
 *      LIKE never touches `products/%` assets). artisan_images is deleted
 *      first because its media_asset_id FK is onDelete: restrict.
 *   2. MinIO — every object under the `artisans/` prefix (originals +
 *      `_w<width>.webp` variants), so no orphans get carried to R2 later.
 *   3. Disk — renames `artisans/<slug>/<slot>.uploaded.<ext>` back to
 *      `<slot>.<ext>` so `findSourceFile` (scripts/lib/ingest-one.ts) picks
 *      them up again on the next `ingest:images artisans` run.
 *
 * After this, run:  npm run db:seed:artisans  &&  npm run ingest:images artisans
 *
 * Usage: tsx scripts/wipe-artisan-images.ts
 */
import { config as loadEnv } from "dotenv";
import Database from "better-sqlite3";
import { findLocalD1File } from "./lib/d1-db";
import {
  S3Client,
  ListObjectsV2Command,
  DeleteObjectsCommand,
} from "@aws-sdk/client-s3";
import { existsSync, readdirSync, renameSync } from "node:fs";
import { extname, join, resolve } from "node:path";

loadEnv({ path: [".env.local", ".env"] });

function need(name: string): string {
  const v = process.env[name];
  if (!v) throw new Error(`${name} not set in .env`);
  return v;
}

const ARTISANS_ROOT = "artisans";
const ARTISAN_KEY_PREFIX = "artisans/";

const s3 = new S3Client({
  endpoint: need("S3_ENDPOINT"),
  region: need("S3_REGION"),
  credentials: {
    accessKeyId: need("S3_ACCESS_KEY"),
    secretAccessKey: need("S3_SECRET_KEY"),
  },
  forcePathStyle: true, // MinIO requires path-style addressing
});
const S3_BUCKET = need("S3_BUCKET");

function wipeD1(): void {
  const sqlite = new Database(findLocalD1File());
  sqlite.pragma("foreign_keys = ON");
  try {
    // Delete children first (artisan_images), then the now-unreferenced
    // artisan media_assets. Product assets (products/ keys) are untouched.
    const imgs = sqlite.prepare("DELETE FROM artisan_images").run();
    const assets = sqlite
      .prepare("DELETE FROM media_assets WHERE storage_key LIKE ?")
      .run(`${ARTISAN_KEY_PREFIX}%`);
    console.log(
      `  local D1: deleted ${imgs.changes} artisan_images, ${assets.changes} media_assets`,
    );
  } finally {
    sqlite.close();
  }
}

async function wipeMinio(): Promise<void> {
  const keys: string[] = [];
  let token: string | undefined;
  do {
    const resp = await s3.send(
      new ListObjectsV2Command({
        Bucket: S3_BUCKET,
        Prefix: ARTISAN_KEY_PREFIX,
        ContinuationToken: token,
      }),
    );
    for (const o of resp.Contents ?? []) {
      if (o.Key) keys.push(o.Key);
    }
    token = resp.IsTruncated ? resp.NextContinuationToken : undefined;
  } while (token);

  if (keys.length === 0) {
    console.log("  MinIO: nothing under artisans/ to delete");
    return;
  }

  // DeleteObjects accepts up to 1000 keys per call.
  for (let i = 0; i < keys.length; i += 1000) {
    const batch = keys.slice(i, i + 1000);
    await s3.send(
      new DeleteObjectsCommand({
        Bucket: S3_BUCKET,
        Delete: { Objects: batch.map((Key) => ({ Key })), Quiet: true },
      }),
    );
  }
  console.log(`  MinIO: deleted ${keys.length} objects under artisans/`);
}

function resetUploadedMarkers(): void {
  const root = resolve(ARTISANS_ROOT);
  if (!existsSync(root)) {
    console.log(`  Disk: ${root} does not exist, nothing to reset`);
    return;
  }

  let renamed = 0;
  for (const entry of readdirSync(root, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue;
    const dir = join(root, entry.name);
    for (const file of readdirSync(dir)) {
      const ext = extname(file);
      const stem = file.slice(0, file.length - ext.length);
      if (!stem.endsWith(".uploaded")) continue;
      const target = `${stem.slice(0, -".uploaded".length)}${ext}`;
      const targetPath = join(dir, target);
      if (existsSync(targetPath)) {
        console.warn(
          `    · skip ${entry.name}/${file} — ${target} already exists`,
        );
        continue;
      }
      renameSync(join(dir, file), targetPath);
      renamed += 1;
    }
  }
  console.log(`  Disk: reset ${renamed} *.uploaded.* markers`);
}

async function main(): Promise<void> {
  console.log("Wiping all artisan images (local D1 + MinIO + disk markers)...");
  wipeD1();
  await wipeMinio();
  resetUploadedMarkers();
  console.log(
    "\nDone. Now run: npm run db:seed:artisans && npm run ingest:images artisans",
  );
}

main().catch((err) => {
  console.error("wipe failed:", err);
  process.exitCode = 1;
});
