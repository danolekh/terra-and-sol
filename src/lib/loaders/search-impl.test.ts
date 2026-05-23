import { describe, expect, test } from "vitest";
import { eq, sql } from "drizzle-orm";
import { products } from "#/db/schema";
import type { Db } from "#/db/with-db.server";
import {
  createTestDb,
  seedCategory,
  seedProduct,
  type TestDb,
} from "#/test/test-db";
import { buildFtsMatch, searchProductsImpl } from "./search-impl";

// The test DB driver (better-sqlite3) and the production driver (D1) have
// matching runtime APIs but distinct TS types. Cast at the call boundary.
const asDb = (db: TestDb) => db as unknown as Db;

async function setup() {
  const { db } = createTestDb();
  await seedCategory(db, { id: "cat-bowls", name: "Bowls", slug: "bowls" });
  await seedCategory(db, { id: "cat-plates", name: "Plates", slug: "plates" });
  return db;
}

describe("buildFtsMatch", () => {
  test("returns null for empty input", () => {
    expect(buildFtsMatch("")).toBeNull();
  });

  test("returns null for whitespace-only input", () => {
    expect(buildFtsMatch("   \t\n  ")).toBeNull();
  });

  test("returns null when only FTS specials are supplied", () => {
    expect(buildFtsMatch('"*():')).toBeNull();
  });

  test("single token becomes a prefix-matched quoted clause", () => {
    expect(buildFtsMatch("bowl")).toBe('"bowl"*');
  });

  test("multi-token input is AND-joined", () => {
    expect(buildFtsMatch("sand bowl")).toBe('"sand"* AND "bowl"*');
  });

  test("input is lowercased", () => {
    expect(buildFtsMatch("BOWL Plate")).toBe('"bowl"* AND "plate"*');
  });

  test("FTS specials are stripped and surviving tokens preserved", () => {
    expect(buildFtsMatch('bowl"*():')).toBe('"bowl"*');
  });
});

describe("searchProductsImpl", () => {
  test("returns no products for a query that buildFtsMatch rejects", async () => {
    const db = await setup();
    await seedProduct(db, {
      id: "p1",
      name: "Bowl",
      slug: "bowl",
      categoryId: "cat-bowls",
    });
    const result = await searchProductsImpl(asDb(db), { q: '"*():' });
    expect(result.products).toEqual([]);
  });

  test("prefix matching finds 'Bowl' from query 'bow'", async () => {
    const db = await setup();
    await seedProduct(db, {
      id: "p1",
      name: "Hand-Pressed Sand Bowl",
      slug: "sand-bowl",
      categoryId: "cat-bowls",
    });
    const { products: results } = await searchProductsImpl(asDb(db), {
      q: "bow",
    });
    expect(results.map((p) => p.slug)).toEqual(["sand-bowl"]);
  });

  test("multi-token query requires every token (AND)", async () => {
    const db = await setup();
    await seedProduct(db, {
      id: "p1",
      name: "Sand Bowl",
      slug: "sand-bowl",
      categoryId: "cat-bowls",
    });
    await seedProduct(db, {
      id: "p2",
      name: "Stone Plate",
      slug: "stone-plate",
      categoryId: "cat-plates",
    });
    await seedProduct(db, {
      id: "p3",
      name: "Sand Castle Ornament",
      slug: "sand-castle",
      categoryId: "cat-plates",
    });
    const { products: results } = await searchProductsImpl(asDb(db), {
      q: "sand bowl",
    });
    expect(results.map((p) => p.slug)).toEqual(["sand-bowl"]);
  });

  test("query is case-insensitive", async () => {
    const db = await setup();
    await seedProduct(db, {
      id: "p1",
      name: "Bowl",
      slug: "bowl",
      categoryId: "cat-bowls",
    });
    const { products: results } = await searchProductsImpl(asDb(db), {
      q: "BOWL",
    });
    expect(results.map((p) => p.slug)).toEqual(["bowl"]);
  });

  test("returns empty array when nothing matches", async () => {
    const db = await setup();
    await seedProduct(db, {
      id: "p1",
      name: "Bowl",
      slug: "bowl",
      categoryId: "cat-bowls",
    });
    const result = await searchProductsImpl(asDb(db), {
      q: "xyzqnotaword",
    });
    expect(result.products).toEqual([]);
  });

  test("honours the limit parameter", async () => {
    const db = await setup();
    for (let i = 0; i < 10; i++) {
      await seedProduct(db, {
        id: `p${i}`,
        name: `Bowl ${i}`,
        slug: `bowl-${i}`,
        categoryId: "cat-bowls",
      });
    }
    const { products: results } = await searchProductsImpl(asDb(db), {
      q: "bowl",
      limit: 3,
    });
    expect(results).toHaveLength(3);
  });

  test("each result row carries id, name, slug, card, price, sku", async () => {
    const db = await setup();
    await seedProduct(db, {
      id: "p1",
      name: "Bowl",
      slug: "bowl",
      categoryId: "cat-bowls",
      price: "42.00",
      sku: "BOWL-1",
    });
    const { products: results } = await searchProductsImpl(asDb(db), {
      q: "bowl",
    });
    expect(results).toHaveLength(1);
    const row = results[0]!;
    expect(row).toMatchObject({
      id: "p1",
      name: "Bowl",
      slug: "bowl",
      price: "42",
      sku: "BOWL-1",
    });
    // No images seeded, so pickImage returns null and the card is null.
    expect(row.card).toBeNull();
  });

  test("INSERT trigger keeps products_fts in sync", async () => {
    const db = await setup();
    expect(
      (await searchProductsImpl(asDb(db), { q: "bowl" })).products,
    ).toEqual([]);
    await seedProduct(db, {
      id: "p1",
      name: "Bowl",
      slug: "bowl",
      categoryId: "cat-bowls",
    });
    const { products: results } = await searchProductsImpl(asDb(db), {
      q: "bowl",
    });
    expect(results.map((p) => p.slug)).toEqual(["bowl"]);
  });

  test("UPDATE OF name trigger refreshes the index", async () => {
    const db = await setup();
    await seedProduct(db, {
      id: "p1",
      name: "Old Name",
      slug: "p1",
      categoryId: "cat-bowls",
    });
    expect(
      (await searchProductsImpl(asDb(db), { q: "old" })).products.map(
        (p) => p.slug,
      ),
    ).toEqual(["p1"]);

    await db
      .update(products)
      .set({ name: "New Title" })
      .where(eq(products.id, "p1"));

    expect(
      (await searchProductsImpl(asDb(db), { q: "old" })).products,
    ).toEqual([]);
    expect(
      (await searchProductsImpl(asDb(db), { q: "new" })).products.map(
        (p) => p.slug,
      ),
    ).toEqual(["p1"]);
  });

  test("DELETE trigger removes the row from the index", async () => {
    const db = await setup();
    await seedProduct(db, {
      id: "p1",
      name: "Bowl",
      slug: "bowl",
      categoryId: "cat-bowls",
    });
    expect(
      (await searchProductsImpl(asDb(db), { q: "bowl" })).products,
    ).toHaveLength(1);
    // Cascade through variants → product to exercise the AFTER DELETE trigger.
    await db.delete(products).where(eq(products.id, "p1"));
    // Sanity: the FTS row should be gone too. Probe directly to make the
    // failure mode obvious if the trigger ever stops firing.
    const ftsRows = await db.all<{ c: number }>(sql`
      SELECT count(*) AS c FROM products_fts WHERE product_id = 'p1'
    `);
    expect(ftsRows[0]!.c).toBe(0);
    expect(
      (await searchProductsImpl(asDb(db), { q: "bowl" })).products,
    ).toEqual([]);
  });
});
