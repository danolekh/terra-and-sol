/**
 * Thin upsert helpers used by seed scripts. Each helper wraps an
 * `onConflictDoUpdate` call against the table's existing unique constraint
 * so seeds can be re-run safely: existing slugs/SKUs/attr-pairs are updated
 * in place; new ones are inserted; nothing is ever deleted.
 *
 * The `tx` parameter is loosely typed — drizzle's transaction type is
 * cumbersome to extract in v1-beta. Callers pass the tx received from
 * `db.transaction(async (tx) => { … })` and structural duck-typing on
 * `.insert(...)` does the rest. Type safety on the row payloads comes from
 * the table-column references inside each helper.
 */

import { randomUUID } from "node:crypto";
import { and, eq, inArray, sql } from "drizzle-orm";
import {
  artisans,
  artisanHours,
  artisanQa,
  attributeValues,
  categories,
  categoryAttributes,
  products,
  productAttributes,
  reviews,
  users,
  variants,
  variantAttributes,
} from "#/db/schema";
import { splitAttr, toDecimalString, type AttrValue } from "./seed-helpers";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Tx = any;

/**
 * Refers to the value of `column` in the row that triggered the conflict in
 * an `onConflictDoUpdate` SET clause. Required for bulk inserts where each
 * row's new value differs.
 */
const excluded = (column: { name: string }) => sql.raw(`excluded."${column.name}"`);

export async function upsertCategoryBySlug(
  tx: Tx,
  row: {
    name: string;
    slug: string;
    description?: string | null;
    parentId?: string | null;
  },
): Promise<{ id: string }> {
  const [r] = await tx
    .insert(categories)
    .values({
      id: randomUUID(),
      name: row.name,
      slug: row.slug,
      description: row.description ?? null,
      parentId: row.parentId ?? null,
    })
    .onConflictDoUpdate({
      target: categories.slug,
      set: {
        name: row.name,
        description: row.description ?? null,
        parentId: row.parentId ?? null,
      },
    })
    .returning({ id: categories.id });
  return r;
}

export type CategoryAttrDef = {
  attributeName: string;
  displayLabel: string;
  dataType: "text" | "numeric" | "boolean";
  unit: string | null;
  isFilterable: boolean;
  displayOrder: number;
  scope: "product" | "variant";
  // Keys must match entries in src/components/pdp/pickers/registry.ts.
  // Omitted = falls back to the DB default ("pill").
  rendererKey?: "swatch" | "pill" | (string & {});
  // Sidebar grouping key. Booleans typically set "care" or "features" so
  // the panel can collapse N accordions into themed groups. Null/omitted =
  // each def renders its own section.
  groupKey?: "care" | "features" | null;
};

export async function upsertCategoryAttributes(
  tx: Tx,
  categoryId: string,
  defs: CategoryAttrDef[],
): Promise<void> {
  if (defs.length === 0) return;
  await tx
    .insert(categoryAttributes)
    .values(
      defs.map(({ rendererKey, groupKey, ...d }) => ({
        categoryId,
        ...d,
        // Drizzle omits the column when undefined, falling back to the
        // table default ("pill"). Authors only set rendererKey when they
        // want a non-default renderer (e.g. "swatch").
        ...(rendererKey ? { rendererKey } : {}),
        groupKey: groupKey ?? null,
      })),
    )
    .onConflictDoUpdate({
      target: [categoryAttributes.categoryId, categoryAttributes.attributeName],
      set: {
        displayLabel: excluded(categoryAttributes.displayLabel),
        dataType: excluded(categoryAttributes.dataType),
        unit: excluded(categoryAttributes.unit),
        isFilterable: excluded(categoryAttributes.isFilterable),
        displayOrder: excluded(categoryAttributes.displayOrder),
        scope: excluded(categoryAttributes.scope),
        rendererKey: excluded(categoryAttributes.rendererKey),
        groupKey: excluded(categoryAttributes.groupKey),
      },
    });
}

export async function upsertProductBySlug(
  tx: Tx,
  row: { name: string; slug: string; categoryId: string },
): Promise<{ id: string }> {
  const [r] = await tx
    .insert(products)
    .values({ id: randomUUID(), name: row.name, slug: row.slug, categoryId: row.categoryId })
    .onConflictDoUpdate({
      target: products.slug,
      set: { name: row.name, categoryId: row.categoryId },
    })
    .returning({ id: products.id });
  return r;
}

export async function upsertProductAttributes(
  tx: Tx,
  productId: string,
  attrs: Record<string, AttrValue>,
): Promise<void> {
  const rows = Object.entries(attrs).map(([attributeName, value]) => ({
    productId,
    attributeName,
    ...splitAttr(value),
  }));
  if (rows.length === 0) return;
  await tx
    .insert(productAttributes)
    .values(rows)
    .onConflictDoUpdate({
      target: [productAttributes.productId, productAttributes.attributeName],
      set: {
        valueText: excluded(productAttributes.valueText),
        valueNumeric: excluded(productAttributes.valueNumeric),
        valueBoolean: excluded(productAttributes.valueBoolean),
      },
    });
}

export async function upsertVariantBySku(
  tx: Tx,
  row: { sku: string; productId: string; price: number },
): Promise<{ id: string }> {
  const [r] = await tx
    .insert(variants)
    .values({
      id: randomUUID(),
      sku: row.sku,
      productId: row.productId,
      price: toDecimalString(row.price),
    })
    .onConflictDoUpdate({
      target: variants.sku,
      set: { productId: row.productId, price: toDecimalString(row.price) },
    })
    .returning({ id: variants.id });
  return r;
}

export async function upsertVariantAttributes(
  tx: Tx,
  variantId: string,
  attrs: Record<string, AttrValue>,
): Promise<void> {
  const rows = Object.entries(attrs).map(([attributeName, value]) => ({
    variantId,
    attributeName,
    ...splitAttr(value),
  }));
  if (rows.length === 0) return;
  await tx
    .insert(variantAttributes)
    .values(rows)
    .onConflictDoUpdate({
      target: [variantAttributes.variantId, variantAttributes.attributeName],
      set: {
        valueText: excluded(variantAttributes.valueText),
        valueNumeric: excluded(variantAttributes.valueNumeric),
        valueBoolean: excluded(variantAttributes.valueBoolean),
      },
    });
}

// ---------------------------------------------------------------------------
// attribute_values — vocabulary + generalization hierarchy
// ---------------------------------------------------------------------------

export type AttributeValueRoot = {
  attributeName: string;
  valueText: string;
  displayLabel: string;
  swatchHex?: string | null;
  displayOrder?: number;
};

/**
 * Upserts a set of top-level (parent-less) attribute_values rows — typically
 * family roots like ("colorFamily", "blue"). Returns a Map keyed by
 * valueText so callers can resolve parent ids when seeding child rows.
 *
 * Idempotent across categories: the unique (attribute_name, value_text)
 * constraint guarantees a single row per family slug regardless of how many
 * category seeds upsert it.
 */
export async function upsertAttributeValueRoots(
  tx: Tx,
  rows: AttributeValueRoot[],
): Promise<Map<string, number>> {
  if (rows.length === 0) return new Map();
  await tx
    .insert(attributeValues)
    .values(
      rows.map((r) => ({
        attributeName: r.attributeName,
        valueText: r.valueText,
        parentId: null,
        displayLabel: r.displayLabel,
        swatchHex: r.swatchHex ?? null,
        displayOrder: r.displayOrder ?? 0,
      })),
    )
    .onConflictDoUpdate({
      target: [attributeValues.attributeName, attributeValues.valueText],
      set: {
        displayLabel: excluded(attributeValues.displayLabel),
        swatchHex: excluded(attributeValues.swatchHex),
        displayOrder: excluded(attributeValues.displayOrder),
      },
    });

  // Re-select to obtain ids for every requested (attributeName, valueText).
  // We can't use `.returning()` from the insert because conflicting rows are
  // updated (not inserted) and pg-versions differ on whether such rows are
  // returned.
  const byAttr = new Map<string, Set<string>>();
  for (const r of rows) {
    const set = byAttr.get(r.attributeName) ?? new Set<string>();
    set.add(r.valueText);
    byAttr.set(r.attributeName, set);
  }
  const out = new Map<string, number>();
  for (const [attributeName, values] of byAttr.entries()) {
    const existing = (await tx
      .select({ id: attributeValues.id, valueText: attributeValues.valueText })
      .from(attributeValues)
      .where(
        and(
          eq(attributeValues.attributeName, attributeName),
          inArray(attributeValues.valueText, [...values]),
        ),
      )) as Array<{ id: number; valueText: string }>;
    for (const r of existing) {
      out.set(`${attributeName}::${r.valueText}`, r.id);
    }
  }
  return out;
}

export type AttributeValueChild = {
  valueText: string;
  parentValue: string;
  displayLabel?: string;
  swatchHex?: string | null;
  displayOrder?: number;
};

/**
 * Upserts child attribute_values rows under a given attribute name. Each
 * child references a parent row by its value slug (resolved via
 * parentLookup, which the caller obtained from upsertAttributeValueRoots).
 *
 * `parentAttributeName` is the attributeName of the parent rows in the
 * lookup map (e.g. "colorFamily"). Children with a parentValue that isn't
 * in the lookup are skipped — the seed warns rather than failing.
 */
export async function upsertAttributeValueChildren(
  tx: Tx,
  attributeName: string,
  parentAttributeName: string,
  parentLookup: Map<string, number>,
  children: AttributeValueChild[],
): Promise<{ inserted: number; skipped: string[] }> {
  const rows: Array<{
    attributeName: string;
    valueText: string;
    parentId: number;
    displayLabel: string;
    swatchHex: string | null;
    displayOrder: number;
  }> = [];
  const skipped: string[] = [];
  const seen = new Set<string>();
  for (const c of children) {
    if (seen.has(c.valueText)) continue;
    seen.add(c.valueText);
    const parentId = parentLookup.get(`${parentAttributeName}::${c.parentValue}`);
    if (parentId === undefined) {
      skipped.push(`${c.valueText} → ${c.parentValue}`);
      continue;
    }
    rows.push({
      attributeName,
      valueText: c.valueText,
      parentId,
      displayLabel: c.displayLabel ?? c.valueText,
      swatchHex: c.swatchHex ?? null,
      displayOrder: c.displayOrder ?? 0,
    });
  }
  if (rows.length === 0) return { inserted: 0, skipped };
  await tx
    .insert(attributeValues)
    .values(rows)
    .onConflictDoUpdate({
      target: [attributeValues.attributeName, attributeValues.valueText],
      set: {
        parentId: excluded(attributeValues.parentId),
        displayLabel: excluded(attributeValues.displayLabel),
        swatchHex: excluded(attributeValues.swatchHex),
        displayOrder: excluded(attributeValues.displayOrder),
      },
    });
  return { inserted: rows.length, skipped };
}

// ---------------------------------------------------------------------------
// Artisans
// ---------------------------------------------------------------------------

export type ArtisanUpsertRow = {
  slug: string;
  name: string;
  craft: string;
  bio: string;
  story: string | null;
  countryCode: string;
  countryName: string;
  region: string | null;
  city: string | null;
  studioName: string | null;
  studioBlurb: string | null;
  studioAddress: string | null;
  studioEstablishedYear: number | null;
  workingSinceYear: number;
  withTerraSolSince: string;
};

export async function upsertArtisanBySlug(
  tx: Tx,
  row: ArtisanUpsertRow,
): Promise<{ id: string }> {
  const [r] = await tx
    .insert(artisans)
    .values({ id: randomUUID(), ...row })
    .onConflictDoUpdate({
      target: artisans.slug,
      set: {
        name: row.name,
        craft: row.craft,
        bio: row.bio,
        story: row.story,
        countryCode: row.countryCode,
        countryName: row.countryName,
        region: row.region,
        city: row.city,
        studioName: row.studioName,
        studioBlurb: row.studioBlurb,
        studioAddress: row.studioAddress,
        studioEstablishedYear: row.studioEstablishedYear,
        workingSinceYear: row.workingSinceYear,
        withTerraSolSince: row.withTerraSolSince,
      },
    })
    .returning({ id: artisans.id });
  return r;
}

export type ArtisanHoursRow = {
  dayOfWeek: number;
  opensAt: string | null;
  closesAt: string | null;
  note?: string | null;
};

export async function upsertArtisanHours(
  tx: Tx,
  artisanId: string,
  rows: ArtisanHoursRow[],
): Promise<void> {
  if (rows.length === 0) return;
  await tx
    .insert(artisanHours)
    .values(
      rows.map((r) => ({
        artisanId,
        dayOfWeek: r.dayOfWeek,
        opensAt: r.opensAt,
        closesAt: r.closesAt,
        note: r.note ?? null,
      })),
    )
    .onConflictDoUpdate({
      target: [artisanHours.artisanId, artisanHours.dayOfWeek],
      set: {
        opensAt: excluded(artisanHours.opensAt),
        closesAt: excluded(artisanHours.closesAt),
        note: excluded(artisanHours.note),
      },
    });
}

export type ArtisanQaRow = { question: string; answer: string };

export async function upsertArtisanQa(
  tx: Tx,
  artisanId: string,
  rows: ArtisanQaRow[],
): Promise<void> {
  if (rows.length === 0) return;
  await tx
    .insert(artisanQa)
    .values(
      rows.map((r, i) => ({
        artisanId,
        position: i,
        question: r.question,
        answer: r.answer,
      })),
    )
    .onConflictDoUpdate({
      target: [artisanQa.artisanId, artisanQa.position],
      set: {
        question: excluded(artisanQa.question),
        answer: excluded(artisanQa.answer),
      },
    });
}

// ---------------------------------------------------------------------------
// Reviews + seed users
// ---------------------------------------------------------------------------

export type SeedUserRow = {
  email: string;
  firstName: string;
  lastName: string;
  passwordHash: string;
};

export async function upsertSeedUserByEmail(
  tx: Tx,
  row: SeedUserRow,
): Promise<{ id: string }> {
  const [r] = await tx
    .insert(users)
    .values({
      id: randomUUID(),
      email: row.email,
      firstName: row.firstName,
      lastName: row.lastName,
      passwordHash: row.passwordHash,
    })
    .onConflictDoUpdate({
      target: users.email,
      set: {
        firstName: row.firstName,
        lastName: row.lastName,
        updatedAt: new Date(),
      },
    })
    .returning({ id: users.id });
  return r;
}

export type ReviewSeedRow = {
  productId: string;
  userId: string;
  rating: number;
  title: string;
  body: string;
  verified: boolean;
  createdAt: Date;
};

export async function upsertReviewByProductAndUser(
  tx: Tx,
  row: ReviewSeedRow,
): Promise<void> {
  await tx
    .insert(reviews)
    .values({
      productId: row.productId,
      userId: row.userId,
      rating: row.rating,
      title: row.title,
      body: row.body,
      verified: row.verified,
      createdAt: row.createdAt,
      updatedAt: row.createdAt,
    })
    .onConflictDoUpdate({
      target: [reviews.productId, reviews.userId],
      set: {
        rating: row.rating,
        title: row.title,
        body: row.body,
        verified: row.verified,
        createdAt: row.createdAt,
        updatedAt: row.createdAt,
      },
    });
}

/**
 * Sets products.artisan_id for the requested slugs. The artisan's link list
 * in seed-artisans.ts is the source of truth, so we detach any product
 * previously linked to this artisan first, then attach the requested set.
 * Returns the slugs that matched a product (linked) and the ones that
 * didn't (missing) so the caller can warn without failing.
 */
export async function linkProductsToArtisan(
  tx: Tx,
  artisanId: string,
  productSlugs: string[],
): Promise<{ linked: string[]; missing: string[] }> {
  await tx
    .update(products)
    .set({ artisanId: null })
    .where(eq(products.artisanId, artisanId));

  if (productSlugs.length === 0) return { linked: [], missing: [] };

  const existing = (await tx
    .select({ slug: products.slug })
    .from(products)
    .where(inArray(products.slug, productSlugs))) as Array<{ slug: string }>;
  const linked = existing.map((r) => r.slug);
  const linkedSet = new Set(linked);
  const missing = productSlugs.filter((s) => !linkedSet.has(s));

  if (linked.length > 0) {
    await tx
      .update(products)
      .set({ artisanId })
      .where(inArray(products.slug, linked));
  }

  return { linked, missing };
}
