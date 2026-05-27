import { eq } from "drizzle-orm";
import {
  artisans,
  categories,
  products,
  variantAttributes,
  variants,
} from "#/db/schema";
import { db } from "./db";

export type AttrValue =
  | { kind: "text"; value: string }
  | { kind: "numeric"; value: string } // decimal serialized as string
  | { kind: "boolean"; value: boolean };

export type ProductFilters = Array<{
  attributeName: string;
  values: AttrValue[];
}>;

export async function listProducts() {
  return db
    .select({ id: products.id, name: products.name, slug: products.slug })
    .from(products)
    .orderBy(products.name);
}

export async function listProductFilters(productId: string): Promise<ProductFilters> {
  const rows = await db
    .selectDistinct({
      attributeName: variantAttributes.attributeName,
      valueText: variantAttributes.valueText,
      valueNumeric: variantAttributes.valueNumeric,
      valueBoolean: variantAttributes.valueBoolean,
    })
    .from(variantAttributes)
    .innerJoin(variants, eq(variants.id, variantAttributes.variantId))
    .where(eq(variants.productId, productId));

  const grouped = new Map<string, AttrValue[]>();
  for (const r of rows) {
    let val: AttrValue | null = null;
    if (r.valueText !== null) val = { kind: "text", value: r.valueText };
    else if (r.valueNumeric !== null) val = { kind: "numeric", value: r.valueNumeric };
    else if (r.valueBoolean !== null) val = { kind: "boolean", value: r.valueBoolean };
    if (!val) continue;

    const bucket = grouped.get(r.attributeName);
    if (bucket) bucket.push(val);
    else grouped.set(r.attributeName, [val]);
  }

  // Stable ordering: attribute names alphabetical, values sorted by their
  // string repr so the dropdown isn't randomized per request.
  return [...grouped.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([attributeName, values]) => ({
      attributeName,
      values: values.sort((a, b) =>
        String(a.value).localeCompare(String(b.value)),
      ),
    }));
}

export async function getProductName(productId: string): Promise<string | null> {
  const [row] = await db
    .select({ name: products.name })
    .from(products)
    .where(eq(products.id, productId))
    .limit(1);
  return row?.name ?? null;
}

export async function listArtisans() {
  return db
    .select({ id: artisans.id, name: artisans.name, slug: artisans.slug })
    .from(artisans)
    .orderBy(artisans.name);
}

export async function getArtisanName(artisanId: string): Promise<string | null> {
  const [row] = await db
    .select({ name: artisans.name })
    .from(artisans)
    .where(eq(artisans.id, artisanId))
    .limit(1);
  return row?.name ?? null;
}

export async function listCategories() {
  return db
    .select({ id: categories.id, name: categories.name, slug: categories.slug })
    .from(categories)
    .orderBy(categories.name);
}
