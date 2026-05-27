/**
 * Backfill: tag existing matte images with finish=Matte
 *
 * Mugs and vases have a matte/glossy `finish` variant axis (added by the
 * `withFinishes` helper in their seed scripts). But the images generated and
 * ingested before finish became an image axis are filtered by **color only**,
 * so they apply to BOTH finishes. This script adds a `finish = Matte` filter to
 * every color-filtered image of a finish-bearing product, so the runtime image
 * picker (`matchingAndSortedImages` / `pickImage` in src/lib/variant-match.ts)
 * shows them only for Matte variants — leaving the glossy image set (tagged
 * `finish = Glossy` at ingest time, per the updated seed manifests) to cover
 * the Glossy variants.
 *
 * Scope is derived from the data, not hardcoded: any product with a variant
 * carrying a `finish` attribute. The one vase without a finish axis is left
 * untouched (tagging it would hide its images, since its variants have no
 * finish value to match).
 *
 * Idempotent:
 *   - images that already carry a `finish` filter are skipped (so re-runs, and
 *     freshly-ingested glossy images, are no-ops);
 *   - filterless images (e.g. lifestyle shots, which apply to all variants)
 *     are left untouched.
 *
 * Writes the local D1 file. Mirror to prod with the documented per-table
 * procedure — the only affected table is product_image_filters.
 *
 * Run: npm run db:backfill-finish
 */

import { randomUUID } from "node:crypto";
import { config } from "dotenv";
import { eq, inArray } from "drizzle-orm";
import { createDb } from "./lib/d1-db";
import {
  productImages,
  productImageFilters,
  variants,
  variantAttributes,
} from "#/db/schema";

config({ path: [".env.local", ".env"] });

const { db, client } = createDb(process.env.DATABASE_URL);

async function backfill() {
  await client.connect();
  console.log("Backfilling finish=Matte on existing color-filtered images...");

  // Products that have a finish axis = any variant carries a `finish` attribute.
  const finishProducts = await db
    .selectDistinct({ productId: variants.productId })
    .from(variantAttributes)
    .innerJoin(variants, eq(variantAttributes.variantId, variants.id))
    .where(eq(variantAttributes.attributeName, "finish"));

  const productIds = finishProducts.map((r) => r.productId);
  if (productIds.length === 0) {
    console.log("  No products with a finish axis — nothing to do.");
    return;
  }
  console.log(`  ${productIds.length} products have a matte/glossy finish axis.`);

  // Every image attached to those products.
  const images = await db
    .select({ id: productImages.id })
    .from(productImages)
    .where(inArray(productImages.productId, productIds));

  if (images.length === 0) {
    console.log("  No images on those products yet — nothing to do.");
    return;
  }

  // Filter rows for those images, grouped per image: how many, and whether one
  // is already a `finish` filter.
  const imageIds = images.map((i) => i.id);
  const filters = await db
    .select({
      productImageId: productImageFilters.productImageId,
      attributeName: productImageFilters.attributeName,
    })
    .from(productImageFilters)
    .where(inArray(productImageFilters.productImageId, imageIds));

  const byImage = new Map<string, { count: number; hasFinish: boolean }>();
  for (const f of filters) {
    const e = byImage.get(f.productImageId) ?? { count: 0, hasFinish: false };
    e.count += 1;
    if (f.attributeName === "finish") e.hasFinish = true;
    byImage.set(f.productImageId, e);
  }

  // Tag every color-filtered image (>=1 filter, no finish yet) as Matte.
  // Filterless images (lifestyle) keep their "applies to all" semantics.
  const toTag = images.filter((img) => {
    const e = byImage.get(img.id);
    return e !== undefined && e.count >= 1 && !e.hasFinish;
  });

  if (toTag.length === 0) {
    console.log("  All eligible images already tagged — nothing to do.");
    return;
  }

  await db.transaction(async (tx) => {
    for (const img of toTag) {
      await tx.insert(productImageFilters).values({
        id: randomUUID(),
        productImageId: img.id,
        attributeName: "finish",
        valueText: "Matte",
        valueNumeric: null,
        valueBoolean: null,
      });
    }
  });

  console.log(`  Tagged ${toTag.length} images with finish=Matte.`);
}

backfill()
  .then(() => {
    console.log("\nBackfill complete.");
  })
  .catch((err) => {
    console.error("Backfill failed:", err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await client.end();
    process.exit(process.exitCode ?? 0);
  });
