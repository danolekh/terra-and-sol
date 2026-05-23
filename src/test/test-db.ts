import Database from "better-sqlite3";
import { drizzle } from "drizzle-orm/better-sqlite3";
import * as fs from "node:fs";
import * as path from "node:path";
import * as schema from "#/db/schema";
import { relations } from "#/db/relations";
import { categories, products, variants } from "#/db/schema";

const MIGRATIONS = [
  "drizzle/20260522144345_initial/migration.sql",
  "drizzle/20260523081426_search_index_fts5/migration.sql",
];

export type TestDb = ReturnType<typeof drizzle<typeof schema, typeof relations>>;

export function createTestDb(): { db: TestDb; sqlite: Database.Database } {
  const sqlite = new Database(":memory:");
  sqlite.pragma("foreign_keys = ON");
  for (const rel of MIGRATIONS) {
    const abs = path.resolve(rel);
    const sql = fs.readFileSync(abs, "utf8");
    for (const stmt of sql.split("--> statement-breakpoint")) {
      const trimmed = stmt.trim();
      if (trimmed) {
        try {
          sqlite.exec(trimmed);
        } catch (err) {
          console.error("[test-db] failed stmt:", trimmed.slice(0, 200));
          throw err;
        }
      }
    }
  }
  const drizzleDb = drizzle({ client: sqlite, schema, relations });
  return { db: drizzleDb, sqlite };
}

export async function seedCategory(
  db: TestDb,
  row: { id: string; name: string; slug: string },
): Promise<void> {
  await db.insert(categories).values(row);
}

export async function seedProduct(
  db: TestDb,
  row: {
    id: string;
    name: string;
    slug: string;
    categoryId: string;
    price?: string;
    sku?: string;
  },
): Promise<void> {
  await db.insert(products).values({
    id: row.id,
    name: row.name,
    slug: row.slug,
    categoryId: row.categoryId,
  });
  await db.insert(variants).values({
    id: `${row.id}-v1`,
    sku: row.sku ?? `${row.id.toUpperCase()}-V1`,
    productId: row.id,
    price: row.price ?? "30.00",
  });
}
