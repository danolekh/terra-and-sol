/**
 * Reorder dump.sql so INSERTs come in topological FK order. D1 remote
 * doesn't honor `PRAGMA defer_foreign_keys` across `wrangler d1 execute
 * --file`, so the alphabetical wrangler export fails on FK constraints.
 */
import { readFileSync, writeFileSync } from "node:fs";

const TOPO_ORDER = [
  "categories", "artisans", "users", "media_assets", "carts",
  "attribute_values",
  "products", "variants",
  "category_attributes", "product_attributes", "variant_attributes",
  "product_images", "product_image_filters",
  "artisan_images", "artisan_hours", "artisan_qa",
  "category_facet_indexes",
  "cart_items", "sessions", "reviews", "favorites",
  "addresses", "email_preferences",
  "orders", "order_items",
  // sqlite-managed counter for AUTOINCREMENT columns. Has no FKs; ordering
  // among system tables doesn't matter, but sqlite_sequence rows must be
  // present so future inserts don't collide with the migrated ids.
  "sqlite_sequence",
];

const src = readFileSync("dump.sql", "utf8");
const lines = src.split(/\r?\n/);

const pragmas: string[] = [];
const byTable: Record<string, string[]> = Object.fromEntries(
  TOPO_ORDER.map((t) => [t, []]),
);
const unknown: string[] = [];

const insertRe = /^INSERT INTO "([^"]+)"/;
for (const line of lines) {
  if (line.startsWith("PRAGMA")) {
    pragmas.push(line);
    continue;
  }
  const m = insertRe.exec(line);
  if (!m) continue;
  const table = m[1];
  if (byTable[table]) byTable[table].push(line);
  else unknown.push(line);
}

if (unknown.length > 0) {
  console.error(`Unknown table(s) in dump:\n${unknown.slice(0, 3).join("\n")}`);
  process.exit(1);
}

const out: string[] = [];
out.push(...pragmas);
for (const table of TOPO_ORDER) {
  if (byTable[table].length === 0) continue;
  out.push(`-- ${table} (${byTable[table].length} rows)`);
  out.push(...byTable[table]);
}
writeFileSync("dump.ordered.sql", out.join("\n") + "\n");
console.log(`wrote dump.ordered.sql with ${out.length} lines`);
