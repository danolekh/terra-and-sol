/**
 * Variant / image-filter matching helpers.
 *
 * The schema's three-of-which-one-is-set pattern appears in both
 * `variant_attributes` and `product_image_filters`, so the same comparator
 * works for "does this variant satisfy these selections" and "does this image
 * filter row match the current selection".
 */

export type AttrLike = {
  valueText: string | null;
  valueNumeric: string | null;
  valueBoolean: boolean | null;
};

export type NamedAttr = AttrLike & { attributeName: string };

export const IMAGE_ROLES = [
  "hero",
  "gallery",
  "lifestyle",
  "detail",
  "scale",
  "swatch",
  "portrait",
  "studio",
  "process",
] as const;
export type ImageRole = (typeof IMAGE_ROLES)[number];

export function normalizeAttrValue(attr: AttrLike): string {
  if (attr.valueText !== null) return attr.valueText;
  if (attr.valueNumeric !== null) return attr.valueNumeric;
  if (attr.valueBoolean !== null) return attr.valueBoolean ? "true" : "false";
  return "";
}

export function variantAttrValue(
  variant: { attributes: NamedAttr[] },
  name: string,
): string | undefined {
  const attr = variant.attributes.find((a) => a.attributeName === name);
  return attr ? normalizeAttrValue(attr) : undefined;
}

export function matchesAll(
  variant: { attributes: NamedAttr[] },
  selections: Record<string, string>,
): boolean {
  return Object.entries(selections).every(
    ([name, value]) => variantAttrValue(variant, name) === value,
  );
}

export function countMatching(
  variant: { attributes: NamedAttr[] },
  selections: Record<string, string>,
  skip: string,
): number {
  let n = 0;
  for (const [name, value] of Object.entries(selections)) {
    if (name === skip) continue;
    if (variantAttrValue(variant, name) === value) n++;
  }
  return n;
}

export function attrsToRecord(attrs: NamedAttr[]): Record<string, string> {
  const out: Record<string, string> = {};
  for (const a of attrs) out[a.attributeName] = normalizeAttrValue(a);
  return out;
}

/**
 * True iff every filter row on this image is satisfied by the current
 * selection. 0 filter rows → true (applies to all variants).
 */
export function imageMatchesVariant(
  filters: NamedAttr[],
  selections: Record<string, string>,
): boolean {
  return filters.every(
    (f) => selections[f.attributeName] === normalizeAttrValue(f),
  );
}

export type ImageLike = {
  role: ImageRole;
  position: number;
  filters: NamedAttr[];
};

export const sortImagesByRelevance = <T extends ImageLike>(
  a: T,
  b: T,
) => {
  // put images without filters (applies-to-all) at the end, 
  // so that specifically-filtered images take priority over generic ones of the same role. 
  if (a.filters.length !== b.filters.length) return b.filters.length - a.filters.length;
  const pa = IMAGE_ROLES.indexOf(a.role);
  const pb = IMAGE_ROLES.indexOf(b.role);
  if (pa !== pb) return pa - pb;
  return a.position - b.position;
};
  

/**
 * All images whose filters are satisfied by `selections`, sorted by
 * (role priority, position). The PDP renders these in order.
 */
export function matchingAndSortedImages<T extends ImageLike>(
  images: T[],
  selections: Record<string, string>,
): T[] {
  return images
    .filter((img) => imageMatchesVariant(img.filters, selections))
    .slice()
    .sort(sortImagesByRelevance)
}

// ---------------------------------------------------------------------------
// SKU helpers — for the per-SKU PDP routing (`/product/<slug>/<sku>`).
// ---------------------------------------------------------------------------

/**
 * URL-safe form of a SKU. We lowercase it; SKUs already use [A-Z0-9-] so
 * no further transformation is needed.
 */
export function variantSkuPath(sku: string): string {
  return sku.toLowerCase();
}

/**
 * Find the variant whose SKU matches a URL segment (which is lowercased).
 * Returns null if no match — caller is responsible for the 404 / fallback.
 */
export function findVariantBySku<T extends { sku: string }>(
  variants: T[],
  skuLower: string,
): T | null {
  return variants.find((v) => v.sku.toLowerCase() === skuLower) ?? null;
}

/**
 * Resolve which SKU matches a partial attribute selection. Used when the
 * variant picker changes an axis: we recompute the closest matching SKU
 * and navigate to its URL. Falls back to the supplied variant when no
 * combination exactly matches (e.g. a color exists only at certain sizes).
 */
export function resolveVariantSku<
  V extends { sku: string; attributes: NamedAttr[] },
>(
  variants: V[],
  selection: Record<string, string>,
  fallback: V,
): string {
  const match = variants.find((v) => matchesAll(v, selection));
  return variantSkuPath((match ?? fallback).sku);
}

/**
 * One image of `role` for the current selection. Strategy:
 *   1. A specifically-filtered image whose filters match `selections`.
 *   2. Otherwise the no-filter image of the same role (applies-to-all).
 *   3. Otherwise null.
 */
export function pickImage<T extends ImageLike>(
  images: T[],
  role: ImageRole,
  selections: Record<string, string>,
): T | null {
  const sameRole = images.filter((img) => img.role === role);

  const specific = sameRole
    .filter(
      (img) =>
        img.filters.length > 0 && imageMatchesVariant(img.filters, selections),
    )
    .sort((a, b) => a.position - b.position);
  if (specific[0]) return specific[0];

  const generic = sameRole
    .filter((img) => img.filters.length === 0)
    .sort((a, b) => a.position - b.position);
  return generic[0] ?? null;
}
