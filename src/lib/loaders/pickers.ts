import { pickImage, variantAttrValue } from "#/lib/variant-match";
import { toCardImage, type CardImage, type ProductImage } from "./images";

// ---------------------------------------------------------------------------
// Pickers — server-side descriptor of every variant picker on the PDP.
// ---------------------------------------------------------------------------
//
// Two reasons this is built on the server, not the client:
//
//   1. The swatch preview for "Saffron Vine" on this particular product is
//      the AI-generated swatch image we already seeded for that color on
//      this product. One product's Saffron Vine and another's are different
//      shades, and the swatch image captures that — no client lookup table
//      can. We resolve the swatch via `pickImage(images, 'swatch', { color })`
//      at load time and ship the URL + blur/dominant-color fallback.
//
//   2. The renderer choice (swatch | pill | …) is per-category metadata in
//      `category_attributes.renderer_key`. Building the descriptor server-
//      side keeps the client free of an attribute-name-to-component switch.
//
// Cross-compatibility state ("this color forces a size change") stays on
// the client — it's a function of the current URL search state, which the
// loader doesn't see.

export type PickerOption = {
  // Canonical attribute value as it lives in the DB (text). For numeric/
  // boolean attributes this is the `normalizeAttrValue` string form.
  value: string;
  // Human-facing label. Same as `value` for text attributes today; kept
  // separate so renderers can localize or shorten without losing identity.
  label: string;
  // Swatch image for this option (already filtered to this product + this
  // attribute value). Null when no swatch image has been ingested yet.
  swatch: CardImage | null;
  // Average colour of the swatch asset. Used as the picker chip background
  // while the swatch image streams in, and as the standalone fallback when
  // `swatch` is null.
  dominantColorHex: string | null;
};

export type Picker = {
  attributeName: string;
  displayLabel: string;
  rendererKey: string;
  displayOrder: number;
  options: PickerOption[];
};

export type ProductForPickers = {
  variants: Array<{
    attributes: Array<{
      attributeName: string;
      valueText: string | null;
      valueNumeric: string | null;
      valueBoolean: boolean | null;
    }>;
  }>;
  category: {
    attributes: Array<{
      attributeName: string;
      displayLabel: string;
      dataType: string;
      scope: string;
      rendererKey: string;
      displayOrder: number | null;
    }>;
  };
};

export function buildPickers(
  product: ProductForPickers,
  images: ProductImage[],
): Picker[] {
  // The picker is rendered for variant-scope text attributes that actually
  // appear on this product's variants. Numeric variant attributes (weight,
  // diameter) follow from the chosen size/color implicitly — no picker.
  const present = new Set<string>();
  for (const v of product.variants) {
    for (const a of v.attributes) present.add(a.attributeName);
  }

  const selectable = product.category.attributes
    .filter(
      (a) =>
        a.scope === "variant" && a.dataType === "text" && present.has(a.attributeName),
    )
    .sort((a, b) => (a.displayOrder ?? 0) - (b.displayOrder ?? 0));

  return selectable.map((attr) => {
    const seen = new Set<string>();
    const values: string[] = [];
    for (const v of product.variants) {
      const val = variantAttrValue(v, attr.attributeName);
      if (val !== undefined && !seen.has(val)) {
        seen.add(val);
        values.push(val);
      }
    }

    const options: PickerOption[] = values.map((value) => {
      const swatchImg = pickImage(images, "swatch", {
        [attr.attributeName]: value,
      });
      return {
        value,
        label: value,
        swatch: toCardImage(swatchImg),
        dominantColorHex: swatchImg?.dominantColorHex ?? null,
      };
    });

    return {
      attributeName: attr.attributeName,
      displayLabel: attr.displayLabel,
      rendererKey: attr.rendererKey,
      displayOrder: attr.displayOrder ?? 0,
      options,
    };
  });
}
