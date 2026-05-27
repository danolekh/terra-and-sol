/**
 * Push the local D1 database to the remote (prod) D1, table-by-table in
 * dependency order. Replaces the retired Postgres → `pg-to-d1` deploy path now
 * that the seeds author directly into the local D1 file.
 *
 * Why per-table, parents-first: `wrangler d1 export` emits tables in a
 * non-topological order and D1's chunked remote execute does NOT honor
 * `PRAGMA defer_foreign_keys` across chunks, so one combined dump fails on FK
 * constraints. Loading each table on its own, in dependency order, keeps every
 * cross-table FK satisfied; the two self-referential tables (categories,
 * attribute_values) are small enough to load as a single deferred statement.
 * `products_fts` repopulates automatically via its INSERT/UPDATE/DELETE
 * triggers as `products` rows load — never export/import the fts5 table.
 *
 * Dry-run by default: exports every table locally and prints what it would do.
 * Pass --execute to wipe the remote and reload it (FULL MIRROR — only run when
 * prod is meant to be a pure copy of local).
 *
 * Usage:
 *   tsx scripts/push-to-prod.ts            # dry-run (safe; exports only)
 *   tsx scripts/push-to-prod.ts --execute  # wipe remote + reload from local
 */
import { execFileSync } from "node:child_process";
import { mkdirSync, rmSync } from "node:fs";

const DB = "terra-sol-db";
const OUT_DIR = ".d1push";

// Parent → child order (same as the seed/insert order). FKs stay satisfied
// because every parent table is fully loaded before its children.
const TABLES = [
  "categories", "artisans", "users", "media_assets", "carts",
  "attribute_values", "products", "variants", "category_attributes",
  "product_attributes", "variant_attributes", "product_images",
  "product_image_filters", "artisan_images", "category_images",
  "artisan_hours", "artisan_qa",
  "category_facet_indexes", "cart_items", "sessions", "reviews", "favorites",
  "addresses", "email_preferences", "orders", "order_items",
] as const;

function wrangler(args: string[]): void {
  // All args here are single tokens (table names / space-free file paths), so
  // shell concatenation on Windows is safe.
  execFileSync("npx", ["wrangler", ...args], { stdio: "inherit", shell: true });
}

function main(): void {
  const execute = process.argv.includes("--execute");

  rmSync(OUT_DIR, { recursive: true, force: true });
  mkdirSync(OUT_DIR, { recursive: true });

  console.log(`Exporting ${TABLES.length} tables from local D1 → ${OUT_DIR}/ ...`);
  for (const t of TABLES) {
    wrangler(["d1", "export", DB, "--local", "--no-schema", "--table", t, "--output", `${OUT_DIR}/${t}.sql`]);
  }

  if (!execute) {
    console.log(
      "\nDry-run complete (no remote changes). Re-run with --execute to wipe the\n" +
        "remote D1 and reload it from these files.",
    );
    return;
  }

  console.log("\nWiping remote D1 (child→parent) ...");
  wrangler(["d1", "execute", DB, "--remote", "--yes", "--file", "scripts/wipe-remote-d1.sql"]);

  console.log("Loading tables into remote D1 (parent→child) ...");
  for (const t of TABLES) {
    wrangler(["d1", "execute", DB, "--remote", "--yes", "--file", `${OUT_DIR}/${t}.sql`]);
  }

  console.log("\nDone. Remote D1 now mirrors local. (Run sync-minio-to-r2 for image bytes.)");
}

main();
