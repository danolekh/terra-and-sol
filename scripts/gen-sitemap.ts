/**
 * Generate public/sitemap.xml from the local D1 database + static content pages.
 *
 * Reads the same local SQLite the build-time prerender walker uses (via
 * `createDb()`), so the sitemap reflects whatever has been seeded locally.
 * Regenerate after seeding and before `npm run build`.
 *
 * Includes: home, the markdown static pages, /collection/all + each category,
 * every product (at its first variant's SKU URL), and every artisan. The
 * noindex routes (account, checkout, sign-in) are intentionally excluded.
 *
 * Run: npm run sitemap
 */
import { globSync, writeFileSync } from "node:fs";
import { basename, resolve } from "node:path";
import { eq } from "drizzle-orm";
import { createDb } from "./lib/d1-db";
import { products, variants, categories, artisans } from "#/db/schema";
import { SITE_URL } from "#/lib/seo";

const { db, client } = createDb(process.env.DATABASE_URL);

const xmlEscape = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

async function main(): Promise<void> {
  await client.connect();

  const paths = new Set<string>();
  paths.add("/");
  paths.add("/collection/all");
  paths.add("/artisans");

  // Static markdown pages → /<name>
  for (const file of globSync("content/pages/*.md")) {
    paths.add(`/${basename(file, ".md")}`);
  }

  // Categories → /collection/<slug>
  for (const c of await db.select({ slug: categories.slug }).from(categories)) {
    paths.add(`/collection/${c.slug}`);
  }

  // Products → /product/<slug>/<sku> (first variant per product; SKU lowercased
  // to match the route's canonical URL form).
  const rows = await db
    .select({ slug: products.slug, sku: variants.sku })
    .from(products)
    .innerJoin(variants, eq(variants.productId, products.id));
  const skuByProduct = new Map<string, string>();
  for (const r of rows) {
    if (!skuByProduct.has(r.slug)) skuByProduct.set(r.slug, r.sku);
  }
  for (const [slug, sku] of skuByProduct) {
    paths.add(`/product/${slug}/${sku.toLowerCase()}`);
  }

  // Artisans → /artisans/<slug>
  for (const a of await db.select({ slug: artisans.slug }).from(artisans)) {
    paths.add(`/artisans/${a.slug}`);
  }

  const urls = [...paths]
    .sort()
    .map((p) => `  <url>\n    <loc>${xmlEscape(SITE_URL + p)}</loc>\n  </url>`)
    .join("\n");
  const xml =
    `<?xml version="1.0" encoding="UTF-8"?>\n` +
    `<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n` +
    `${urls}\n` +
    `</urlset>\n`;

  const out = resolve("public", "sitemap.xml");
  writeFileSync(out, xml, "utf8");
  console.log(`Sitemap: ${out} (${paths.size} urls)`);
}

main()
  .catch((err) => {
    console.error("Sitemap generation failed:", err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await client.end();
    process.exit(process.exitCode ?? 0);
  });
