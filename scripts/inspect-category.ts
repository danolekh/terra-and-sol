/**
 * Inspect categories in the DB. Produces paste-friendly output for claude-code
 * so that "add N new products to category X" prompts can avoid duplicating
 * existing slugs, SKU prefixes, colors, and other attribute values.
 *
 * Usage:
 *   npm run db:inspect              # lists all categories with product counts
 *   npm run db:inspect <slug>       # detailed view of one category
 *   npm run db:inspect artisans     # detailed view of all seeded artisans
 */

import { config } from "dotenv";
import { eq, inArray, sql } from "drizzle-orm";
import { createDb } from "./lib/d1-db";
import {
  artisans,
  artisanImages,
  categories,
  products,
  variants,
  productAttributes,
  variantAttributes,
} from "#/db/schema";

config({ path: [".env.local", ".env"] });

const { db, client } = createDb(process.env.DATABASE_URL!);

async function listAll() {
  const rows = await db
    .select({
      slug: categories.slug,
      name: categories.name,
      productCount: sql<number>`count(${products.id})::int`,
    })
    .from(categories)
    .leftJoin(products, eq(products.categoryId, categories.id))
    .groupBy(categories.id)
    .orderBy(categories.slug);

  if (rows.length === 0) {
    console.log("No categories in DB.");
    return;
  }

  console.log("Categories:");
  for (const r of rows) {
    console.log(`  - ${r.slug} (${r.name}) — ${r.productCount} products`);
  }
  console.log("\nRun `npm run db:inspect <slug>` for details on one category.");
}

async function inspectOne(slug: string) {
  const [cat] = await db
    .select({ id: categories.id, name: categories.name, slug: categories.slug })
    .from(categories)
    .where(eq(categories.slug, slug));

  if (!cat) {
    console.error(`Category "${slug}" not found. Run \`npm run db:inspect\` to list categories.`);
    process.exitCode = 1;
    return;
  }

  const prods = await db
    .select()
    .from(products)
    .where(eq(products.categoryId, cat.id))
    .orderBy(products.slug);

  console.log(`Category: ${cat.slug} (${cat.name})`);
  console.log(`Products (${prods.length}):`);

  const skuPrefixes = new Set<string>();
  const variantTextByAttr: Record<string, Set<string>> = {};
  const productTextByAttr: Record<string, Set<string>> = {};

  for (const p of prods) {
    const vs = await db
      .select()
      .from(variants)
      .where(eq(variants.productId, p.id))
      .orderBy(variants.sku);

    const firstSku = vs[0]?.sku;
    const skuPrefix = firstSku ? firstSku.split("-")[0] : "(no variants)";
    if (firstSku) skuPrefixes.add(skuPrefix);

    const vIds = vs.map((v) => v.id);
    const vAttrs = vIds.length
      ? await db
          .select()
          .from(variantAttributes)
          .where(inArray(variantAttributes.variantId, vIds))
      : [];

    const perProductByAttr: Record<string, Set<string>> = {};
    for (const va of vAttrs) {
      if (va.valueText == null) continue;
      (variantTextByAttr[va.attributeName] ??= new Set()).add(va.valueText);
      (perProductByAttr[va.attributeName] ??= new Set()).add(va.valueText);
    }

    const pAttrs = await db
      .select()
      .from(productAttributes)
      .where(eq(productAttributes.productId, p.id));

    for (const pa of pAttrs) {
      if (pa.valueText == null) continue;
      (productTextByAttr[pa.attributeName] ??= new Set()).add(pa.valueText);
    }

    console.log(`  - slug: ${p.slug}`);
    console.log(`    name: ${p.name}`);
    console.log(`    sku_prefix: ${skuPrefix}`);
    console.log(`    variants: ${vs.length}`);
    for (const [attr, vals] of Object.entries(perProductByAttr).sort(([a], [b]) => a.localeCompare(b))) {
      console.log(`    ${attr}: ${[...vals].sort().join(", ")}`);
    }
  }

  console.log("");
  console.log(`SKU prefixes in use (avoid for new products): ${[...skuPrefixes].sort().join(", ") || "(none)"}`);

  console.log("");
  console.log("Variant-axis values in use (avoid duplicating across products):");
  if (Object.keys(variantTextByAttr).length === 0) {
    console.log("  (none)");
  } else {
    for (const [attr, vals] of Object.entries(variantTextByAttr).sort(([a], [b]) => a.localeCompare(b))) {
      console.log(`  ${attr}: ${[...vals].sort().join(", ")}`);
    }
  }

  console.log("");
  console.log("Product-axis text values in use:");
  if (Object.keys(productTextByAttr).length === 0) {
    console.log("  (none)");
  } else {
    for (const [attr, vals] of Object.entries(productTextByAttr).sort(([a], [b]) => a.localeCompare(b))) {
      console.log(`  ${attr}: ${[...vals].sort().join(", ")}`);
    }
  }
}

async function inspectArtisans() {
  const rows = await db
    .select({
      id: artisans.id,
      slug: artisans.slug,
      name: artisans.name,
      craft: artisans.craft,
      countryName: artisans.countryName,
      city: artisans.city,
      workingSinceYear: artisans.workingSinceYear,
      withTerraSolSince: artisans.withTerraSolSince,
    })
    .from(artisans)
    .orderBy(artisans.slug);

  if (rows.length === 0) {
    console.log("No artisans in DB. Run `npm run db:seed:artisans` to populate.");
    return;
  }

  // Image counts by role per artisan, in one query.
  const imageCounts = await db
    .select({
      artisanId: artisanImages.artisanId,
      role: artisanImages.role,
      count: sql<number>`count(${artisanImages.id})::int`,
    })
    .from(artisanImages)
    .groupBy(artisanImages.artisanId, artisanImages.role);

  const countsByArtisan = new Map<string, Record<string, number>>();
  for (const r of imageCounts) {
    const bucket = countsByArtisan.get(r.artisanId) ?? {};
    bucket[r.role] = r.count;
    countsByArtisan.set(r.artisanId, bucket);
  }

  // Linked product slugs per artisan.
  const linked = await db
    .select({ artisanId: products.artisanId, slug: products.slug })
    .from(products)
    .where(inArray(products.artisanId, rows.map((r) => r.id)));
  const linkedByArtisan = new Map<string, string[]>();
  for (const l of linked) {
    if (!l.artisanId) continue;
    const arr = linkedByArtisan.get(l.artisanId) ?? [];
    arr.push(l.slug);
    linkedByArtisan.set(l.artisanId, arr);
  }

  console.log(`Artisans (${rows.length}):`);
  for (const a of rows) {
    const loc = [a.city, a.countryName].filter(Boolean).join(", ");
    const counts = countsByArtisan.get(a.id) ?? {};
    const countStr =
      Object.entries(counts).length === 0
        ? "no images"
        : Object.entries(counts)
            .sort(([x], [y]) => x.localeCompare(y))
            .map(([k, v]) => `${k}: ${v}`)
            .join(", ");
    const linkedSlugs = linkedByArtisan.get(a.id) ?? [];
    console.log(`  - slug: ${a.slug}`);
    console.log(`    name: ${a.name}`);
    console.log(`    craft: ${a.craft}`);
    console.log(`    location: ${loc || "(not set)"}`);
    console.log(`    timeline: working since ${a.workingSinceYear}, with Terra & Sol since ${a.withTerraSolSince}`);
    console.log(`    images: ${countStr}`);
    console.log(
      `    products: ${linkedSlugs.length > 0 ? linkedSlugs.sort().join(", ") : "(none linked)"}`,
    );
  }
}

async function main() {
  await client.connect();
  try {
    const arg = process.argv[2];
    if (!arg) {
      await listAll();
    } else if (arg === "artisans") {
      await inspectArtisans();
    } else {
      await inspectOne(arg);
    }
  } finally {
    await client.end();
  }
}

main().catch((err) => {
  console.error("inspect failed:", err);
  process.exit(1);
});
