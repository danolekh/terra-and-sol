/**
 * Shared family vocabulary for the attribute_values table.
 *
 * Each category's seed script imports the *_FAMILY_ROOTS arrays to upsert
 * the top-level family rows (idempotent across categories thanks to the
 * (attribute_name, value_text) unique constraint), then declares its own
 * per-specific → family slug map for child rows.
 *
 * Display labels here are the family chip labels shown in the filter
 * sidebar. swatchHex is only meaningful for visual axes (color); the rest
 * leave it null so the picker renders label-chip families instead.
 */

import {
  upsertAttributeValueRoots,
  upsertAttributeValueChildren,
} from "./upsert";

export type AttributeFamilyRoot = {
  /** Family slug — stored as attribute_values.value_text. */
  value: string;
  /** Human-facing label rendered next to the family chip. */
  label: string;
  /** 7-char hex (e.g. "#14365B") for the swatch fill, or null for non-visual axes. */
  swatchHex: string | null;
  /** Sort order in the sidebar. */
  displayOrder: number;
};

// ---------------------------------------------------------------------------
// Color
// ---------------------------------------------------------------------------

export const COLOR_FAMILY_ATTR = "colorFamily" as const;

export const COLOR_FAMILY_ROOTS: AttributeFamilyRoot[] = [
  { value: "blue",       label: "Cobalt",     swatchHex: "#14365B", displayOrder: 10 },
  { value: "terracotta", label: "Terracotta", swatchHex: "#C25A2C", displayOrder: 20 },
  { value: "green",      label: "Olive",      swatchHex: "#5C6F2A", displayOrder: 30 },
  { value: "ochre",      label: "Saffron",    swatchHex: "#BC8A3E", displayOrder: 40 },
  { value: "cream",      label: "Cream",      swatchHex: "#EFE3CB", displayOrder: 50 },
  { value: "red",        label: "Garnet",     swatchHex: "#7A1F22", displayOrder: 60 },
  { value: "pink",       label: "Rose",       swatchHex: "#D4A5A0", displayOrder: 70 },
  { value: "grey",       label: "Slate",      swatchHex: "#6B6E73", displayOrder: 80 },
  { value: "brown",      label: "Walnut",     swatchHex: "#4A2E1E", displayOrder: 90 },
  { value: "black",      label: "Charcoal",   swatchHex: "#1B1B1B", displayOrder: 100 },
];

// ---------------------------------------------------------------------------
// Size
// ---------------------------------------------------------------------------

export const SIZE_FAMILY_ATTR = "sizeFamily" as const;
export const SIZE_SPECIFIC_ATTR = "size" as const;

export const SIZE_FAMILY_ROOTS: AttributeFamilyRoot[] = [
  { value: "small",  label: "Small",  swatchHex: null, displayOrder: 10 },
  { value: "medium", label: "Medium", swatchHex: null, displayOrder: 20 },
  { value: "large",  label: "Large",  swatchHex: null, displayOrder: 30 },
];

// ---------------------------------------------------------------------------
// Technique
// ---------------------------------------------------------------------------

export const TECHNIQUE_FAMILY_ATTR = "techniqueFamily" as const;
export const TECHNIQUE_SPECIFIC_ATTR = "technique" as const;

export const TECHNIQUE_FAMILY_ROOTS: AttributeFamilyRoot[] = [
  { value: "thrown",     label: "Wheel-thrown", swatchHex: null, displayOrder: 10 },
  { value: "hand-built", label: "Hand-built",   swatchHex: null, displayOrder: 20 },
  { value: "cast",       label: "Cast",         swatchHex: null, displayOrder: 30 },
  { value: "decorated",  label: "Decorated",    swatchHex: null, displayOrder: 40 },
];

// ---------------------------------------------------------------------------
// Origin
// ---------------------------------------------------------------------------

export const ORIGIN_FAMILY_ATTR = "originCountry" as const;
export const ORIGIN_SPECIFIC_ATTR = "origin_region" as const;

export const ORIGIN_COUNTRY_ROOTS: AttributeFamilyRoot[] = [
  { value: "spain",    label: "Spain",    swatchHex: null, displayOrder: 10 },
  { value: "italy",    label: "Italy",    swatchHex: null, displayOrder: 20 },
  { value: "greece",   label: "Greece",   swatchHex: null, displayOrder: 30 },
  { value: "portugal", label: "Portugal", swatchHex: null, displayOrder: 40 },
  { value: "france",   label: "France",   swatchHex: null, displayOrder: 50 },
  { value: "morocco",  label: "Morocco",  swatchHex: null, displayOrder: 60 },
  { value: "england",  label: "England",  swatchHex: null, displayOrder: 70 },
  { value: "india",    label: "India",    swatchHex: null, displayOrder: 80 },
];

// ---------------------------------------------------------------------------
// Generic per-category seeder
// ---------------------------------------------------------------------------

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Tx = any;

/**
 * Upserts the global family roots for an attribute, then the per-specific
 * parent links from this category's values→family map. Logs progress and
 * warns about specifics that lack a family mapping (or whose family slug
 * isn't in the roots array). Used for color, size, technique, origin.
 */
export async function seedAttributeFamilies(
  tx: Tx,
  options: {
    /** Family attribute name (e.g. "colorFamily"). */
    familyAttribute: string;
    /** Specific attribute name (e.g. "color"). */
    specificAttribute: string;
    /** Family roots vocabulary. */
    roots: AttributeFamilyRoot[];
    /** Map of specific value → family slug. */
    valueToFamily: Record<string, string>;
    /** All specifics actually present in this category's variants/products. */
    usedValues: Iterable<string>;
    /** Logging prefix — defaults to specificAttribute. */
    logLabel?: string;
  },
): Promise<void> {
  const label = options.logLabel ?? options.specificAttribute;
  const familyLookup = await upsertAttributeValueRoots(
    tx,
    options.roots.map((r) => ({
      attributeName: options.familyAttribute,
      valueText: r.value,
      displayLabel: r.label,
      swatchHex: r.swatchHex,
      displayOrder: r.displayOrder,
    })),
  );
  console.log(
    `  attribute_values (${options.familyAttribute} roots): ${options.roots.length} upserted`,
  );

  const children = Object.entries(options.valueToFamily).map(
    ([valueText, parentValue]) => ({ valueText, parentValue }),
  );
  const result = await upsertAttributeValueChildren(
    tx,
    options.specificAttribute,
    options.familyAttribute,
    familyLookup,
    children,
  );
  console.log(
    `  attribute_values (${label} → family): ${result.inserted} upserted`,
  );
  if (result.skipped.length > 0) {
    console.warn(
      `  WARNING: ${result.skipped.length} ${label} values had unknown families: ${result.skipped.join(", ")}`,
    );
  }

  const used = new Set(options.usedValues);
  const missing = [...used].filter((c) => !(c in options.valueToFamily));
  if (missing.length > 0) {
    console.warn(
      `  WARNING: ${label} values used in PRODUCTS but missing from map: ${missing.join(", ")}`,
    );
  }
}

// ---------------------------------------------------------------------------
// Thin wrappers — call sites read better with named entry points.
// ---------------------------------------------------------------------------

export async function seedColorFamilies(
  tx: Tx,
  options: {
    colorFamilies: Record<string, string>;
    usedColors: Iterable<string>;
  },
): Promise<void> {
  return seedAttributeFamilies(tx, {
    familyAttribute: COLOR_FAMILY_ATTR,
    specificAttribute: "color",
    roots: COLOR_FAMILY_ROOTS,
    valueToFamily: options.colorFamilies,
    usedValues: options.usedColors,
    logLabel: "color",
  });
}

export async function seedSizeFamilies(
  tx: Tx,
  options: {
    sizeFamilies: Record<string, string>;
    usedSizes: Iterable<string>;
  },
): Promise<void> {
  return seedAttributeFamilies(tx, {
    familyAttribute: SIZE_FAMILY_ATTR,
    specificAttribute: SIZE_SPECIFIC_ATTR,
    roots: SIZE_FAMILY_ROOTS,
    valueToFamily: options.sizeFamilies,
    usedValues: options.usedSizes,
    logLabel: "size",
  });
}

export async function seedTechniqueFamilies(
  tx: Tx,
  options: {
    techniqueFamilies: Record<string, string>;
    usedTechniques: Iterable<string>;
  },
): Promise<void> {
  return seedAttributeFamilies(tx, {
    familyAttribute: TECHNIQUE_FAMILY_ATTR,
    specificAttribute: TECHNIQUE_SPECIFIC_ATTR,
    roots: TECHNIQUE_FAMILY_ROOTS,
    valueToFamily: options.techniqueFamilies,
    usedValues: options.usedTechniques,
    logLabel: "technique",
  });
}

export async function seedOriginCountries(
  tx: Tx,
  options: {
    originsByCountry: Record<string, string>;
    usedOrigins: Iterable<string>;
  },
): Promise<void> {
  return seedAttributeFamilies(tx, {
    familyAttribute: ORIGIN_FAMILY_ATTR,
    specificAttribute: ORIGIN_SPECIFIC_ATTR,
    roots: ORIGIN_COUNTRY_ROOTS,
    valueToFamily: options.originsByCountry,
    usedValues: options.usedOrigins,
    logLabel: "origin_region",
  });
}
