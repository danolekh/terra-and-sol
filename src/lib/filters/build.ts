import { and, asc, eq, inArray, isNull } from "drizzle-orm";
import {
  attributeValues,
  categoryAttributes,
  productAttributes,
  products,
  variantAttributes,
  variants,
} from "#/db/schema";
import type { createDb } from "#/db";

export type Db = ReturnType<typeof createDb>;
import {
  byteLen,
  fromBase64,
  make,
  or,
  popcount,
  set as setBit,
  toBase64,
} from "./bitmap";
import type {
  FacetIndexAttribute,
  FacetIndexPayload,
  FacetIndexValue,
} from "./types";

type AttrDef = {
  attributeName: string;
  displayLabel: string;
  dataType: "text" | "numeric" | "boolean";
  unit: string | null;
  displayOrder: number;
  scope: "product" | "variant";
};

function rowToKeyLabel(row: {
  valueText: string | null;
  valueNumeric: string | null;
  valueBoolean: boolean | null;
}): { key: string; label: string } | null {
  if (row.valueText !== null) return { key: row.valueText, label: row.valueText };
  if (row.valueNumeric !== null)
    return { key: row.valueNumeric, label: row.valueNumeric };
  if (row.valueBoolean !== null) {
    const k = row.valueBoolean ? "true" : "false";
    return { key: k, label: row.valueBoolean ? "Yes" : "No" };
  }
  return null;
}

export async function buildFacetIndex(
  db: Db,
  categoryId: string,
): Promise<FacetIndexPayload> {
  // 1) Filterable attributes for this category.
  const attrRows = (await db
    .select({
      attributeName: categoryAttributes.attributeName,
      displayLabel: categoryAttributes.displayLabel,
      dataType: categoryAttributes.dataType,
      unit: categoryAttributes.unit,
      displayOrder: categoryAttributes.displayOrder,
      scope: categoryAttributes.scope,
      isFilterable: categoryAttributes.isFilterable,
    })
    .from(categoryAttributes)
    .where(eq(categoryAttributes.categoryId, categoryId))
    .orderBy(asc(categoryAttributes.displayOrder))) as Array<
    AttrDef & { isFilterable: boolean | null }
  >;

  const filterableAttrs: AttrDef[] = attrRows
    .filter((a) => a.isFilterable !== false)
    .map((a) => ({
      attributeName: a.attributeName,
      displayLabel: a.displayLabel,
      dataType: a.dataType,
      unit: a.unit,
      displayOrder: a.displayOrder,
      scope: a.scope,
    }));

  // 2) Products in the category in a stable order. Position = bit index.
  const productRows = await db
    .select({ id: products.id })
    .from(products)
    .where(eq(products.categoryId, categoryId))
    .orderBy(asc(products.id));

  const productIds = productRows.map((p) => p.id);
  const size = productIds.length;
  const productIndex = new Map<string, number>();
  productIds.forEach((id, i) => productIndex.set(id, i));

  if (size === 0) {
    return {
      version: 1,
      totalProducts: 0,
      productIds: [],
      attributes: filterableAttrs.map((a) => ({
        name: a.attributeName,
        label: a.displayLabel,
        scope: a.scope,
        dataType: a.dataType,
        unit: a.unit,
        displayOrder: a.displayOrder,
        values: [],
      })),
    };
  }

  const attributes: FacetIndexAttribute[] = [];

  async function buildAttributeValues(
    attributeName: string,
    scope: "product" | "variant",
  ): Promise<FacetIndexValue[]> {
    const valueMasks = new Map<string, { label: string; mask: Uint8Array }>();
    const addRow = (
      productId: string,
      row: {
        valueText: string | null;
        valueNumeric: string | null;
        valueBoolean: boolean | null;
      },
    ) => {
      const kl = rowToKeyLabel(row);
      if (!kl) return;
      const idx = productIndex.get(productId);
      if (idx === undefined) return;
      let bucket = valueMasks.get(kl.key);
      if (!bucket) {
        bucket = { label: kl.label, mask: make(size) };
        valueMasks.set(kl.key, bucket);
      }
      setBit(bucket.mask, idx);
    };

    if (scope === "product") {
      const rows = await db
        .select({
          productId: productAttributes.productId,
          valueText: productAttributes.valueText,
          valueNumeric: productAttributes.valueNumeric,
          valueBoolean: productAttributes.valueBoolean,
        })
        .from(productAttributes)
        .where(
          and(
            eq(productAttributes.attributeName, attributeName),
            inArray(productAttributes.productId, productIds),
          ),
        );
      for (const r of rows) addRow(r.productId, r);
    } else {
      const rows = await db
        .select({
          productId: variants.productId,
          valueText: variantAttributes.valueText,
          valueNumeric: variantAttributes.valueNumeric,
          valueBoolean: variantAttributes.valueBoolean,
        })
        .from(variantAttributes)
        .innerJoin(variants, eq(variants.id, variantAttributes.variantId))
        .where(
          and(
            eq(variantAttributes.attributeName, attributeName),
            inArray(variants.productId, productIds),
          ),
        );
      for (const r of rows) addRow(r.productId, r);
    }

    return [...valueMasks.entries()]
      .sort((a, b) => a[0].localeCompare(b[0]))
      .map(([key, { label, mask }]) => {
        if (mask.length !== byteLen(size)) {
          throw new Error("mask byte length mismatch");
        }
        return {
          key,
          label,
          productMask: toBase64(mask),
          count: popcount(mask),
        };
      });
  }

  for (const attr of filterableAttrs) {
    // TODO(range-buckets): numeric attrs are treated as discrete chips for v1.
    const values = await buildAttributeValues(attr.attributeName, attr.scope);
    attributes.push({
      name: attr.attributeName,
      label: attr.displayLabel,
      scope: attr.scope,
      dataType: attr.dataType,
      unit: attr.unit,
      displayOrder: attr.displayOrder,
      values,
    });
  }

  // -------------------------------------------------------------------------
  // Family-mask synthesis.
  //
  // A "family axis" (e.g. attribute_name = "colorFamily") is filterable but no
  // productAttributes row ever carries it — every product stores the *specific*
  // value (e.g. attribute_name = "color", value_text = "Indigo Bloom"). The
  // family→specific link lives in attribute_values via the parent_id
  // adjacency list. After the per-attribute mask loop above, family
  // attributes therefore have empty `values` arrays. We synthesize them
  // here by OR-ing the masks of the child specifics that share a family
  // root, so a family count is exactly the de-duped sum of its children.
  // -------------------------------------------------------------------------

  const familyRoots = await db
    .select({
      id: attributeValues.id,
      attributeName: attributeValues.attributeName,
      valueText: attributeValues.valueText,
      displayLabel: attributeValues.displayLabel,
      displayOrder: attributeValues.displayOrder,
    })
    .from(attributeValues)
    .where(isNull(attributeValues.parentId));

  const familyRootIds = familyRoots.map((r) => r.id);
  const childRows = familyRootIds.length === 0
    ? []
    : await db
        .select({
          parentId: attributeValues.parentId,
          attributeName: attributeValues.attributeName,
          valueText: attributeValues.valueText,
        })
        .from(attributeValues)
        .where(inArray(attributeValues.parentId, familyRootIds));

  const childrenByParent = new Map<
    number,
    Array<{ attributeName: string; valueText: string }>
  >();
  for (const c of childRows) {
    if (c.parentId === null) continue;
    const arr = childrenByParent.get(c.parentId) ?? [];
    arr.push({ attributeName: c.attributeName, valueText: c.valueText });
    childrenByParent.set(c.parentId, arr);
  }

  // -------------------------------------------------------------------------
  // Specific-mask synthesis.
  //
  // Family axes (e.g. colorFamily) are filterable, but their child specifics
  // (e.g. `color`) are intentionally marked `isFilterable: false` so they
  // don't render as their own sidebar section. The bitmap index still needs
  // per-specific-value masks though — both because family-mask synthesis
  // below ORs over them, and because the sidebar shows per-child counts
  // when a family is expanded. We build them here, scoped to whichever
  // attribute the specific actually lives under (read from its own
  // categoryAttributes row when present; fall back to the family's scope).
  // -------------------------------------------------------------------------

  const filterableAttrNames = new Set(filterableAttrs.map((a) => a.attributeName));
  const attrInIndex = new Set(attributes.map((a) => a.name));
  const categoryAttrByName = new Map<string, AttrDef>(
    attrRows.map((a) => [
      a.attributeName,
      {
        attributeName: a.attributeName,
        displayLabel: a.displayLabel,
        dataType: a.dataType,
        unit: a.unit,
        displayOrder: a.displayOrder,
        scope: a.scope,
      },
    ]),
  );

  const specificsToBuild = new Map<string, "product" | "variant">();
  for (const root of familyRoots) {
    if (!filterableAttrNames.has(root.attributeName)) continue;
    const familyDef = filterableAttrs.find(
      (a) => a.attributeName === root.attributeName,
    );
    const familyScope = familyDef?.scope ?? "variant";
    const children = childrenByParent.get(root.id) ?? [];
    for (const child of children) {
      if (attrInIndex.has(child.attributeName)) continue;
      if (specificsToBuild.has(child.attributeName)) continue;
      const ownDef = categoryAttrByName.get(child.attributeName);
      const scope: "product" | "variant" =
        ownDef?.scope === "product" || ownDef?.scope === "variant"
          ? ownDef.scope
          : familyScope;
      specificsToBuild.set(child.attributeName, scope);
    }
  }

  for (const [specName, specScope] of specificsToBuild.entries()) {
    const values = await buildAttributeValues(specName, specScope);
    if (values.length === 0) continue;
    const ownDef = categoryAttrByName.get(specName);
    attributes.push({
      name: specName,
      label: ownDef?.displayLabel ?? specName,
      scope: specScope,
      dataType: "text",
      unit: ownDef?.unit ?? null,
      displayOrder: 9999,
      values,
    });
    attrInIndex.add(specName);
  }

  // Lookup table: specific (attributeName, valueText) -> mask. Built from
  // the (now-enlarged) `attributes` array.
  const specificMaskByKey = new Map<string, Uint8Array>();
  for (const a of attributes) {
    for (const v of a.values) {
      specificMaskByKey.set(`${a.name}::${v.key}`, fromBase64(v.productMask, size));
    }
  }

  // Group family roots by their family attribute_name (e.g. "colorFamily").
  const rootsByAttr = new Map<string, typeof familyRoots>();
  for (const r of familyRoots) {
    const arr = rootsByAttr.get(r.attributeName) ?? [];
    arr.push(r);
    rootsByAttr.set(r.attributeName, arr);
  }

  for (const a of attributes) {
    const roots = rootsByAttr.get(a.name);
    if (!roots || roots.length === 0) continue;

    const synthesized: FacetIndexValue[] = [];
    const sortedRoots = [...roots].sort(
      (x, y) =>
        (x.displayOrder ?? 0) - (y.displayOrder ?? 0) ||
        x.valueText.localeCompare(y.valueText),
    );

    for (const root of sortedRoots) {
      const children = childrenByParent.get(root.id) ?? [];
      let famMask: Uint8Array | null = null;
      for (const c of children) {
        const m = specificMaskByKey.get(`${c.attributeName}::${c.valueText}`);
        if (!m) continue;
        famMask = famMask === null ? new Uint8Array(m) : or(famMask, m);
      }
      if (famMask === null) continue;
      const cnt = popcount(famMask);
      if (cnt === 0) continue;
      synthesized.push({
        key: root.valueText,
        label: root.displayLabel,
        productMask: toBase64(famMask),
        count: cnt,
      });
    }

    if (synthesized.length > 0) {
      a.values = synthesized;
    }
  }

  return {
    version: 1,
    totalProducts: size,
    productIds,
    attributes,
  };
}

