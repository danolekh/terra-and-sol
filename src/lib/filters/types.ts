// Filter definitions returned by the collection loader. The sidebar reads
// these to render itself; URL helpers in ./url.ts parse search params into
// the FilterState shape and serialize back.

import type {
  FacetIndexPayload,
  FacetIndexAttribute,
  FacetIndexValue,
} from "#/db/schema/facets";

export type { FacetIndexPayload, FacetIndexAttribute, FacetIndexValue };

/**
 * Per-value display payload stamped onto FilterValueOption by the loader.
 * - `count` — show plain N (no selection in this attribute family yet, or
 *   this value is one of the currently-selected ones within its family).
 * - `selected` — same N as `count`, but the value is currently selected
 *   (UI uses this to render the "active" state).
 * - `delta` — show `+N` (other value(s) in this family are selected;
 *   selecting this one too would add N more products via OR semantics).
 */
export type FacetValueDisplay =
  | { kind: "count"; value: number }
  | { kind: "selected"; value: number }
  | { kind: "delta"; plus: number };

/** Flat keyed-by-attribute selection map consumed by computeFacetCounts. */
export type FilterSelections = Record<string, string[]>;

export type FacetCounts = {
  filteredCount: number;
  facets: Record<string, Record<string, FacetValueDisplay>>;
};

export type FilterValueOption = {
  /** Canonical value as stored (e.g. attribute_values.value_text). */
  value: string;
  /** Human-facing label. */
  label: string;
  /** Optional swatch fill (hex with leading "#"). */
  swatchHex: string | null;
  /** Per-value count display, stamped by the loader from the facet index. */
  count?: FacetValueDisplay;
  /**
   * For family-axis defs, the specific child values (rolled up from the
   * `attribute_values` adjacency list). Only populated when this option is a
   * family root with at least one child present in the category.
   */
  children?: Array<{
    value: string;
    label: string;
    swatchHex: string | null;
    count?: FacetValueDisplay;
  }>;
};

/** Sidebar grouping tag for booleans: "care" / "features" / null. */
export type GroupKey = "care" | "features" | null;

export type TextFilterDef = {
  kind: "text";
  /** EAV attribute name used when serializing this def to URL search. */
  attributeName: string;
  /** Sidebar header label. */
  displayLabel: string;
  /** UI dispatch key from category_attributes.renderer_key. */
  rendererKey: string;
  /** "product" or "variant" — informs how the server applies the filter. */
  scope: "product" | "variant";
  displayOrder: number;
  groupKey: GroupKey;
  values: FilterValueOption[];
  /**
   * For family axes only: the EAV attribute_name of the *specific* child
   * values (e.g. "color" for a family def of "colorFamily"). When set, the
   * URL contract allows the user to pick specifics directly via
   * `?<specificAttribute>=<csv>` instead of `?<attributeName>=<family-csv>`.
   */
  specificAttribute?: string;
};

export type RangeFilterDef = {
  kind: "range";
  attributeName: string;
  displayLabel: string;
  rendererKey: string;
  scope: "product" | "variant";
  displayOrder: number;
  groupKey: GroupKey;
  min: number;
  max: number;
  unit: string | null;
};

export type BooleanFilterDef = {
  kind: "boolean";
  attributeName: string;
  displayLabel: string;
  rendererKey: string;
  scope: "product" | "variant";
  displayOrder: number;
  groupKey: GroupKey;
  /** Count of products with this boolean = true under the current filter set. */
  count?: FacetValueDisplay;
};

export type FilterDef = TextFilterDef | RangeFilterDef | BooleanFilterDef;

// ---------------------------------------------------------------------------
// FilterState — URL-derived, normalized shape the sidebar / loader consume.
// ---------------------------------------------------------------------------

export type TextFilterValue = {
  kind: "text";
  /** Selected family/text values (csv of attribute_values.value_text). */
  values: string[];
};

export type RangeFilterValue = {
  kind: "range";
  /** Null = "unset" (i.e. use the def's min/max). */
  min: number | null;
  max: number | null;
};

export type BooleanFilterValue = {
  kind: "boolean";
  value: boolean;
};

export type FilterValue = TextFilterValue | RangeFilterValue | BooleanFilterValue;

/**
 * Map keyed by attribute_name. For family axes, the *user-facing* attribute
 * (e.g. "colorFamily") and the *specific* attribute (e.g. "color") are
 * separate entries — the URL can carry either, never both.
 */
export type FilterState = Record<string, FilterValue>;
