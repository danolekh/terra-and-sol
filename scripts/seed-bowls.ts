/**
 * Seed: Bowls category
 *
 * Creates:
 *   - 1 category (Bowls)
 *   - 13 category_attributes (8 product-scoped, 5 variant-scoped)
 *   - 3 products with 8 productAttributes each
 *   - 18 variants total (6 per product) with 5 variantAttributes each
 *
 * Run: npx tsx db/seed.ts
 */

import { randomUUID } from "node:crypto";
import { config } from "dotenv";
import { createDb } from "#/db";
import {
  categories,
  categoryAttributes,
  categoryFacetIndexes,
  products,
  productAttributes,
  variants,
  variantAttributes,
} from "#/db/schema"; // adjust to your schema path
import { refreshFacetIndex } from "#/lib/filters/refresh";

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

type AttrValue =
  | { kind: "text"; value: string }
  | { kind: "numeric"; value: number }
  | { kind: "boolean"; value: boolean };

const text = (value: string): AttrValue => ({ kind: "text", value });
const num = (value: number): AttrValue => ({ kind: "numeric", value });
const bool = (value: boolean): AttrValue => ({ kind: "boolean", value });

/**
 * Drizzle's `decimal` type expects a string at insert time to preserve precision.
 * `valueNumeric` is decimal(10,2), `price` is decimal(8,2).
 */
const toDecimalString = (n: number, scale = 2) => n.toFixed(scale);

const splitAttr = (v: AttrValue) => ({
  valueText: v.kind === "text" ? v.value : null,
  valueNumeric: v.kind === "numeric" ? toDecimalString(v.value) : null,
  valueBoolean: v.kind === "boolean" ? v.value : null,
});

const slugify = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");

// ---------------------------------------------------------------------------
// Category attribute schema (the "shape" of a Bowl)
// ---------------------------------------------------------------------------

type CategoryAttrDef = {
  attributeName: string;
  displayLabel: string;
  dataType: "text" | "numeric" | "boolean";
  unit: string | null;
  isFilterable: boolean;
  displayOrder: number;
  scope: "product" | "variant";
};

const BOWLS_ATTRIBUTES: CategoryAttrDef[] = [
  // Product-scoped — intrinsic to the design, same across all SKUs
  { attributeName: "material",         displayLabel: "Material",         dataType: "text",    unit: null, isFilterable: true,  displayOrder: 10, scope: "product" },
  { attributeName: "technique",        displayLabel: "Technique",        dataType: "text",    unit: null, isFilterable: true,  displayOrder: 20, scope: "product" },
  { attributeName: "origin_region",    displayLabel: "Origin",           dataType: "text",    unit: null, isFilterable: true,  displayOrder: 30, scope: "product" },
  { attributeName: "capacity_ml",      displayLabel: "Capacity",         dataType: "numeric", unit: "ml", isFilterable: true,  displayOrder: 40, scope: "product" },
  { attributeName: "dishwasher_safe",  displayLabel: "Dishwasher Safe",  dataType: "boolean", unit: null, isFilterable: true,  displayOrder: 50, scope: "product" },
  { attributeName: "microwave_safe",   displayLabel: "Microwave Safe",   dataType: "boolean", unit: null, isFilterable: true,  displayOrder: 60, scope: "product" },
  { attributeName: "food_safe",        displayLabel: "Food Safe",        dataType: "boolean", unit: null, isFilterable: false, displayOrder: 70, scope: "product" },
  { attributeName: "handmade",         displayLabel: "Handmade",         dataType: "boolean", unit: null, isFilterable: true,  displayOrder: 80, scope: "product" },

  // Variant-scoped — vary across SKUs of one product
  { attributeName: "color",       displayLabel: "Color",    dataType: "text",    unit: null, isFilterable: true,  displayOrder: 100, scope: "variant" },
  { attributeName: "size",        displayLabel: "Size",     dataType: "text",    unit: null, isFilterable: true,  displayOrder: 110, scope: "variant" },
  { attributeName: "diameter_cm", displayLabel: "Diameter", dataType: "numeric", unit: "cm", isFilterable: true,  displayOrder: 120, scope: "variant" },
  { attributeName: "height_cm",   displayLabel: "Height",   dataType: "numeric", unit: "cm", isFilterable: true,  displayOrder: 130, scope: "variant" },
  { attributeName: "weight_g",    displayLabel: "Weight",   dataType: "numeric", unit: "g",  isFilterable: false, displayOrder: 140, scope: "variant" },
];

// ---------------------------------------------------------------------------
// Product definitions
// ---------------------------------------------------------------------------

type ProductDef = {
  name: string;
  attributes: Record<string, AttrValue>;
  variants: VariantDef[];
};

type VariantDef = {
  skuSuffix: string;
  price: number;
  attributes: Record<string, AttrValue>;
};

const PRODUCTS: ProductDef[] = [
  // -------------------------------------------------------------------------
  // 1. Hand-Painted Serving Bowl — the hero piece
  // -------------------------------------------------------------------------
  {
    name: "Hand-Painted Serving Bowl",
    attributes: {
      material:        text("Stoneware"),
      technique:       text("Hand-painted"),
      origin_region:   text("Southern Portugal"),
      capacity_ml:     num(2400),
      dishwasher_safe: bool(true),
      microwave_safe:  bool(true),
      food_safe:       bool(true),
      handmade:        bool(true),
    },
    variants: [
      // Indigo Bloom
      { skuSuffix: "IND-M", price: 128.00, attributes: { color: text("Indigo Bloom"),  size: text("Medium"), diameter_cm: num(26), height_cm: num(11),   weight_g: num(1100) } },
      { skuSuffix: "IND-L", price: 168.00, attributes: { color: text("Indigo Bloom"),  size: text("Large"),  diameter_cm: num(32), height_cm: num(13),   weight_g: num(1650) } },
      // Olive Branch
      { skuSuffix: "OLV-M", price: 128.00, attributes: { color: text("Olive Branch"),  size: text("Medium"), diameter_cm: num(26), height_cm: num(11),   weight_g: num(1100) } },
      { skuSuffix: "OLV-L", price: 168.00, attributes: { color: text("Olive Branch"),  size: text("Large"),  diameter_cm: num(32), height_cm: num(13),   weight_g: num(1650) } },
      // Saffron Vine — slightly pricier, rarer pigment
      { skuSuffix: "SAF-M", price: 134.00, attributes: { color: text("Saffron Vine"),  size: text("Medium"), diameter_cm: num(26), height_cm: num(11),   weight_g: num(1100) } },
      { skuSuffix: "SAF-L", price: 174.00, attributes: { color: text("Saffron Vine"),  size: text("Large"),  diameter_cm: num(32), height_cm: num(13),   weight_g: num(1650) } },
    ],
  },

  // -------------------------------------------------------------------------
  // 2. Rustic Terracotta Bowl — everyday piece
  // -------------------------------------------------------------------------
  {
    name: "Rustic Terracotta Bowl",
    attributes: {
      material:        text("Terracotta"),
      technique:       text("Wheel-thrown, unglazed exterior"),
      origin_region:   text("Alentejo, Portugal"),
      capacity_ml:     num(800),
      dishwasher_safe: bool(false),
      microwave_safe:  bool(true),
      food_safe:       bool(true),
      handmade:        bool(true),
    },
    variants: [
      { skuSuffix: "NAT-S", price: 32.00, attributes: { color: text("Natural Clay"), size: text("Small"),  diameter_cm: num(14), height_cm: num(6), weight_g: num(320) } },
      { skuSuffix: "NAT-M", price: 42.00, attributes: { color: text("Natural Clay"), size: text("Medium"), diameter_cm: num(18), height_cm: num(8), weight_g: num(480) } },
      { skuSuffix: "SUN-S", price: 34.00, attributes: { color: text("Sun-Baked"),    size: text("Small"),  diameter_cm: num(14), height_cm: num(6), weight_g: num(320) } },
      { skuSuffix: "SUN-M", price: 44.00, attributes: { color: text("Sun-Baked"),    size: text("Medium"), diameter_cm: num(18), height_cm: num(8), weight_g: num(480) } },
      { skuSuffix: "SMK-S", price: 38.00, attributes: { color: text("Smoke-Fired"),  size: text("Small"),  diameter_cm: num(14), height_cm: num(6), weight_g: num(330) } },
      { skuSuffix: "SMK-M", price: 48.00, attributes: { color: text("Smoke-Fired"),  size: text("Medium"), diameter_cm: num(18), height_cm: num(8), weight_g: num(490) } },
    ],
  },

  // -------------------------------------------------------------------------
  // 3. Sea Salt Bowl — small, gift-friendly
  // -------------------------------------------------------------------------
  {
    name: "Sea Salt Bowl",
    attributes: {
      material:        text("Stoneware"),
      technique:       text("Speckle-glazed"),
      origin_region:   text("Coastal Portugal"),
      capacity_ml:     num(350),
      dishwasher_safe: bool(true),
      microwave_safe:  bool(true),
      food_safe:       bool(true),
      handmade:        bool(true),
    },
    variants: [
      { skuSuffix: "FOA-P", price: 28.00, attributes: { color: text("Sea Foam"),         size: text("Petite"), diameter_cm: num(8),  height_cm: num(3.5), weight_g: num(110) } },
      { skuSuffix: "FOA-S", price: 36.00, attributes: { color: text("Sea Foam"),         size: text("Small"),  diameter_cm: num(11), height_cm: num(4.5), weight_g: num(180) } },
      { skuSuffix: "DRF-P", price: 28.00, attributes: { color: text("Driftwood"),        size: text("Petite"), diameter_cm: num(8),  height_cm: num(3.5), weight_g: num(110) } },
      { skuSuffix: "DRF-S", price: 36.00, attributes: { color: text("Driftwood"),        size: text("Small"),  diameter_cm: num(11), height_cm: num(4.5), weight_g: num(180) } },
      { skuSuffix: "CHR-P", price: 30.00, attributes: { color: text("Charcoal Speckle"), size: text("Petite"), diameter_cm: num(8),  height_cm: num(3.5), weight_g: num(115) } },
      { skuSuffix: "CHR-S", price: 38.00, attributes: { color: text("Charcoal Speckle"), size: text("Small"),  diameter_cm: num(11), height_cm: num(4.5), weight_g: num(185) } },
    ],
  },
];

// SKU prefix per product, derived from initials. Centralized so it's easy to override.
const skuPrefixFor = (productName: string): string => {
  const overrides: Record<string, string> = {
    "Hand-Painted Serving Bowl": "HPSB",
    "Rustic Terracotta Bowl": "RTB",
    "Sea Salt Bowl": "SSB",
  };
  return overrides[productName] ?? productName.split(/\s+/).map((w) => w[0]).join("").toUpperCase();
};

// ---------------------------------------------------------------------------
// Seed routine
// ---------------------------------------------------------------------------

config({ path: [".env.local", ".env"] });

const { db, client } = createDb(process.env.DATABASE_URL!);

async function seed() {
  await client.connect();
  console.log("⚠️  Wiping bowls-related tables...");

  // Order matters: children before parents. Cascade FKs would handle this,
  // but explicit deletes make the script's intent clearer.
  await db.delete(variantAttributes);
  await db.delete(variants);
  await db.delete(productAttributes);
  await db.delete(products);
  await db.delete(categoryAttributes);
  await db.delete(categoryFacetIndexes);
  await db.delete(categories);

  // -------------------------------------------------------------------------
  // 1. Category
  // -------------------------------------------------------------------------
  const categoryId = randomUUID();
  await db.insert(categories).values({
    id: categoryId,
    name: "Bowls",
    slug: "bowls",
    parentId: null,
  });
  console.log(`✓ category: Bowls (${categoryId})`);

  // -------------------------------------------------------------------------
  // 2. Category attributes
  // -------------------------------------------------------------------------
  await db.insert(categoryAttributes).values(
    BOWLS_ATTRIBUTES.map((a) => ({
      categoryId,
      attributeName: a.attributeName,
      displayLabel: a.displayLabel,
      dataType: a.dataType,
      unit: a.unit,
      isFilterable: a.isFilterable,
      displayOrder: a.displayOrder,
      scope: a.scope,
    })),
  );
  console.log(`✓ category_attributes: ${BOWLS_ATTRIBUTES.length} rows`);

  // -------------------------------------------------------------------------
  // 3. Products + their attributes + variants + variant attributes
  // -------------------------------------------------------------------------
  const attrDefByName = new Map(BOWLS_ATTRIBUTES.map((a) => [a.attributeName, a]));

  for (const productDef of PRODUCTS) {
    const productId = randomUUID();
    const skuPrefix = skuPrefixFor(productDef.name);

    // Validate that every attribute we're about to write actually exists
    // in the category schema and has the right scope. Catches typos at seed time.
    for (const [name, value] of Object.entries(productDef.attributes)) {
      const def = attrDefByName.get(name);
      if (!def) throw new Error(`Unknown attribute "${name}" on ${productDef.name}`);
      if (def.scope !== "product") throw new Error(`"${name}" is variant-scoped, not product-scoped`);
      if (def.dataType !== value.kind) throw new Error(`"${name}" expects ${def.dataType}, got ${value.kind}`);
    }

    // Insert product
    await db.insert(products).values({
      id: productId,
      name: productDef.name,
      slug: slugify(productDef.name),
      categoryId,
    });

    // Insert product attributes
    await db.insert(productAttributes).values(
      Object.entries(productDef.attributes).map(([attributeName, value]) => ({
        productId,
        attributeName,
        ...splitAttr(value),
      })),
    );

    console.log(`  ✓ product: ${productDef.name} (${productId})`);

    // Insert variants
    for (const variantDef of productDef.variants) {
      const variantId = randomUUID();
      const sku = `${skuPrefix}-${variantDef.skuSuffix}`;

      // Same validation pass on variant attrs
      for (const [name, value] of Object.entries(variantDef.attributes)) {
        const def = attrDefByName.get(name);
        if (!def) throw new Error(`Unknown attribute "${name}" on ${sku}`);
        if (def.scope !== "variant") throw new Error(`"${name}" is product-scoped, not variant-scoped`);
        if (def.dataType !== value.kind) throw new Error(`"${name}" expects ${def.dataType}, got ${value.kind}`);
      }

      await db.insert(variants).values({
        id: variantId,
        sku,
        productId,
        price: toDecimalString(variantDef.price),
      });

      await db.insert(variantAttributes).values(
        Object.entries(variantDef.attributes).map(([attributeName, value]) => ({
          variantId,
          attributeName,
          ...splitAttr(value),
        })),
      );

      console.log(`    ✓ variant: ${sku} ($${variantDef.price.toFixed(2)})`);
    }
  }

  await refreshFacetIndex(db, categoryId);
  console.log(`✓ refreshed facet index for category ${categoryId}`);

  console.log("\n✅ Seed complete.");
}

seed()
  .catch((err) => {
    console.error("❌ Seed failed:", err);
    process.exit(1);
  })
  .finally(async () => {
    await client.end();
    process.exit(0);
  });