/**
 * Shared helpers for seed scripts. Wraps the EAV value-tagging pattern so
 * scripts can write `text("Stoneware")` / `num(2400)` / `bool(true)` and
 * the helpers split each value into the right column for productAttributes
 * and variantAttributes.
 *
 * Extracted from the original inline copies in seed-vases.ts / seed-bowls.ts.
 */

export type AttrValue =
  | { kind: "text"; value: string }
  | { kind: "numeric"; value: number }
  | { kind: "boolean"; value: boolean };

export const text = (value: string): AttrValue => ({ kind: "text", value });
export const num = (value: number): AttrValue => ({ kind: "numeric", value });
export const bool = (value: boolean): AttrValue => ({ kind: "boolean", value });

/**
 * Drizzle's `decimal` type expects a string at insert time to preserve precision.
 * `valueNumeric` is decimal(10,2), `price` is decimal(8,2).
 */
export const toDecimalString = (n: number, scale = 2) => n.toFixed(scale);

export const splitAttr = (v: AttrValue) => ({
  valueText: v.kind === "text" ? v.value : null,
  valueNumeric: v.kind === "numeric" ? toDecimalString(v.value) : null,
  valueBoolean: v.kind === "boolean" ? v.value : null,
});

export const slugify = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");
