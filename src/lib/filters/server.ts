import { and, eq, inArray, or, sql, type SQL } from "drizzle-orm";
import {
  attributeValues,
  categories,
  categoryAttributes,
  products,
  productAttributes,
  variants,
  variantAttributes,
} from "#/db/schema";
import type { createDb } from "#/db";
import type {
  FilterDef,
  FilterValueOption,
  GroupKey,
  TextFilterDef,
} from "./types";

type Db = ReturnType<typeof createDb>;

type CategoryAttr = {
  attributeName: string;
  displayLabel: string;
  dataType: string;
  unit: string | null;
  isFilterable: boolean | null;
  displayOrder: number | null;
  scope: string;
  rendererKey: string;
  groupKey: string | null;
};

type AttributeValueRow = {
  id: number;
  attributeName: string;
  valueText: string;
  parentId: number | null;
  displayLabel: string;
  swatchHex: string | null;
  displayOrder: number | null;
};

/**
 * Resolved filter — already normalized against the def list. Variant-scope
 * text filters carry the *specific* attribute name to query (e.g. when the
 * user selects colorFamily=blue, we resolve to color in [specific colors]
 * and store the resolved set here so the SQL is straightforward).
 */
export type ResolvedFilter =
  | { kind: "text-variant"; attributeName: string; values: string[] }
  | { kind: "text-product"; attributeName: string; values: string[] }
  | {
      kind: "range-product";
      attributeName: string;
      min: number | null;
      max: number | null;
    }
  | {
      kind: "range-variant";
      attributeName: string;
      min: number | null;
      max: number | null;
    }
  | { kind: "boolean-product"; attributeName: string; value: boolean }
  | { kind: "boolean-variant"; attributeName: string; value: boolean }
  | { kind: "price-range"; min: number | null; max: number | null };

// ---------------------------------------------------------------------------
// Filter-def construction
// ---------------------------------------------------------------------------

function intDataType(dt: string): "text" | "numeric" | "boolean" | null {
  return dt === "text" || dt === "numeric" || dt === "boolean" ? dt : null;
}

/**
 * Builds the sidebar def list for the given category — or for the "all"
 * virtual category (categoryId = null), in which case we ship a small
 * cross-category shortlist: just colorFamily + price.
 *
 * Each text axis lists the values that exist in the category's
 * products/variants (no counts, no dynamic facet behavior — that's a
 * separate design pass). Family axes pull their children from
 * `attribute_values` adjacency list (parent → children).
 */
export async function buildFilterDefs(
  db: Db,
  categoryId: string | null,
): Promise<FilterDef[]> {
  // Categories whose products are in-scope. For "all" this is every category;
  // for a real category we just use its id.
  const productScope = categoryId
    ? sql`${products.categoryId} = ${categoryId}`
    : sql`TRUE`;

  // Attribute defs for the sidebar. For "all" we synthesize a fixed
  // shortlist: colorFamily + price (no DB read needed for the def list).
  const attrRows: CategoryAttr[] = categoryId
    ? ((await db
        .select({
          attributeName: categoryAttributes.attributeName,
          displayLabel: categoryAttributes.displayLabel,
          dataType: categoryAttributes.dataType,
          unit: categoryAttributes.unit,
          isFilterable: categoryAttributes.isFilterable,
          displayOrder: categoryAttributes.displayOrder,
          scope: categoryAttributes.scope,
          rendererKey: categoryAttributes.rendererKey,
          groupKey: categoryAttributes.groupKey,
        })
        .from(categoryAttributes)
        .where(
          and(
            eq(categoryAttributes.categoryId, categoryId),
            eq(categoryAttributes.isFilterable, true),
          ),
        )
        .orderBy(categoryAttributes.displayOrder)) as CategoryAttr[])
    : [
        {
          attributeName: "colorFamily",
          displayLabel: "Color",
          dataType: "text",
          unit: null,
          isFilterable: true,
          displayOrder: 10,
          scope: "variant",
          rendererKey: "swatch-family",
          groupKey: null,
        },
      ];

  // Load attribute_values for any text attribute defs in scope. We do this
  // in one shot so family + child rows arrive together.
  const textAttrNames = attrRows
    .filter((a) => a.dataType === "text")
    .map((a) => a.attributeName);

  const valueRows: AttributeValueRow[] =
    textAttrNames.length === 0
      ? []
      : ((await db
          .select({
            id: attributeValues.id,
            attributeName: attributeValues.attributeName,
            valueText: attributeValues.valueText,
            parentId: attributeValues.parentId,
            displayLabel: attributeValues.displayLabel,
            swatchHex: attributeValues.swatchHex,
            displayOrder: attributeValues.displayOrder,
          })
          .from(attributeValues)
          .where(
            // include rows whose attributeName is one of our text defs
            // (family roots) OR whose parent's attributeName is one of them
            // (specific child values living under a family root).
            or(
              inArray(attributeValues.attributeName, textAttrNames),
              sql`${attributeValues.parentId} IN (
                SELECT id FROM ${attributeValues}
                WHERE ${attributeValues.attributeName} IN (${sql.join(
                  textAttrNames.map((n) => sql`${n}`),
                  sql`, `,
                )})
              )`,
            ),
          )) as AttributeValueRow[]);

  const valueRowsByAttr = new Map<string, AttributeValueRow[]>();
  const valueRowById = new Map<number, AttributeValueRow>();
  for (const r of valueRows) {
    valueRowById.set(r.id, r);
    const arr = valueRowsByAttr.get(r.attributeName) ?? [];
    arr.push(r);
    valueRowsByAttr.set(r.attributeName, arr);
  }

  // Distinct values that exist in this category per text attribute —
  // unfiltered, used only to know which options to list. Stored as sets so
  // child/family lookups are O(1). We don't carry counts to the UI.
  const productScopedTextValues = new Map<string, Set<string>>();
  const variantScopedTextValues = new Map<string, Set<string>>();
  for (const def of attrRows) {
    if (def.dataType !== "text") continue;
    if (def.scope === "product") {
      const rows = await db.all<{ value_text: string }>(sql`
        SELECT DISTINCT ${productAttributes.valueText} AS value_text
        FROM ${productAttributes}
        INNER JOIN ${products}
          ON ${products.id} = ${productAttributes.productId}
        WHERE ${productAttributes.attributeName} = ${def.attributeName}
          AND ${productAttributes.valueText} IS NOT NULL
          AND ${productScope}
      `);
      productScopedTextValues.set(
        def.attributeName,
        new Set(rows.map((r) => r.value_text)),
      );
    } else {
      const rows = await db.all<{ value_text: string }>(sql`
        SELECT DISTINCT ${variantAttributes.valueText} AS value_text
        FROM ${variantAttributes}
        INNER JOIN ${variants}
          ON ${variants.id} = ${variantAttributes.variantId}
        INNER JOIN ${products}
          ON ${products.id} = ${variants.productId}
        WHERE ${variantAttributes.attributeName} = ${def.attributeName}
          AND ${variantAttributes.valueText} IS NOT NULL
          AND ${productScope}
      `);
      variantScopedTextValues.set(
        def.attributeName,
        new Set(rows.map((r) => r.value_text)),
      );
    }
  }

  // For family axes (e.g. colorFamily): also fetch the distinct specific
  // values present in this category so we know which children to surface
  // under each family root. Scope branches on the def — colorFamily/sizeFamily
  // are variant-scoped, techniqueFamily/originCountry are product-scoped.
  const presentChildIds = new Set<number>();
  for (const def of attrRows) {
    if (def.dataType !== "text") continue;
    const familyRows = (valueRowsByAttr.get(def.attributeName) ?? []).filter(
      (r) => r.parentId === null,
    );
    if (familyRows.length === 0) continue;
    const childAttrs = new Set<string>();
    for (const child of valueRows) {
      if (child.parentId === null) continue;
      const parent = valueRowById.get(child.parentId);
      if (parent && parent.attributeName === def.attributeName) {
        childAttrs.add(child.attributeName);
      }
    }
    for (const childAttrName of childAttrs) {
      const rows =
        def.scope === "product"
          ? await db.all<{ value_text: string }>(sql`
              SELECT DISTINCT ${productAttributes.valueText} AS value_text
              FROM ${productAttributes}
              INNER JOIN ${products}
                ON ${products.id} = ${productAttributes.productId}
              WHERE ${productAttributes.attributeName} = ${childAttrName}
                AND ${productAttributes.valueText} IS NOT NULL
                AND ${productScope}
            `)
          : await db.all<{ value_text: string }>(sql`
              SELECT DISTINCT ${variantAttributes.valueText} AS value_text
              FROM ${variantAttributes}
              INNER JOIN ${variants}
                ON ${variants.id} = ${variantAttributes.variantId}
              INNER JOIN ${products}
                ON ${products.id} = ${variants.productId}
              WHERE ${variantAttributes.attributeName} = ${childAttrName}
                AND ${variantAttributes.valueText} IS NOT NULL
                AND ${productScope}
            `);
      const present = new Set(rows.map((r) => r.value_text));
      for (const valueText of present) {
        const childRow = (valueRowsByAttr.get(childAttrName) ?? []).find(
          (r) => r.valueText === valueText,
        );
        if (!childRow || childRow.parentId === null) continue;
        presentChildIds.add(childRow.id);
      }
      const targetMap =
        def.scope === "product" ? productScopedTextValues : variantScopedTextValues;
      const existing = targetMap.get(childAttrName) ?? new Set<string>();
      for (const v of present) existing.add(v);
      targetMap.set(childAttrName, existing);
    }
  }

  // ---------------------------------------------------------------------
  // Build the FilterDef array.
  // ---------------------------------------------------------------------
  const defs: FilterDef[] = [];

  for (const def of attrRows) {
    const dt = intDataType(def.dataType);
    if (!dt) continue;
    const scope = def.scope === "product" ? "product" : "variant";
    const groupKey = (def.groupKey ?? null) as GroupKey;

    if (dt === "text") {
      const familyRoots = (valueRowsByAttr.get(def.attributeName) ?? [])
        .filter((r) => r.parentId === null)
        .sort(
          (a, b) =>
            (a.displayOrder ?? 0) - (b.displayOrder ?? 0) ||
            a.valueText.localeCompare(b.valueText),
        );

      const isFamilyAxis = familyRoots.length > 0;
      let specificAttribute: string | undefined;
      const values: FilterValueOption[] = [];

      if (isFamilyAxis) {
        // Determine the child attribute name (by convention a single
        // specific attribute per family axis).
        for (const child of valueRows) {
          if (
            child.parentId !== null &&
            valueRowById.get(child.parentId)?.attributeName ===
              def.attributeName
          ) {
            specificAttribute = child.attributeName;
            break;
          }
        }

        for (const root of familyRoots) {
          const childRowsForFamily = specificAttribute
            ? (valueRowsByAttr.get(specificAttribute) ?? []).filter(
                (c) => c.parentId === root.id && presentChildIds.has(c.id),
              )
            : [];
          if (childRowsForFamily.length === 0) continue;
          const children = specificAttribute
            ? childRowsForFamily
                .sort(
                  (a, b) =>
                    (a.displayOrder ?? 0) - (b.displayOrder ?? 0) ||
                    a.valueText.localeCompare(b.valueText),
                )
                .map((c) => ({
                  value: c.valueText,
                  label: c.displayLabel,
                  swatchHex: c.swatchHex,
                }))
            : undefined;
          values.push({
            value: root.valueText,
            label: root.displayLabel,
            swatchHex: root.swatchHex,
            children: children && children.length > 0 ? children : undefined,
          });
        }
      } else {
        // Plain text axis — distinct values from the EAV table.
        const present =
          (scope === "product"
            ? productScopedTextValues.get(def.attributeName)
            : variantScopedTextValues.get(def.attributeName)) ?? new Set<string>();
        const sorted = [...present].sort((a, b) => a.localeCompare(b));
        for (const value of sorted) {
          values.push({ value, label: value, swatchHex: null });
        }
      }

      if (values.length === 0) continue;

      const textDef: TextFilterDef = {
        kind: "text",
        attributeName: def.attributeName,
        displayLabel: def.displayLabel,
        rendererKey: def.rendererKey,
        scope,
        displayOrder: def.displayOrder ?? 0,
        groupKey,
        values,
      };
      if (specificAttribute) textDef.specificAttribute = specificAttribute;
      defs.push(textDef);
    } else if (dt === "numeric") {
      const result =
        scope === "product"
          ? await db.all<{ min: number | null; max: number | null }>(sql`
              SELECT MIN(${productAttributes.valueNumeric}) AS min,
                     MAX(${productAttributes.valueNumeric}) AS max
              FROM ${productAttributes}
              INNER JOIN ${products}
                ON ${products.id} = ${productAttributes.productId}
              WHERE ${productAttributes.attributeName} = ${def.attributeName}
                AND ${productAttributes.valueNumeric} IS NOT NULL
                AND ${productScope}
            `)
          : await db.all<{ min: number | null; max: number | null }>(sql`
              SELECT MIN(${variantAttributes.valueNumeric}) AS min,
                     MAX(${variantAttributes.valueNumeric}) AS max
              FROM ${variantAttributes}
              INNER JOIN ${variants}
                ON ${variants.id} = ${variantAttributes.variantId}
              INNER JOIN ${products}
                ON ${products.id} = ${variants.productId}
              WHERE ${variantAttributes.attributeName} = ${def.attributeName}
                AND ${variantAttributes.valueNumeric} IS NOT NULL
                AND ${productScope}
            `);
      const row = result[0];
      if (!row || row.min === null || row.max === null) continue;
      defs.push({
        kind: "range",
        attributeName: def.attributeName,
        displayLabel: def.displayLabel,
        rendererKey: def.rendererKey,
        scope,
        displayOrder: def.displayOrder ?? 0,
        groupKey,
        min: Number(row.min),
        max: Number(row.max),
        unit: def.unit,
      });
    } else if (dt === "boolean") {
      // Skip booleans that have no `true` rows at all in this category.
      const result =
        scope === "product"
          ? await db.all<{ exists_marker: number }>(sql`
              SELECT 1 AS exists_marker
              FROM ${productAttributes}
              INNER JOIN ${products}
                ON ${products.id} = ${productAttributes.productId}
              WHERE ${productAttributes.attributeName} = ${def.attributeName}
                AND ${productAttributes.valueBoolean} = 1
                AND ${productScope}
              LIMIT 1
            `)
          : await db.all<{ exists_marker: number }>(sql`
              SELECT 1 AS exists_marker
              FROM ${variantAttributes}
              INNER JOIN ${variants}
                ON ${variants.id} = ${variantAttributes.variantId}
              INNER JOIN ${products}
                ON ${products.id} = ${variants.productId}
              WHERE ${variantAttributes.attributeName} = ${def.attributeName}
                AND ${variantAttributes.valueBoolean} = 1
                AND ${productScope}
              LIMIT 1
            `);
      if (result.length === 0) continue;
      defs.push({
        kind: "boolean",
        attributeName: def.attributeName,
        displayLabel: def.displayLabel,
        rendererKey: def.rendererKey,
        scope,
        displayOrder: def.displayOrder ?? 0,
        groupKey,
      });
    }
  }

  // Synthetic price def — always present.
  const priceRows = await db.all<{ min: number | null; max: number | null }>(sql`
    SELECT MIN(${variants.price}) AS min,
           MAX(${variants.price}) AS max
    FROM ${variants}
    INNER JOIN ${products}
      ON ${products.id} = ${variants.productId}
    WHERE ${productScope}
  `);
  const priceRange = priceRows[0];
  if (priceRange && priceRange.min !== null && priceRange.max !== null) {
    defs.push({
      kind: "range",
      attributeName: "price",
      displayLabel: "Price",
      rendererKey: "slider",
      scope: "variant",
      // Slots right after Color (10) and Size (20) in the sidebar order.
      displayOrder: 30,
      groupKey: null,
      min: Math.floor(Number(priceRange.min)),
      max: Math.ceil(Number(priceRange.max)),
      unit: "$",
    });
  }

  defs.sort((a, b) => a.displayOrder - b.displayOrder);
  return defs;
}

// ---------------------------------------------------------------------------
// Filter resolution + SQL where-clause assembly
// ---------------------------------------------------------------------------

/**
 * Resolves raw URL search params against the def list, expanding family-axis
 * selections into the underlying specific attribute values (via
 * attribute_values children).
 */
export async function resolveFilters(
  db: Db,
  defs: FilterDef[],
  search: Record<string, string | string[] | boolean | undefined>,
): Promise<ResolvedFilter[]> {
  type SV = string | string[] | boolean | undefined;
  const readStrings = (v: SV): string[] => {
    if (v === undefined) return [];
    if (typeof v === "boolean") return [v ? "true" : "false"];
    if (Array.isArray(v)) return v.flatMap(readStrings);
    const t = v.trim();
    return t.length > 0 ? [t] : [];
  };
  const readNumber = (v: SV): number | null => {
    if (v === undefined) return null;
    if (typeof v === "boolean") return v ? 1 : 0;
    if (Array.isArray(v)) return readNumber(v[0]);
    const n = Number(v);
    return Number.isFinite(n) ? n : null;
  };

  const resolved: ResolvedFilter[] = [];

  // For family axes: when the URL specifies the family attribute, we need to
  // expand to specific values via attribute_values.parent_id.
  const familyExpansions = new Map<string, string[]>(); // attributeName -> family values
  const specificDirectly = new Map<string, string[]>();

  for (const def of defs) {
    if (def.kind === "text") {
      const familyValues = readStrings(search[def.attributeName]);
      const specificValues = def.specificAttribute
        ? readStrings(search[def.specificAttribute])
        : [];
      // Both URL forms can coexist (e.g. "family minus one specific" UX
      // produces ?colorFamily=blue&color=Some+Color). Family values get
      // expanded via attribute_values; specifics go straight to the EAV.
      if (def.specificAttribute) {
        if (familyValues.length > 0) {
          familyExpansions.set(def.attributeName, familyValues);
        }
        if (specificValues.length > 0) {
          specificDirectly.set(def.specificAttribute, specificValues);
        }
      } else if (familyValues.length > 0) {
        // Plain text axis: values map straight to the EAV table — no
        // attribute_values parent_id expansion needed.
        specificDirectly.set(def.attributeName, familyValues);
      }
    } else if (def.kind === "range") {
      const min = readNumber(search[`${def.attributeName}Min`]);
      const max = readNumber(search[`${def.attributeName}Max`]);
      if (min === null && max === null) continue;
      if (def.attributeName === "price") {
        resolved.push({ kind: "price-range", min, max });
      } else if (def.scope === "product") {
        resolved.push({
          kind: "range-product",
          attributeName: def.attributeName,
          min,
          max,
        });
      } else {
        resolved.push({
          kind: "range-variant",
          attributeName: def.attributeName,
          min,
          max,
        });
      }
    } else if (def.kind === "boolean") {
      const v = search[def.attributeName];
      const truthy =
        v === true ||
        v === "true" ||
        (Array.isArray(v) && (v[0] === "true" || (v[0] as unknown) === true));
      if (!truthy) continue;
      if (def.scope === "product") {
        resolved.push({
          kind: "boolean-product",
          attributeName: def.attributeName,
          value: true,
        });
      } else {
        resolved.push({
          kind: "boolean-variant",
          attributeName: def.attributeName,
          value: true,
        });
      }
    }
  }

  // Per-specific-attribute accumulator. Family expansions and direct
  // specifics target the same EAV attribute_name; we union them into a
  // single IN-list per attribute so the SQL is one EXISTS per axis.
  const valuesByAttr = new Map<
    string,
    { scope: "product" | "variant"; values: Set<string> }
  >();

  const recordValues = (
    attrName: string,
    scope: "product" | "variant",
    values: Iterable<string>,
  ) => {
    let bucket = valuesByAttr.get(attrName);
    if (!bucket) {
      bucket = { scope, values: new Set<string>() };
      valuesByAttr.set(attrName, bucket);
    }
    for (const v of values) bucket.values.add(v);
  };

  // Expand family selections to specific values via attribute_values.
  for (const [familyAttrName, familyValues] of familyExpansions.entries()) {
    const def = defs.find(
      (d) => d.kind === "text" && d.attributeName === familyAttrName,
    ) as TextFilterDef | undefined;
    const specificAttr = def?.specificAttribute;
    if (!specificAttr) continue;
    const childRows = (await db
      .select({ valueText: attributeValues.valueText })
      .from(attributeValues)
      .where(
        and(
          eq(attributeValues.attributeName, specificAttr),
          sql`${attributeValues.parentId} IN (
            SELECT id FROM ${attributeValues}
            WHERE ${attributeValues.attributeName} = ${familyAttrName}
              AND ${attributeValues.valueText} IN (${sql.join(
                familyValues.map((v) => sql`${v}`),
                sql`, `,
              )})
          )`,
        ),
      )) as Array<{ valueText: string }>;
    const expandedValues = childRows.map((r) => r.valueText);
    if (expandedValues.length === 0) continue;
    const scope = def?.scope === "product" ? "product" : "variant";
    recordValues(specificAttr, scope, expandedValues);
  }

  // Specific text selections — by scope.
  for (const [attrName, values] of specificDirectly.entries()) {
    const def = defs.find((d) => {
      if (d.kind !== "text") return false;
      return (
        d.attributeName === attrName || d.specificAttribute === attrName
      );
    }) as TextFilterDef | undefined;
    const scope = def?.scope === "product" ? "product" : "variant";
    recordValues(attrName, scope, values);
  }

  for (const [attrName, { scope, values }] of valuesByAttr.entries()) {
    resolved.push({
      kind: scope === "product" ? "text-product" : "text-variant",
      attributeName: attrName,
      values: [...values],
    });
  }

  return resolved;
}

/**
 * Compose a WHERE clause over `products` that applies all resolved filters.
 * Returns null when no filters are active. Variant-scope filters are
 * combined into a single EXISTS-on-variants subquery so all variant
 * constraints must be satisfied by *the same* variant. Product-scope
 * filters get their own independent EXISTS.
 */
export function buildProductWhere(filters: ResolvedFilter[]): SQL | null {
  if (filters.length === 0) return null;
  const clauses: SQL[] = [];

  // Bucket variant-scope filters together for the same-variant constraint.
  const variantTextFilters = filters.filter(
    (f): f is Extract<ResolvedFilter, { kind: "text-variant" }> =>
      f.kind === "text-variant",
  );
  const variantRangeFilters = filters.filter(
    (f): f is Extract<ResolvedFilter, { kind: "range-variant" }> =>
      f.kind === "range-variant",
  );
  const variantBoolFilters = filters.filter(
    (f): f is Extract<ResolvedFilter, { kind: "boolean-variant" }> =>
      f.kind === "boolean-variant",
  );
  const priceFilter = filters.find(
    (f): f is Extract<ResolvedFilter, { kind: "price-range" }> =>
      f.kind === "price-range",
  );

  const inList = (values: string[]) =>
    sql.join(
      values.map((v) => sql`${v}`),
      sql`, `,
    );

  const variantConstraints: SQL[] = [];
  for (const f of variantTextFilters) {
    variantConstraints.push(sql`EXISTS (
      SELECT 1 FROM ${variantAttributes}
      WHERE ${variantAttributes.variantId} = ${variants.id}
        AND ${variantAttributes.attributeName} = ${f.attributeName}
        AND ${variantAttributes.valueText} IN (${inList(f.values)})
    )`);
  }
  for (const f of variantRangeFilters) {
    const bounds: SQL[] = [];
    if (f.min !== null)
      bounds.push(sql`${variantAttributes.valueNumeric} >= ${String(f.min)}`);
    if (f.max !== null)
      bounds.push(sql`${variantAttributes.valueNumeric} <= ${String(f.max)}`);
    if (bounds.length === 0) continue;
    variantConstraints.push(sql`EXISTS (
      SELECT 1 FROM ${variantAttributes}
      WHERE ${variantAttributes.variantId} = ${variants.id}
        AND ${variantAttributes.attributeName} = ${f.attributeName}
        AND ${and(...bounds)}
    )`);
  }
  for (const f of variantBoolFilters) {
    variantConstraints.push(sql`EXISTS (
      SELECT 1 FROM ${variantAttributes}
      WHERE ${variantAttributes.variantId} = ${variants.id}
        AND ${variantAttributes.attributeName} = ${f.attributeName}
        AND ${variantAttributes.valueBoolean} = ${f.value}
    )`);
  }
  if (priceFilter) {
    if (priceFilter.min !== null)
      variantConstraints.push(sql`${variants.price} >= ${String(priceFilter.min)}`);
    if (priceFilter.max !== null)
      variantConstraints.push(sql`${variants.price} <= ${String(priceFilter.max)}`);
  }

  if (variantConstraints.length > 0) {
    clauses.push(sql`EXISTS (
      SELECT 1 FROM ${variants}
      WHERE ${variants.productId} = ${products.id}
        AND ${and(...variantConstraints)}
    )`);
  }

  // Product-scope filters: independent EXISTS each.
  for (const f of filters) {
    if (f.kind === "text-product") {
      clauses.push(sql`EXISTS (
        SELECT 1 FROM ${productAttributes}
        WHERE ${productAttributes.productId} = ${products.id}
          AND ${productAttributes.attributeName} = ${f.attributeName}
          AND ${productAttributes.valueText} IN (${inList(f.values)})
      )`);
    } else if (f.kind === "range-product") {
      const bounds: SQL[] = [];
      if (f.min !== null)
        bounds.push(sql`${productAttributes.valueNumeric} >= ${String(f.min)}`);
      if (f.max !== null)
        bounds.push(sql`${productAttributes.valueNumeric} <= ${String(f.max)}`);
      if (bounds.length === 0) continue;
      clauses.push(sql`EXISTS (
        SELECT 1 FROM ${productAttributes}
        WHERE ${productAttributes.productId} = ${products.id}
          AND ${productAttributes.attributeName} = ${f.attributeName}
          AND ${and(...bounds)}
      )`);
    } else if (f.kind === "boolean-product") {
      clauses.push(sql`EXISTS (
        SELECT 1 FROM ${productAttributes}
        WHERE ${productAttributes.productId} = ${products.id}
          AND ${productAttributes.attributeName} = ${f.attributeName}
          AND ${productAttributes.valueBoolean} = ${f.value}
      )`);
    }
  }

  return clauses.length > 0 ? (and(...clauses) ?? null) : null;
}

/**
 * Compute the matched-attributes for a product: for each variant-scope
 * filter, return the specific attribute → value pair from the *first*
 * variant of this product that satisfies all variant-scope filters. The
 * resulting record is forwarded to the PDP via `Link search` so the right
 * variant is pre-selected on click.
 */
export function computeMatchedAttributes(
  product: {
    variants: Array<{
      attributes: Array<{
        attributeName: string;
        valueText: string | null;
        valueNumeric: string | null;
        valueBoolean: boolean | null;
      }>;
    }>;
  },
  filters: ResolvedFilter[],
): Record<string, string> {
  const variantTextFilters = filters.filter(
    (f): f is Extract<ResolvedFilter, { kind: "text-variant" }> =>
      f.kind === "text-variant",
  );
  if (variantTextFilters.length === 0) return {};

  for (const v of product.variants) {
    let allMatch = true;
    const picked: Record<string, string> = {};
    for (const f of variantTextFilters) {
      const attr = v.attributes.find((a) => a.attributeName === f.attributeName);
      if (!attr || attr.valueText === null) {
        allMatch = false;
        break;
      }
      if (!f.values.includes(attr.valueText)) {
        allMatch = false;
        break;
      }
      picked[f.attributeName] = attr.valueText;
    }
    if (allMatch) return picked;
  }
  return {};
}

// ---------------------------------------------------------------------------
// Helper: resolve category id (or null for "all").
// ---------------------------------------------------------------------------

export async function resolveCategoryId(
  db: Db,
  slug: string,
): Promise<{ id: string; name: string; slug: string } | null | "all"> {
  if (slug === "all") return "all";
  const rows = (await db
    .select({
      id: categories.id,
      name: categories.name,
      slug: categories.slug,
    })
    .from(categories)
    .where(eq(categories.slug, slug))
    .limit(1)) as Array<{ id: string; name: string; slug: string }>;
  return rows[0] ?? null;
}

// Re-export inArray so callers compose product loaders without re-importing.
export { inArray };
