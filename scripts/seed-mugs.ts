/**
 * Seed: Mugs category
 *
 * Pure upsert: re-running adds new products without duplicating existing
 * ones. Slugs match → row updated in place; new slugs → new rows inserted.
 * No deletes.
 *
 * Side effect: writes products/mugs/manifest.json with one image slot per
 * image we plan to generate (per-color hero/detail/swatch + one shared
 * lifestyle per product). Per-product subdirs are created empty so the
 * generated images have somewhere to land.
 *
 * Run: npm run db:seed:mugs
 */

import { config } from "dotenv";
import { createDb } from "./lib/d1-db";
import { type AttrValue, text, num, bool, slugify } from "./lib/seed-helpers";
import {
  type Manifest,
  type ImageSlot,
  writeManifest,
} from "./lib/seed-manifest";
import {
  type CategoryAttrDef,
  upsertCategoryBySlug,
  upsertCategoryAttributes,
  upsertProductBySlug,
  upsertProductAttributes,
  upsertVariantBySku,
  upsertVariantAttributes,
} from "./lib/upsert";
import {
  seedColorFamilies,
  seedSizeFamilies,
  seedTechniqueFamilies,
  seedOriginCountries,
} from "./lib/attribute-families";
import { refreshFacetIndex } from "#/lib/filters/refresh";

// ---------------------------------------------------------------------------
// Category schema
// ---------------------------------------------------------------------------

const MUGS_ATTRIBUTES: CategoryAttrDef[] = [
  // Product-scoped — intrinsic to the design, same across all SKUs
  { attributeName: "material",         displayLabel: "Material",         dataType: "text",    unit: null, isFilterable: true,  displayOrder: 40, scope: "product" },
  { attributeName: "techniqueFamily",  displayLabel: "Technique",        dataType: "text",    unit: null, isFilterable: true,  displayOrder: 50, scope: "product", rendererKey: "pill" },
  { attributeName: "technique",        displayLabel: "Technique",        dataType: "text",    unit: null, isFilterable: false, displayOrder: 210, scope: "product" },
  { attributeName: "originCountry",    displayLabel: "Origin",           dataType: "text",    unit: null, isFilterable: true,  displayOrder: 60, scope: "product", rendererKey: "pill" },
  { attributeName: "origin_region",    displayLabel: "Origin",           dataType: "text",    unit: null, isFilterable: false, displayOrder: 220, scope: "product" },
  { attributeName: "handle_style",     displayLabel: "Handle Style",     dataType: "text",    unit: null, isFilterable: true,  displayOrder: 70, scope: "product" },
  { attributeName: "includes_saucer",  displayLabel: "Includes Saucer",  dataType: "boolean", unit: null, isFilterable: true,  displayOrder: 120, scope: "product", groupKey: "features" },
  { attributeName: "dishwasher_safe",  displayLabel: "Dishwasher Safe",  dataType: "boolean", unit: null, isFilterable: true,  displayOrder: 100, scope: "product", groupKey: "care" },
  { attributeName: "microwave_safe",   displayLabel: "Microwave Safe",   dataType: "boolean", unit: null, isFilterable: true,  displayOrder: 110, scope: "product", groupKey: "care" },
  { attributeName: "food_safe",        displayLabel: "Food Safe",        dataType: "boolean", unit: null, isFilterable: false, displayOrder: 230, scope: "product", groupKey: "care" },
  { attributeName: "handmade",         displayLabel: "Handmade",         dataType: "boolean", unit: null, isFilterable: true,  displayOrder: 130, scope: "product", groupKey: "features" },

  // Variant-scoped
  { attributeName: "color",        displayLabel: "Color",    dataType: "text",    unit: null, isFilterable: false, displayOrder: 240, scope: "variant", rendererKey: "swatch" },
  { attributeName: "colorFamily",  displayLabel: "Color",    dataType: "text",    unit: null, isFilterable: true,  displayOrder: 10,  scope: "variant", rendererKey: "swatch-family" },
  { attributeName: "sizeFamily",   displayLabel: "Size",     dataType: "text",    unit: null, isFilterable: true,  displayOrder: 20, scope: "variant", rendererKey: "pill" },
  { attributeName: "size",         displayLabel: "Size",     dataType: "text",    unit: null, isFilterable: false, displayOrder: 250, scope: "variant" },
  { attributeName: "finish",       displayLabel: "Finish",   dataType: "text",    unit: null, isFilterable: true,  displayOrder: 75, scope: "variant" },
  { attributeName: "capacity_ml",  displayLabel: "Capacity", dataType: "numeric", unit: "ml", isFilterable: true,  displayOrder: 80, scope: "variant" },
  { attributeName: "height_cm",    displayLabel: "Height",   dataType: "numeric", unit: "cm", isFilterable: true,  displayOrder: 90, scope: "variant" },
  { attributeName: "diameter_cm",  displayLabel: "Diameter", dataType: "numeric", unit: "cm", isFilterable: true,  displayOrder: 95, scope: "variant" },
  { attributeName: "weight_g",     displayLabel: "Weight",   dataType: "numeric", unit: "g",  isFilterable: false, displayOrder: 260, scope: "variant" },
];

// ---------------------------------------------------------------------------
// Variant helpers
// ---------------------------------------------------------------------------

// Doubles a base variant list by adding a "Matte" and a "Glossy" finish row
// for each entry. SKU suffix gets `-M` / `-G` appended; price is unchanged.
type BaseVariant = { skuSuffix: string; price: number; attributes: Record<string, AttrValue> };
function withFinishes(base: BaseVariant[]): BaseVariant[] {
  const out: BaseVariant[] = [];
  for (const v of base) {
    out.push({ skuSuffix: `${v.skuSuffix}-M`, price: v.price, attributes: { ...v.attributes, finish: text("Matte") } });
    out.push({ skuSuffix: `${v.skuSuffix}-G`, price: v.price, attributes: { ...v.attributes, finish: text("Glossy") } });
  }
  return out;
}

// ---------------------------------------------------------------------------
// Image prompt scaffolding
// ---------------------------------------------------------------------------

const STYLE_BLOCK =
  "Photographed in warm, soft Mediterranean afternoon light falling from the upper left, casting gentle shadows. " +
  "Surface is a slightly warm stucco-white plaster, faintly textured, not pure white. " +
  "Color palette in the scene: warm off-whites, terracotta, sunbaked ochre, deep cobalt blue, muted olive green. " +
  "Editorial product photography style, shallow depth of field, natural film grain, no digital sharpening. " +
  "Composition is calm and asymmetric, with generous negative space. No text, no watermarks, no logos, no people, no hands.";

type ColorImageVariant = {
  color: string;
  baseVariation: string;
  swatchVariation: string;
  heroAlt: string;
  detailAlt: string;
  swatchAlt: string;
};

type ImageBundle = {
  basePrompt: string;
  variationKey: "DECORATION" | "FINISH" | "GLAZE";
  views: { hero: string; detail: string };
  swatchTemplate: string;
  lifestyle: { prompt: string; alt: string };
  variants: ColorImageVariant[];
};

function assemble(template: string, vars: Record<string, string>): string {
  let result = template;
  for (const [k, v] of Object.entries(vars)) {
    result = result.replaceAll(`{{${k}}}`, v);
  }
  return result.replaceAll("[STYLE]", STYLE_BLOCK);
}

// Products with a matte/glossy finish axis get images generated per
// (color × finish). The finish phrase is appended to the assembled prompt so
// each finish reads correctly; Matte keeps the unsuffixed slot_id (so the
// already-uploaded matte files still match) while Glossy gets a `-glossy`
// suffix. See buildSlots below.
type Finish = { value: string; phrase: string; swatchPhrase: string };

const FINISHES: Finish[] = [
  {
    value: "Matte",
    phrase:
      "The glaze surface has a soft matte finish — light-absorbing, with no shine or reflection.",
    swatchPhrase:
      "The surface reads as a soft matte finish — light-absorbing, with no shine or reflection.",
  },
  {
    value: "Glossy",
    phrase:
      "The glaze surface has a bright glossy finish — smooth and reflective, catching and bouncing the light.",
    swatchPhrase:
      "The surface reads as a bright glossy finish — smooth and reflective, catching the light.",
  },
];

const finishSuffix = (finish: string) =>
  finish === "Matte" ? "" : `-${slugify(finish)}`;

// `finishes` undefined → original per-color behavior (single pass, no finish
// filter). When provided, emit hero/detail/swatch for each (color × finish).
function buildSlots(bundle: ImageBundle, finishes?: Finish[]): ImageSlot[] {
  const passes: (Finish | null)[] =
    finishes && finishes.length > 0 ? finishes : [null];

  const filtersFor = (color: string, f: Finish | null): Record<string, string> =>
    f ? { color, finish: f.value } : { color };
  const idFor = (base: string, f: Finish | null) =>
    f ? `${base}${finishSuffix(f.value)}` : base;
  const altFor = (alt: string, f: Finish | null) =>
    f ? `${alt} (${f.value})` : alt;
  const withClause = (prompt: string, clause: string | null) =>
    clause ? `${prompt} ${clause}` : prompt;

  const slots: ImageSlot[] = [];
  for (const f of passes) {
    for (const v of bundle.variants) {
      slots.push({
        slot_id: idFor(`hero-${slugify(v.color)}`, f),
        role: "hero",
        position: 0,
        filters: filtersFor(v.color, f),
        alt_text: altFor(v.heroAlt, f),
        prompt: withClause(
          assemble(bundle.basePrompt, { VIEW: bundle.views.hero, [bundle.variationKey]: v.baseVariation }),
          f?.phrase ?? null,
        ),
      });
    }
  }
  for (const f of passes) {
    for (const v of bundle.variants) {
      slots.push({
        slot_id: idFor(`detail-${slugify(v.color)}`, f),
        role: "detail",
        position: 0,
        filters: filtersFor(v.color, f),
        alt_text: altFor(v.detailAlt, f),
        prompt: withClause(
          assemble(bundle.basePrompt, { VIEW: bundle.views.detail, [bundle.variationKey]: v.baseVariation }),
          f?.phrase ?? null,
        ),
      });
    }
  }
  slots.push({
    slot_id: "lifestyle",
    role: "lifestyle",
    position: 0,
    filters: {},
    alt_text: bundle.lifestyle.alt,
    prompt: assemble(bundle.lifestyle.prompt, {}),
  });
  for (const f of passes) {
    for (const v of bundle.variants) {
      slots.push({
        slot_id: idFor(`swatch-${slugify(v.color)}`, f),
        role: "swatch",
        position: 0,
        filters: filtersFor(v.color, f),
        alt_text: altFor(v.swatchAlt, f),
        prompt: withClause(
          assemble(bundle.swatchTemplate, { SWATCH_VARIATION: v.swatchVariation }),
          f?.swatchPhrase ?? null,
        ),
      });
    }
  }
  return slots;
}

// A product has a finish axis when its variants carry a `finish` attribute
// (added by withFinishes). Such products get matte + glossy image slots.
const hasFinishAxis = (p: ProductDef) =>
  p.variants.some((v) => v.attributes.finish !== undefined);

// ---------------------------------------------------------------------------
// Product definitions (DB + image bundle)
// ---------------------------------------------------------------------------

type ProductDef = {
  name: string;
  attributes: Record<string, AttrValue>;
  variants: { skuSuffix: string; price: number; attributes: Record<string, AttrValue> }[];
  imageBundle: ImageBundle;
};

const HTCM_BUNDLE: ImageBundle = {
  basePrompt:
    "A handmade ceramic coffee mug, approximately 10cm tall and 8.5cm in rim diameter, with a pulled cylindrical handle, " +
    "sitting upright on a warm stucco-white plaster surface. Wheel-thrown stoneware with subtle visible throwing rings on the body. " +
    "{{VIEW}} {{FINISH}} [STYLE]",
  variationKey: "FINISH",
  views: {
    hero: "Three-quarter front view, slightly above eye level, the pulled handle on the right side fully visible in profile.",
    detail: "Side profile view, the mug perfectly perpendicular to the camera, the handle silhouette sharply defined against the plaster.",
  },
  swatchTemplate:
    "Extreme close-up texture of {{SWATCH_VARIATION}} on a wheel-thrown ceramic surface, square crop, filling the entire frame. " +
    "The glaze surface and faint horizontal lines of the wheel are visible. [STYLE]",
  lifestyle: {
    prompt:
      "A hand-thrown coffee mug filled with dark espresso sits on a sunlit kitchen counter beside an open paperback book " +
      "and a small dish of almond biscotti. A linen napkin in soft ochre is folded loosely nearby. " +
      "Warm morning Mediterranean light from a window out of frame. [STYLE]",
    alt: "Hand-thrown coffee mug with espresso and biscotti on a sunlit kitchen counter.",
  },
  variants: [
    {
      color: "Riverstone",
      baseVariation:
        "Glazed in a soft river-stone grey with subtle darker pooling at the base where the glaze gathers, " +
        "the surface a quiet satin sheen with faint blue undertones.",
      swatchVariation: "Soft river-stone grey glaze with subtle darker pooling and faint blue undertones",
      heroAlt: "Hand-Thrown Coffee Mug in Riverstone — grey stoneware with pulled handle.",
      detailAlt: "Side profile of Riverstone coffee mug showing handle silhouette.",
      swatchAlt: "Riverstone glaze swatch.",
    },
    {
      color: "Wheat Field",
      baseVariation:
        "Glazed in a warm wheat-yellow with cream highlights and a darker amber band where the glaze pools at the base, " +
        "the surface satin and slightly variegated.",
      swatchVariation: "Warm wheat-yellow glaze with cream highlights and amber pooling at the base",
      heroAlt: "Hand-Thrown Coffee Mug in Wheat Field — warm yellow stoneware mug.",
      detailAlt: "Side profile of Wheat Field coffee mug showing handle silhouette.",
      swatchAlt: "Wheat Field glaze swatch.",
    },
    {
      color: "Olive Grove",
      baseVariation:
        "Glazed in a deep olive-green with warm brown undertones where the glaze thins along the throwing rings, " +
        "the rim slightly darker, the body showing soft tonal shifts.",
      swatchVariation: "Deep olive-green glaze with warm brown undertones where it thins",
      heroAlt: "Hand-Thrown Coffee Mug in Olive Grove — deep green stoneware mug.",
      detailAlt: "Side profile of Olive Grove coffee mug showing handle silhouette.",
      swatchAlt: "Olive Grove glaze swatch.",
    },
  ],
};

const ECS_BUNDLE: ImageBundle = {
  basePrompt:
    "A handmade porcelain espresso cup paired with a matching saucer, sitting together on a warm stucco-white plaster surface. " +
    "The cup is approximately 6cm tall and 6cm in rim diameter with a small looped handle; the saucer is approximately 12cm across with " +
    "a recessed circle that cradles the cup. The porcelain is bright white with hand-painted decoration. " +
    "{{VIEW}} {{DECORATION}} [STYLE]",
  variationKey: "DECORATION",
  views: {
    hero: "Three-quarter front view, slightly above eye level, the cup centered on the saucer, the looped handle visible in profile.",
    detail: "Directly top-down view, the saucer filling about 75% of the frame with the cup centered on it, painted decoration fully readable.",
  },
  swatchTemplate:
    "Extreme close-up texture of hand-painted porcelain glaze, square crop, filling the entire frame. " +
    "{{SWATCH_VARIATION}} on bright white porcelain. Brushwork visible, soft sheen of tin glaze. [STYLE]",
  lifestyle: {
    prompt:
      "An espresso cup with its saucer on a sunlit marble countertop, holding a freshly pulled shot of espresso with a thin layer of crema. " +
      "Beside it lies a small silver spoon and a single sugar cube. A folded linen napkin in deep cobalt is half-visible. " +
      "Warm morning Mediterranean light. [STYLE]",
    alt: "Porcelain espresso cup and saucer with espresso and crema on marble.",
  },
  variants: [
    {
      color: "Espresso Brown",
      baseVariation:
        "Hand-painted with a continuous band of small coffee-bean motifs in rich espresso-brown around the cup's exterior rim " +
        "and the saucer's edge, with a single bean motif painted at the bottom center of the saucer.",
      swatchVariation: "Espresso-brown coffee-bean motifs painted on bright white porcelain",
      heroAlt: "Espresso Cup with Saucer in Espresso Brown — coffee-bean motif on white porcelain.",
      detailAlt: "Top view of Espresso Brown cup and saucer showing painted band.",
      swatchAlt: "Espresso Brown painted pattern swatch.",
    },
    {
      color: "Cream Crema",
      baseVariation:
        "Hand-painted with a soft cream-and-gold scroll pattern running along the cup's rim and the saucer's edge, " +
        "the strokes loose and calligraphic, with delicate gold dotted accents.",
      swatchVariation: "Cream and soft gold scroll pattern with delicate dotted accents on bright white porcelain",
      heroAlt: "Espresso Cup with Saucer in Cream Crema — cream-and-gold scrolls on porcelain.",
      detailAlt: "Top view of Cream Crema cup and saucer showing scroll pattern.",
      swatchAlt: "Cream Crema painted pattern swatch.",
    },
    {
      color: "Tile Cobalt",
      baseVariation:
        "Hand-painted with a band of deep cobalt-blue azulejo-style geometric tile motifs around the cup's exterior, " +
        "matched by a continuous tile-pattern border around the saucer's rim.",
      swatchVariation: "Deep cobalt-blue azulejo geometric tile motifs on bright white porcelain",
      heroAlt: "Espresso Cup with Saucer in Tile Cobalt — cobalt azulejo band on porcelain.",
      detailAlt: "Top view of Tile Cobalt cup and saucer showing tile border.",
      swatchAlt: "Tile Cobalt painted pattern swatch.",
    },
  ],
};

const TTU_BUNDLE: ImageBundle = {
  basePrompt:
    "A handmade porcelain tea tumbler with no handle, approximately 9cm tall and 7cm in diameter, a clean cylindrical form " +
    "with a slightly inward-curved waist, sitting upright on a warm stucco-white plaster surface. " +
    "The tumbler has a colored glaze that suggests Moroccan tea glasses translated into ceramic. " +
    "{{VIEW}} {{GLAZE}} [STYLE]",
  variationKey: "GLAZE",
  views: {
    hero: "Three-quarter front view, slightly above eye level, the full silhouette of the tumbler visible with its inward curve.",
    detail: "Side profile view, the tumbler perfectly perpendicular to the camera, the glaze color variation across the vertical surface visible.",
  },
  swatchTemplate:
    "Extreme close-up texture of {{SWATCH_VARIATION}} ceramic glaze, square crop, filling the entire frame. " +
    "The depth and translucency of the glaze and any color variation are clearly visible. [STYLE]",
  lifestyle: {
    prompt:
      "A pair of tea tumblers on a low brass tray, one filled with steaming mint tea, sprigs of fresh mint visible inside the glass. " +
      "A small bowl of sugar cubes and a long-handled silver teaspoon sit beside them. " +
      "Background softly out of focus, a hint of carved cedar woodwork. Warm afternoon Mediterranean light. [STYLE]",
    alt: "Pair of porcelain tea tumblers with mint tea on a brass tray.",
  },
  variants: [
    {
      color: "Mint Glass",
      baseVariation:
        "Glazed in a clear translucent mint-green with subtle deeper green where the glaze pools toward the base, " +
        "the surface glossy, evoking the look of pressed mint-glass teaware.",
      swatchVariation: "Translucent mint-green glaze with deeper green pooling toward the base",
      heroAlt: "Tea Tumbler in Mint Glass — translucent mint-green porcelain tumbler.",
      detailAlt: "Side profile of Mint Glass tea tumbler showing color variation.",
      swatchAlt: "Mint Glass glaze swatch.",
    },
    {
      color: "Atlas Blue",
      baseVariation:
        "Glazed in a deep Atlas-mountain blue with thin lighter veins of glaze breaking across the surface, " +
        "the color rich and slightly variegated, with a glossy finish.",
      swatchVariation: "Deep Atlas-mountain blue glaze with thin lighter veins breaking across the surface",
      heroAlt: "Tea Tumbler in Atlas Blue — deep blue porcelain tumbler.",
      detailAlt: "Side profile of Atlas Blue tea tumbler showing veined surface.",
      swatchAlt: "Atlas Blue glaze swatch.",
    },
    {
      color: "Rose Hibiscus",
      baseVariation:
        "Glazed in a soft dusty rose-pink with hibiscus-red where the glaze pools, the gradient gentle from top to bottom, " +
        "the surface glossy and slightly translucent at the rim.",
      swatchVariation: "Dusty rose-pink glaze with hibiscus-red pooling and gentle top-to-bottom gradient",
      heroAlt: "Tea Tumbler in Rose Hibiscus — dusty rose porcelain tumbler.",
      detailAlt: "Side profile of Rose Hibiscus tea tumbler showing color gradient.",
      swatchAlt: "Rose Hibiscus glaze swatch.",
    },
  ],
};

const SLC_BUNDLE: ImageBundle = {
  basePrompt:
    "A handmade ceramic latte cup, approximately 8cm tall and 11cm in rim diameter, wider than it is tall, " +
    "with a small pinched handle on one side, sitting upright on a warm stucco-white plaster surface. " +
    "Stoneware with speckle-glazed finish. {{VIEW}} {{GLAZE}} [STYLE]",
  variationKey: "GLAZE",
  views: {
    hero: "Three-quarter front view, slightly above eye level, the pinched handle visible on the right side, the wide low form clear.",
    detail: "Directly top-down view, the cup's wide rim filling about 70% of the frame so the speckle pattern in the well is clearly visible.",
  },
  swatchTemplate:
    "Extreme close-up texture of {{SWATCH_VARIATION}}, square crop, filling the entire frame. " +
    "The speckle pattern and the glaze surface are clearly visible. [STYLE]",
  lifestyle: {
    prompt:
      "A speckled latte cup on a wooden cafe table holding a warm latte with delicate rosetta latte art on top. " +
      "A small almond croissant on a folded napkin sits beside it, a hardback notebook half-open in the background. " +
      "Soft morning Mediterranean light. [STYLE]",
    alt: "Speckled latte cup with rosetta latte art and a croissant on a wooden cafe table.",
  },
  variants: [
    {
      color: "Salted Caramel",
      baseVariation:
        "Warm caramel-tan ceramic glaze with dense fine darker brown and white speckles scattered throughout, " +
        "the surface satin, the rim slightly darker where the glaze pools.",
      swatchVariation: "Warm caramel-tan glaze with dense fine darker brown and white speckles",
      heroAlt: "Speckled Latte Cup in Salted Caramel — caramel speckled stoneware.",
      detailAlt: "Top view of Salted Caramel latte cup showing speckle pattern in the well.",
      swatchAlt: "Salted Caramel speckle glaze swatch.",
    },
    {
      color: "Cobalt Stardust",
      baseVariation:
        "Deep cobalt-blue glaze with scattered fine white and cream speckles like distant stars, " +
        "the speckles denser around the rim and thinning toward the base.",
      swatchVariation: "Deep cobalt-blue glaze with fine white and cream speckles like distant stars",
      heroAlt: "Speckled Latte Cup in Cobalt Stardust — cobalt speckled stoneware.",
      detailAlt: "Top view of Cobalt Stardust latte cup showing speckle pattern in the well.",
      swatchAlt: "Cobalt Stardust speckle glaze swatch.",
    },
    {
      color: "Sage Speckle",
      baseVariation:
        "Muted sage-green glaze with scattered darker green and small cream speckles, " +
        "the surface matte, evoking a moss-covered stone.",
      swatchVariation: "Muted sage-green matte glaze with scattered darker green and cream speckles",
      heroAlt: "Speckled Latte Cup in Sage Speckle — sage speckled stoneware.",
      detailAlt: "Top view of Sage Speckle latte cup showing speckle pattern in the well.",
      swatchAlt: "Sage Speckle glaze swatch.",
    },
  ],
};

const CTM_BUNDLE: ImageBundle = {
  basePrompt:
    "A handmade ceramic tea mug, approximately 10cm tall and 9cm in rim diameter, with a curved loop handle, " +
    "sitting upright on a warm stucco-white plaster surface. The mug is stoneware with sgraffito carving — " +
    "patterns scratched through an outer slip layer to reveal the contrasting clay body beneath, wrapping the cylindrical body. " +
    "{{VIEW}} {{DECORATION}} [STYLE]",
  variationKey: "DECORATION",
  views: {
    hero: "Three-quarter front view, slightly above eye level, the curved loop handle visible on the right side, the carved pattern reading clearly across the body.",
    detail: "Close oblique view of the mug's body, the carved pattern occupying the central portion of the frame in sharp focus.",
  },
  swatchTemplate:
    "Extreme close-up texture of carved ceramic surface, square crop, filling the entire frame. " +
    "{{SWATCH_VARIATION}}. The scratched lines and slip-layer contrast are clearly visible. [STYLE]",
  lifestyle: {
    prompt:
      "A carved tea mug on a sunlit garden table beside a small ceramic teapot, the mug holding a fragrant herbal tea. " +
      "A sprig of fresh mint rests beside the mug, and a worn linen napkin lies bunched nearby. " +
      "Soft afternoon Mediterranean light filtered through olive leaves. [STYLE]",
    alt: "Carved tea mug with herbal tea beside a teapot on a sunlit garden table.",
  },
  variants: [
    {
      color: "Cypress Carve",
      baseVariation:
        "Outer slip layer is a deep cypress-green; the carved pattern reveals pale buff clay underneath, " +
        "with motifs of slim vertical cypress-tree silhouettes wrapping the body of the mug.",
      swatchVariation: "Deep cypress-green slip carved through to pale buff clay in cypress-tree silhouettes",
      heroAlt: "Carved Tea Mug in Cypress Carve — green slip carved with cypress motif.",
      detailAlt: "Close view of Cypress Carve mug showing cypress-tree silhouettes.",
      swatchAlt: "Cypress Carve sgraffito swatch.",
    },
    {
      color: "Aegean Wave",
      baseVariation:
        "Outer slip layer is a deep Aegean-blue; the carved pattern reveals cream clay underneath, " +
        "with motifs of cresting wave curves and small dot accents flowing horizontally around the body.",
      swatchVariation: "Aegean-blue slip carved to cream clay in cresting wave curves and dots",
      heroAlt: "Carved Tea Mug in Aegean Wave — blue slip carved with wave motif.",
      detailAlt: "Close view of Aegean Wave mug showing wave curves.",
      swatchAlt: "Aegean Wave sgraffito swatch.",
    },
    {
      color: "Sunset Etch",
      baseVariation:
        "Outer slip layer is a warm sunset-coral; the carved pattern reveals darker terracotta clay underneath, " +
        "with motifs of radiating sunray lines arranged in horizontal bands around the body.",
      swatchVariation: "Warm sunset-coral slip carved to darker terracotta in radiating sunray bands",
      heroAlt: "Carved Tea Mug in Sunset Etch — coral slip carved with sunray motif.",
      detailAlt: "Close view of Sunset Etch mug showing radiating sunrays.",
      swatchAlt: "Sunset Etch sgraffito swatch.",
    },
  ],
};

const HCC_BUNDLE: ImageBundle = {
  basePrompt:
    "A handmade ceramic cappuccino cup paired with a matching saucer, sitting together on a warm stucco-white plaster surface. " +
    "The cup is approximately 8cm tall and 9cm in rim diameter with a pulled handle; the saucer is approximately 14cm across with a " +
    "recessed circle that cradles the cup. The ceramic body is a soft warm white with hand-painted folk motifs. " +
    "{{VIEW}} {{DECORATION}} [STYLE]",
  variationKey: "DECORATION",
  views: {
    hero: "Three-quarter front view, slightly above eye level, the cup centered on the saucer, the pulled handle on the right visible in profile.",
    detail: "Directly top-down view, the saucer filling about 75% of the frame with the cup centered on it, painted folk motifs fully readable.",
  },
  swatchTemplate:
    "Extreme close-up texture of hand-painted folk-motif ceramic glaze, square crop, filling the entire frame. " +
    "{{SWATCH_VARIATION}} on soft warm white. Brushwork is loose and painterly. [STYLE]",
  lifestyle: {
    prompt:
      "A hand-painted cappuccino cup with its saucer on a sunlit Italian cafe table, holding a freshly poured cappuccino with " +
      "delicate latte-art foam. A small biscotti rests on the saucer's edge. A copy of an Italian newspaper is loosely folded " +
      "beside it. Warm late-morning Mediterranean light. [STYLE]",
    alt: "Hand-painted cappuccino cup and saucer with cappuccino on a sunlit Italian cafe table.",
  },
  variants: [
    {
      color: "Lemon Grove",
      baseVariation:
        "Hand-painted with a cheerful Vietri-style lemon and green-leaf motif — bright lemons clustered with leaves " +
        "wrapping the cup's body, and a single matching cluster painted at the bottom of the saucer's well.",
      swatchVariation: "Bright lemon-yellow and leaf-green folk motif on soft warm white",
      heroAlt: "Hand-Painted Cappuccino Cup in Lemon Grove — lemon and leaf folk motif.",
      detailAlt: "Top view of Lemon Grove cup and saucer showing lemon clusters.",
      swatchAlt: "Lemon Grove painted pattern swatch.",
    },
    {
      color: "Pomegranate Folk",
      baseVariation:
        "Hand-painted with a pomegranate folk motif in deep red and ochre — split-pomegranate shapes interspersed with " +
        "small leaves and curling vines around the cup's body, repeated as a border around the saucer's edge.",
      swatchVariation: "Deep red and ochre pomegranate folk motif with leaves and vines on soft warm white",
      heroAlt: "Hand-Painted Cappuccino Cup in Pomegranate Folk — pomegranate folk motif.",
      detailAlt: "Top view of Pomegranate Folk cup and saucer showing pomegranate border.",
      swatchAlt: "Pomegranate Folk painted pattern swatch.",
    },
    {
      color: "Vineyard Blue",
      baseVariation:
        "Hand-painted with a vineyard folk motif in deep blue — clusters of grapes with curling tendrils and leaves " +
        "wrapping the cup's body, with a continuous vine border around the saucer's rim.",
      swatchVariation: "Deep blue grape-and-vine folk motif on soft warm white",
      heroAlt: "Hand-Painted Cappuccino Cup in Vineyard Blue — blue vine folk motif.",
      detailAlt: "Top view of Vineyard Blue cup and saucer showing grape vines.",
      swatchAlt: "Vineyard Blue painted pattern swatch.",
    },
  ],
};

// ---------------------------------------------------------------------------
// Image bundles — new products
// ---------------------------------------------------------------------------

const SBM_BUNDLE: ImageBundle = {
  basePrompt:
    "A handmade ceramic bistro mug, approximately 11cm tall and 9cm in rim diameter, with a small curved D-handle and a softly tapered foot, " +
    "sitting upright on a warm stucco-white plaster surface. Wheel-thrown stoneware with a hand-banded horizontal glaze line at the upper third. " +
    "{{VIEW}} {{GLAZE}} [STYLE]",
  variationKey: "GLAZE",
  views: {
    hero: "Three-quarter front view, slightly above eye level, the D-handle visible on the right side, the horizontal glaze band reading clearly.",
    detail: "Side profile view, perpendicular to the camera, the handle silhouette crisp and the painted band running edge to edge.",
  },
  swatchTemplate:
    "Extreme close-up texture of {{SWATCH_VARIATION}} on a wheel-thrown ceramic surface, square crop, filling the entire frame. " +
    "The horizontal glaze band crosses the upper third, with subtle pooling along its lower edge. [STYLE]",
  lifestyle: {
    prompt:
      "A bistro mug filled with cafe-au-lait sits on the zinc counter of a small Lyon bistro, beside a half-eaten butter croissant on parchment. " +
      "A waxed bistro menu card leans against a small carafe of water. Morning light spills in through tall glass. [STYLE]",
    alt: "Bistro mug with cafe au lait on a zinc bistro counter beside a croissant.",
  },
  variants: [
    {
      color: "Honey Amber",
      baseVariation: "Glazed in a warm transparent honey amber across the body, with a darker amber horizontal band at the upper third where the glaze layers double.",
      swatchVariation: "Warm transparent honey-amber glaze with a darker doubled band at the upper third",
      heroAlt: "Stoneware Bistro Mug in Honey Amber — warm amber stoneware with horizontal band.",
      detailAlt: "Side profile of Honey Amber bistro mug.",
      swatchAlt: "Honey Amber glaze swatch.",
    },
    {
      color: "Smoke Slate",
      baseVariation: "Glazed in a soft smoky slate-grey across the body, with a deeper graphite horizontal band at the upper third edged in thin charcoal.",
      swatchVariation: "Soft smoky slate-grey glaze with a deeper graphite band edged in charcoal",
      heroAlt: "Stoneware Bistro Mug in Smoke Slate — slate-grey stoneware with graphite band.",
      detailAlt: "Side profile of Smoke Slate bistro mug.",
      swatchAlt: "Smoke Slate glaze swatch.",
    },
    {
      color: "Ivory Lace",
      baseVariation: "Glazed in a warm ivory cream across the body, with a finely brushed ivory-on-cream horizontal band at the upper third that reads as faint lacework.",
      swatchVariation: "Warm ivory-cream glaze with a brushed ivory band reading as faint lacework",
      heroAlt: "Stoneware Bistro Mug in Ivory Lace — ivory-cream stoneware with lacework band.",
      detailAlt: "Side profile of Ivory Lace bistro mug.",
      swatchAlt: "Ivory Lace glaze swatch.",
    },
  ],
};

const HMCC_BUNDLE: ImageBundle = {
  basePrompt:
    "A handmade ceramic cortado cup with a hammered metallic-looking surface, approximately 7cm tall and 7cm in rim diameter, " +
    "with a small looped handle, sitting upright on a warm stucco-white plaster surface. The body is dimpled with shallow facets like hand-hammered copperware. " +
    "{{VIEW}} {{FINISH}} [STYLE]",
  variationKey: "FINISH",
  views: {
    hero: "Three-quarter front view, slightly above eye level, the looped handle visible on the right, the hammered dimples catching the side light.",
    detail: "Close oblique side view, the hammered texture filling the central portion of the frame in sharp relief.",
  },
  swatchTemplate:
    "Extreme close-up texture of a hammered ceramic surface, square crop, filling the entire frame. " +
    "{{SWATCH_VARIATION}}. Shallow dimples catch raking light, with subtle metallic sheen at their rims. [STYLE]",
  lifestyle: {
    prompt:
      "A pair of hammered cortado cups on a marble cafe counter, each holding a freshly pulled cortado with crema settling. " +
      "An empty small glass of water sits beside them. Afternoon Mediterranean light catches the hammered surface. [STYLE]",
    alt: "Pair of hammered cortado cups with crema on a marble counter.",
  },
  variants: [
    {
      color: "Copper Hammer",
      baseVariation: "Glazed in a warm metallic copper that pools darker into the hammered dimples, the high points catching a brighter rose-copper sheen.",
      swatchVariation: "Warm metallic copper glaze pooling dark in hammered dimples with rose-copper highlights",
      heroAlt: "Hammered Cortado Cup in Copper Hammer — copper-glazed hammered ceramic.",
      detailAlt: "Close view of Copper Hammer cup showing hammered dimples in raking light.",
      swatchAlt: "Copper Hammer glaze swatch.",
    },
    {
      color: "Pewter Mist",
      baseVariation: "Glazed in a soft pewter grey that pools darker into the hammered dimples, the high points catching a cool silvery sheen.",
      swatchVariation: "Soft pewter-grey glaze pooling dark in hammered dimples with cool silvery highlights",
      heroAlt: "Hammered Cortado Cup in Pewter Mist — pewter-glazed hammered ceramic.",
      detailAlt: "Close view of Pewter Mist cup showing hammered dimples.",
      swatchAlt: "Pewter Mist glaze swatch.",
    },
    {
      color: "Brushed Sand",
      baseVariation: "Glazed in a warm brushed-sand beige that pools into the hammered dimples, the high points catching a faintly golden satin sheen.",
      swatchVariation: "Warm brushed-sand beige glaze pooling in dimples with faint golden satin highlights",
      heroAlt: "Hammered Cortado Cup in Brushed Sand — sand-glazed hammered ceramic.",
      detailAlt: "Close view of Brushed Sand cup showing hammered dimples.",
      swatchAlt: "Brushed Sand glaze swatch.",
    },
  ],
};

const PFTC_BUNDLE: ImageBundle = {
  basePrompt:
    "A handmade porcelain tea cup paired with a matching saucer, sitting together on a warm stucco-white plaster surface. " +
    "The cup is approximately 7cm tall and 8cm in rim diameter with a pulled handle; the saucer is approximately 13cm across with a recessed circle. " +
    "The porcelain is soft warm white, with hand-painted Coimbra-style folk motifs running around the cup and the saucer's edge. " +
    "{{VIEW}} {{DECORATION}} [STYLE]",
  variationKey: "DECORATION",
  views: {
    hero: "Three-quarter front view, slightly above eye level, the cup centered on the saucer, the pulled handle on the right visible in profile.",
    detail: "Directly top-down view, the saucer filling about 75% of the frame, the painted folk motifs readable in detail.",
  },
  swatchTemplate:
    "Extreme close-up texture of hand-painted folk-motif porcelain glaze, square crop, filling the entire frame. " +
    "{{SWATCH_VARIATION}} on soft warm white. Brushwork is gestural and Coimbra-style. [STYLE]",
  lifestyle: {
    prompt:
      "A folk-painted tea cup and saucer on a sunlit wooden side table beside a small painted teapot, the cup holding pale chamomile tea. " +
      "A small embroidered linen napkin in deep indigo rests beside the saucer. Soft late-morning Mediterranean light. [STYLE]",
    alt: "Folk-painted tea cup and saucer with chamomile tea on a sunlit wooden side table.",
  },
  variants: [
    {
      color: "Field Poppy",
      baseVariation: "Painted with a band of vermilion field-poppy blooms and slender green stems wrapping the cup, with a single poppy in the well of the saucer.",
      swatchVariation: "Vermilion poppy blooms and green stems painted on soft warm white",
      heroAlt: "Painted Folk Tea Cup in Field Poppy — vermilion poppies on porcelain.",
      detailAlt: "Top view of Field Poppy cup and saucer showing painted poppies.",
      swatchAlt: "Field Poppy painted pattern swatch.",
    },
    {
      color: "Goldenrod Folk",
      baseVariation: "Painted with a band of goldenrod-yellow folk florets and tiny ochre leaves around the cup, repeated as a continuous border on the saucer's rim.",
      swatchVariation: "Goldenrod-yellow florets and ochre leaves painted on soft warm white",
      heroAlt: "Painted Folk Tea Cup in Goldenrod Folk — goldenrod florets on porcelain.",
      detailAlt: "Top view of Goldenrod Folk cup and saucer showing painted florets.",
      swatchAlt: "Goldenrod Folk painted pattern swatch.",
    },
    {
      color: "Iris Sprig",
      baseVariation: "Painted with a band of soft violet-blue iris sprigs and pale silvery leaves around the cup, with a single iris in the well of the saucer.",
      swatchVariation: "Violet-blue iris sprigs and silvery leaves painted on soft warm white",
      heroAlt: "Painted Folk Tea Cup in Iris Sprig — violet iris on porcelain.",
      detailAlt: "Top view of Iris Sprig cup and saucer showing painted iris sprigs.",
      swatchAlt: "Iris Sprig painted pattern swatch.",
    },
  ],
};

const RSM_BUNDLE: ImageBundle = {
  basePrompt:
    "A handmade earthenware soup mug, approximately 9cm tall and 11cm in rim diameter, broader than tall, with a generously pulled handle, " +
    "sitting upright on a warm stucco-white plaster surface. The exterior is partially unglazed terracotta clay, the interior fully glazed. " +
    "{{VIEW}} {{GLAZE}} [STYLE]",
  variationKey: "GLAZE",
  views: {
    hero: "Three-quarter front view, slightly above eye level, the pulled handle on the right side and a glimpse of the glazed interior visible.",
    detail: "Close oblique view, raking light across the unglazed exterior showing the clay's grain, the inner glaze rim catching highlights.",
  },
  swatchTemplate:
    "Extreme close-up texture of {{SWATCH_VARIATION}}, square crop, filling the entire frame. " +
    "The contrast between unglazed terracotta clay and inner glaze surface is clearly visible. [STYLE]",
  lifestyle: {
    prompt:
      "A rustic soup mug filled with a chunky tomato bisque, a torn end of crusty country bread resting on the rim. " +
      "A wooden spoon and a small ramekin of grated parmesan sit beside it on a sun-warmed pine kitchen table. " +
      "Late-morning Provençal light. [STYLE]",
    alt: "Rustic soup mug with tomato bisque and crusty bread on a pine kitchen table.",
  },
  variants: [
    {
      color: "Hearth Red",
      baseVariation: "Unglazed warm hearth-red terracotta exterior, contrasting with a deep glossy hearth-red interior glaze that pools darker at the bottom.",
      swatchVariation: "Unglazed warm hearth-red terracotta beside deep glossy hearth-red interior glaze",
      heroAlt: "Rustic Soup Mug in Hearth Red — hearth-red terracotta with glossy interior.",
      detailAlt: "Close view of Hearth Red soup mug showing unglazed exterior and interior rim.",
      swatchAlt: "Hearth Red glaze swatch.",
    },
    {
      color: "Burlap Tan",
      baseVariation: "Unglazed pale burlap-tan terracotta exterior with subtle fingerprint marks, contrasting with a soft cream interior glaze with darker pooling.",
      swatchVariation: "Unglazed burlap-tan terracotta beside soft cream interior glaze pooling darker",
      heroAlt: "Rustic Soup Mug in Burlap Tan — burlap-tan terracotta with cream interior.",
      detailAlt: "Close view of Burlap Tan soup mug showing exterior fingerprints.",
      swatchAlt: "Burlap Tan glaze swatch.",
    },
    {
      color: "Soup Sage",
      baseVariation: "Unglazed warm terracotta exterior, contrasting with a deep matte sage-green interior glaze that pools slightly darker at the base.",
      swatchVariation: "Unglazed warm terracotta beside deep matte sage-green interior glaze pooling at the base",
      heroAlt: "Rustic Soup Mug in Soup Sage — terracotta with sage-green interior.",
      detailAlt: "Close view of Soup Sage soup mug showing sage-green interior rim.",
      swatchAlt: "Soup Sage glaze swatch.",
    },
  ],
};

const GTM_BUNDLE: ImageBundle = {
  basePrompt:
    "A handmade ceramic travel mug, approximately 14cm tall and 8cm in rim diameter, tapered cylinder with a fitted ceramic lid and silicone gasket, " +
    "sitting upright on a warm stucco-white plaster surface. Slip-cast stoneware with hand-applied glaze, no exterior handle. " +
    "{{VIEW}} {{GLAZE}} [STYLE]",
  variationKey: "GLAZE",
  views: {
    hero: "Three-quarter front view, slightly above eye level, the full silhouette and the fitted lid visible.",
    detail: "Side profile view, perpendicular to the camera, the gentle taper from base to lid sharply defined against the plaster.",
  },
  swatchTemplate:
    "Extreme close-up texture of {{SWATCH_VARIATION}} on a smooth slip-cast ceramic surface, square crop, filling the entire frame. " +
    "The glaze's depth and any subtle variation are clearly visible. [STYLE]",
  lifestyle: {
    prompt:
      "A ceramic travel mug stands on a windowsill beside a leather notebook and a pair of folded reading glasses, " +
      "the lid fitted snugly on top. Soft morning Mediterranean light spills across the sill. " +
      "A small terracotta saucer with two espresso beans sits nearby. [STYLE]",
    alt: "Ceramic travel mug on a sunlit windowsill with a leather notebook and reading glasses.",
  },
  variants: [
    {
      color: "Marina Teal",
      baseVariation: "Glazed in a deep marina teal with subtle vertical streaking from the brush application, the lid in a slightly darker teal.",
      swatchVariation: "Deep marina-teal glaze with subtle vertical brush streaking",
      heroAlt: "Glazed Travel Mug in Marina Teal — deep teal slip-cast stoneware.",
      detailAlt: "Side profile of Marina Teal travel mug.",
      swatchAlt: "Marina Teal glaze swatch.",
    },
    {
      color: "Dune Cream",
      baseVariation: "Glazed in a warm dune-cream beige with a barely-perceptible darker ring at the foot, the lid in a soft matching cream.",
      swatchVariation: "Warm dune-cream beige glaze with a faint darker ring at the foot",
      heroAlt: "Glazed Travel Mug in Dune Cream — warm cream slip-cast stoneware.",
      detailAlt: "Side profile of Dune Cream travel mug.",
      swatchAlt: "Dune Cream glaze swatch.",
    },
    {
      color: "Granite Wash",
      baseVariation: "Glazed in a cool granite-wash grey with fine scattered specks of darker iron through the glaze, the lid in matching granite.",
      swatchVariation: "Cool granite-grey glaze with fine scattered darker iron specks",
      heroAlt: "Glazed Travel Mug in Granite Wash — granite-grey slip-cast stoneware.",
      detailAlt: "Side profile of Granite Wash travel mug.",
      swatchAlt: "Granite Wash glaze swatch.",
    },
  ],
};

const FDC_BUNDLE: ImageBundle = {
  basePrompt:
    "A handmade porcelain drinking cup with a faceted exterior, approximately 11cm tall and 7cm in rim diameter, no handle, " +
    "sitting upright on a warm stucco-white plaster surface. The body is cut into eight long vertical facets, each catching the light differently. " +
    "{{VIEW}} {{GLAZE}} [STYLE]",
  variationKey: "GLAZE",
  views: {
    hero: "Three-quarter front view, slightly above eye level, three or four facets visible across the body, the geometry reading clearly.",
    detail: "Side profile view, the faceted edges catching raking light, the vertical cuts crisp from rim to foot.",
  },
  swatchTemplate:
    "Extreme close-up texture of {{SWATCH_VARIATION}} on a faceted porcelain surface, square crop, filling the entire frame. " +
    "Two faceted planes meet along a sharp vertical edge, the glaze sliding gently down each face. [STYLE]",
  lifestyle: {
    prompt:
      "Three faceted drinking cups arranged on a low travertine ledge, each holding a different cold drink — chilled rosé, sparkling water with a slice of lemon, " +
      "and iced almond milk. Soft afternoon Mediterranean light rakes across the facets. A folded linen napkin in dusty pink rests nearby. [STYLE]",
    alt: "Three faceted drinking cups holding cold drinks on a travertine ledge.",
  },
  variants: [
    {
      color: "Quartz Pink",
      baseVariation: "Glazed in a translucent quartz-pink with subtle gradient from rim to foot, each facet catching the light at a slightly different angle.",
      swatchVariation: "Translucent quartz-pink porcelain glaze with subtle rim-to-foot gradient",
      heroAlt: "Faceted Drinking Cup in Quartz Pink — pink porcelain with vertical facets.",
      detailAlt: "Side profile of Quartz Pink faceted cup.",
      swatchAlt: "Quartz Pink glaze swatch.",
    },
    {
      color: "Amethyst Veil",
      baseVariation: "Glazed in a soft translucent amethyst-violet with deeper purple settling along the lower edges of the facets, the upper half barely tinted.",
      swatchVariation: "Translucent amethyst-violet porcelain glaze with deeper pooling at facet bases",
      heroAlt: "Faceted Drinking Cup in Amethyst Veil — amethyst porcelain with vertical facets.",
      detailAlt: "Side profile of Amethyst Veil faceted cup.",
      swatchAlt: "Amethyst Veil glaze swatch.",
    },
    {
      color: "Citrine Glow",
      baseVariation: "Glazed in a warm translucent citrine yellow with golden honey pooling along the lower edges of each facet, the upper half glowing pale gold.",
      swatchVariation: "Translucent citrine-yellow porcelain glaze with golden honey pooling at facet bases",
      heroAlt: "Faceted Drinking Cup in Citrine Glow — citrine porcelain with vertical facets.",
      detailAlt: "Side profile of Citrine Glow faceted cup.",
      swatchAlt: "Citrine Glow glaze swatch.",
    },
  ],
};

const RCM_BUNDLE: ImageBundle = {
  basePrompt:
    "A handmade stoneware chai mug with deep horizontal ribbing wrapping the body, approximately 10cm tall and 9cm in rim diameter, " +
    "with a curved loop handle, sitting upright on a warm stucco-white plaster surface. The ribs are pronounced enough to read as parallel grooves. " +
    "{{VIEW}} {{GLAZE}} [STYLE]",
  variationKey: "GLAZE",
  views: {
    hero: "Three-quarter front view, slightly above eye level, the curved loop handle on the right and the horizontal ribbing reading clearly.",
    detail: "Close oblique view, raking light across the ribbing, each groove crisp and the glaze pooling subtly within them.",
  },
  swatchTemplate:
    "Extreme close-up texture of {{SWATCH_VARIATION}} on a ribbed stoneware surface, square crop, filling the entire frame. " +
    "Horizontal ribs run across the frame, the glaze sliding into and pooling within each groove. [STYLE]",
  lifestyle: {
    prompt:
      "A ribbed chai mug filled with frothy masala chai sits on a brass tray beside a small pinch-bowl of cardamom pods and a cinnamon stick. " +
      "Steam rises from the cup. Warm afternoon Mediterranean light. A folded saffron-yellow napkin rests beside the tray. [STYLE]",
    alt: "Ribbed chai mug with masala chai on a brass tray beside cardamom and cinnamon.",
  },
  variants: [
    {
      color: "Chai Spice",
      baseVariation: "Glazed in a warm cinnamon-and-cardamom mottled brown with deeper rust pooling within each rib groove, a subtle satin sheen overall.",
      swatchVariation: "Warm cinnamon-cardamom mottled brown glaze with rust pooling in rib grooves",
      heroAlt: "Ribbed Chai Mug in Chai Spice — warm mottled brown stoneware with ribbing.",
      detailAlt: "Close view of Chai Spice mug showing glaze pooled in ribs.",
      swatchAlt: "Chai Spice glaze swatch.",
    },
    {
      color: "Plum Pour",
      baseVariation: "Glazed in a deep wine-plum that pools darker within each rib groove, the high ridges catching a lighter rose-plum sheen.",
      swatchVariation: "Deep wine-plum glaze pooling dark in rib grooves with rose-plum highlights on ridges",
      heroAlt: "Ribbed Chai Mug in Plum Pour — wine-plum stoneware with ribbing.",
      detailAlt: "Close view of Plum Pour mug showing glaze pooled in ribs.",
      swatchAlt: "Plum Pour glaze swatch.",
    },
    {
      color: "Bone Wash",
      baseVariation: "Glazed in a soft bone-white wash that pools faintly grey within each rib groove, the high ridges catching almost pure white highlights.",
      swatchVariation: "Soft bone-white wash glaze with faint grey pooling in ribs and white highlights on ridges",
      heroAlt: "Ribbed Chai Mug in Bone Wash — bone-white stoneware with ribbing.",
      detailAlt: "Close view of Bone Wash mug showing glaze pooled in ribs.",
      swatchAlt: "Bone Wash glaze swatch.",
    },
  ],
};

const SCMM_BUNDLE: ImageBundle = {
  basePrompt:
    "A handmade porcelain mocha mug paired with a matching saucer, sitting together on a warm stucco-white plaster surface. " +
    "The cup is approximately 8cm tall and 8cm in rim diameter with a pulled handle; the saucer is approximately 13cm across with a recessed circle. " +
    "Slip-cast porcelain in warm white with hand-painted decoration. {{VIEW}} {{DECORATION}} [STYLE]",
  variationKey: "DECORATION",
  views: {
    hero: "Three-quarter front view, slightly above eye level, the cup centered on the saucer, the pulled handle on the right visible in profile.",
    detail: "Directly top-down view, the saucer filling about 75% of the frame, painted decoration legible from above.",
  },
  swatchTemplate:
    "Extreme close-up texture of hand-painted porcelain glaze, square crop, filling the entire frame. " +
    "{{SWATCH_VARIATION}} on warm white porcelain. Brushwork is loose and painterly. [STYLE]",
  lifestyle: {
    prompt:
      "A mocha cup with its saucer on a sunlit ceramic-tiled cafe table in Catania, holding a freshly poured mocha with chocolate dust drifting across the foam. " +
      "A square of dark chocolate rests on the saucer. An open Italian newspaper is loosely folded beside it. Warm late-morning Mediterranean light. [STYLE]",
    alt: "Hand-painted mocha cup and saucer with chocolate dust on a sunlit tiled cafe table.",
  },
  variants: [
    {
      color: "Mocha Pour",
      baseVariation: "Hand-painted with concentric coffee-brown stripes flowing down the cup's exterior as if a careful pour had been frozen, with a single matching stripe across the saucer.",
      swatchVariation: "Coffee-brown pour-style stripes painted on warm white porcelain",
      heroAlt: "Slip-Cast Mocha Mug in Mocha Pour — coffee-brown pour stripes on porcelain.",
      detailAlt: "Top view of Mocha Pour cup and saucer showing painted stripes.",
      swatchAlt: "Mocha Pour painted pattern swatch.",
    },
    {
      color: "Caramel Drizzle",
      baseVariation: "Hand-painted with warm caramel drizzle marks that wind asymmetrically around the cup's body, mirrored by a few drizzle strokes on the saucer's rim.",
      swatchVariation: "Caramel-brown drizzle marks painted on warm white porcelain",
      heroAlt: "Slip-Cast Mocha Mug in Caramel Drizzle — caramel drizzle marks on porcelain.",
      detailAlt: "Top view of Caramel Drizzle cup and saucer showing painted drizzle.",
      swatchAlt: "Caramel Drizzle painted pattern swatch.",
    },
    {
      color: "Toasted Cream",
      baseVariation: "Hand-painted with a finely brushed toasted-cream halo around the cup's rim and saucer's edge, the colour just one shade warmer than the underlying white.",
      swatchVariation: "Toasted cream halo painted in a single warm shade on warm white porcelain",
      heroAlt: "Slip-Cast Mocha Mug in Toasted Cream — soft cream halo on porcelain.",
      detailAlt: "Top view of Toasted Cream cup and saucer showing painted halo.",
      swatchAlt: "Toasted Cream painted pattern swatch.",
    },
  ],
};

const MAM_BUNDLE: ImageBundle = {
  basePrompt:
    "A handmade stoneware mug made from marbled agateware — two clays kneaded together so coloured swirls run continuously through body and rim. " +
    "Approximately 10cm tall and 9cm in rim diameter, with a pulled handle, sitting upright on a warm stucco-white plaster surface. " +
    "{{VIEW}} {{GLAZE}} [STYLE]",
  variationKey: "GLAZE",
  views: {
    hero: "Three-quarter front view, slightly above eye level, the marbling pattern reading clearly across the body, the pulled handle visible on the right.",
    detail: "Close oblique view, the marbled swirls filling the central portion of the frame in sharp focus.",
  },
  swatchTemplate:
    "Extreme close-up texture of marbled agateware ceramic surface, square crop, filling the entire frame. " +
    "{{SWATCH_VARIATION}}. The veining of two clays is continuous through the body, not painted on. [STYLE]",
  lifestyle: {
    prompt:
      "A marbled agateware mug filled with strong black tea sits on a worn ash-wood workbench in a potter's studio, beside a small dish of dried orange peel. " +
      "Soft north-facing afternoon light through a studio window. A linen towel streaked with clay is draped nearby. [STYLE]",
    alt: "Marbled agateware mug with black tea on a potter's workbench.",
  },
  variants: [
    {
      color: "Marbled Indigo",
      baseVariation: "Deep indigo clay marbled with bone-white, the veining running diagonally across the body, the rim showing the same continuous pattern in cross-section.",
      swatchVariation: "Deep indigo clay marbled with bone-white in continuous diagonal veining",
      heroAlt: "Marbled Agate Mug in Marbled Indigo — indigo-and-bone marbled stoneware.",
      detailAlt: "Close view of Marbled Indigo mug showing diagonal veining.",
      swatchAlt: "Marbled Indigo agateware swatch.",
    },
    {
      color: "Marbled Sienna",
      baseVariation: "Warm sienna-red clay marbled with pale cream, the veining swirling vertically up the body, the rim revealing the same swirl in cross-section.",
      swatchVariation: "Warm sienna-red clay marbled with pale cream in vertical swirling veins",
      heroAlt: "Marbled Agate Mug in Marbled Sienna — sienna-and-cream marbled stoneware.",
      detailAlt: "Close view of Marbled Sienna mug showing vertical swirls.",
      swatchAlt: "Marbled Sienna agateware swatch.",
    },
    {
      color: "Marbled Ivory",
      baseVariation: "Soft ivory clay marbled with the faintest dove-grey, the veining gentle and almost watercolour-like, more wash than line.",
      swatchVariation: "Soft ivory clay marbled with faint dove-grey in gentle watercolour-like veining",
      heroAlt: "Marbled Agate Mug in Marbled Ivory — ivory-and-grey marbled stoneware.",
      detailAlt: "Close view of Marbled Ivory mug showing gentle veining.",
      swatchAlt: "Marbled Ivory agateware swatch.",
    },
  ],
};

const PPSC_BUNDLE: ImageBundle = {
  basePrompt:
    "A handmade stoneware pinch-pot sake cup, approximately 6cm tall and 6cm in rim diameter, with a slightly irregular profile from being shaped entirely by hand, " +
    "no handle, sitting upright on a warm stucco-white plaster surface. Pinch marks faintly visible across the outer wall. " +
    "{{VIEW}} {{GLAZE}} [STYLE]",
  variationKey: "GLAZE",
  views: {
    hero: "Three-quarter front view, slightly above eye level, the gently irregular profile and pinch marks reading across the body.",
    detail: "Close oblique view, raking light catching the pinch marks across the outer wall in the central portion of the frame.",
  },
  swatchTemplate:
    "Extreme close-up texture of {{SWATCH_VARIATION}} on a pinch-pot ceramic surface, square crop, filling the entire frame. " +
    "Faint pinch marks form gentle ridges and hollows under the glaze. [STYLE]",
  lifestyle: {
    prompt:
      "A pair of pinch-pot sake cups on a slate platter beside a small ceramic carafe of warm sake. " +
      "A sprig of plum blossom rests at the edge of the platter. Soft evening Mediterranean light, the scene almost still-life. [STYLE]",
    alt: "Pair of pinch-pot sake cups with a sake carafe and plum blossom on a slate platter.",
  },
  variants: [
    {
      color: "Sake Green",
      baseVariation: "Glazed in a clear translucent sake-bottle green that pools darker within the pinch hollows, the rim catching a lighter olive tint.",
      swatchVariation: "Translucent sake-bottle green glaze pooling in pinch hollows with olive-tinted rim",
      heroAlt: "Pinch-Pot Sake Cup in Sake Green — translucent green pinch-pot stoneware.",
      detailAlt: "Close view of Sake Green cup showing pinch marks.",
      swatchAlt: "Sake Green glaze swatch.",
    },
    {
      color: "Lacquer Black",
      baseVariation: "Glazed in a deep lacquer-black with a high gloss, the pinch hollows reading slightly darker, the rim catching a fine highlight line.",
      swatchVariation: "Deep glossy lacquer-black glaze with subtle pooling in pinch hollows",
      heroAlt: "Pinch-Pot Sake Cup in Lacquer Black — glossy black pinch-pot stoneware.",
      detailAlt: "Close view of Lacquer Black cup showing pinch marks.",
      swatchAlt: "Lacquer Black glaze swatch.",
    },
    {
      color: "Cherry Blossom",
      baseVariation: "Glazed in a soft translucent cherry-blossom pink with a satin sheen, the pinch hollows catching a slightly deeper rose, the rim almost white.",
      swatchVariation: "Translucent cherry-blossom pink satin glaze with deeper rose in pinch hollows",
      heroAlt: "Pinch-Pot Sake Cup in Cherry Blossom — pink pinch-pot stoneware.",
      detailAlt: "Close view of Cherry Blossom cup showing pinch marks.",
      swatchAlt: "Cherry Blossom glaze swatch.",
    },
  ],
};

const PRODUCTS: ProductDef[] = [
  {
    name: "Hand-Thrown Coffee Mug",
    attributes: {
      material:        text("Stoneware"),
      technique:       text("Wheel-thrown"),
      origin_region:   text("Alentejo, Portugal"),
      handle_style:    text("Pulled"),
      includes_saucer: bool(false),
      dishwasher_safe: bool(true),
      microwave_safe:  bool(true),
      food_safe:       bool(true),
      handmade:        bool(true),
    },
    variants: withFinishes([
      { skuSuffix: "RVS-S", price: 28.00, attributes: { color: text("Riverstone"),  size: text("Standard"), capacity_ml: num(340), height_cm: num(10),   diameter_cm: num(8.5), weight_g: num(360) } },
      { skuSuffix: "RVS-T", price: 36.00, attributes: { color: text("Riverstone"),  size: text("Tall"),     capacity_ml: num(450), height_cm: num(12),   diameter_cm: num(8.5), weight_g: num(440) } },
      { skuSuffix: "WHF-S", price: 28.00, attributes: { color: text("Wheat Field"), size: text("Standard"), capacity_ml: num(340), height_cm: num(10),   diameter_cm: num(8.5), weight_g: num(360) } },
      { skuSuffix: "WHF-T", price: 36.00, attributes: { color: text("Wheat Field"), size: text("Tall"),     capacity_ml: num(450), height_cm: num(12),   diameter_cm: num(8.5), weight_g: num(440) } },
      { skuSuffix: "OLG-S", price: 30.00, attributes: { color: text("Olive Grove"), size: text("Standard"), capacity_ml: num(340), height_cm: num(10),   diameter_cm: num(8.5), weight_g: num(360) } },
      { skuSuffix: "OLG-T", price: 38.00, attributes: { color: text("Olive Grove"), size: text("Tall"),     capacity_ml: num(450), height_cm: num(12),   diameter_cm: num(8.5), weight_g: num(440) } },
    ]),
    imageBundle: HTCM_BUNDLE,
  },
  {
    name: "Espresso Cup with Saucer",
    attributes: {
      material:        text("Porcelain"),
      technique:       text("Slip-cast hand-painted"),
      origin_region:   text("Florence, Italy"),
      handle_style:    text("Looped"),
      includes_saucer: bool(true),
      dishwasher_safe: bool(true),
      microwave_safe:  bool(true),
      food_safe:       bool(true),
      handmade:        bool(true),
    },
    variants: withFinishes([
      { skuSuffix: "EBR-S", price: 32.00, attributes: { color: text("Espresso Brown"), size: text("Single"), capacity_ml: num(60), height_cm: num(5.5), diameter_cm: num(6),   weight_g: num(140) } },
      { skuSuffix: "EBR-D", price: 38.00, attributes: { color: text("Espresso Brown"), size: text("Double"), capacity_ml: num(90), height_cm: num(6.5), diameter_cm: num(6.5), weight_g: num(170) } },
      { skuSuffix: "CRC-S", price: 32.00, attributes: { color: text("Cream Crema"),    size: text("Single"), capacity_ml: num(60), height_cm: num(5.5), diameter_cm: num(6),   weight_g: num(140) } },
      { skuSuffix: "CRC-D", price: 38.00, attributes: { color: text("Cream Crema"),    size: text("Double"), capacity_ml: num(90), height_cm: num(6.5), diameter_cm: num(6.5), weight_g: num(170) } },
      { skuSuffix: "TCB-S", price: 34.00, attributes: { color: text("Tile Cobalt"),    size: text("Single"), capacity_ml: num(60), height_cm: num(5.5), diameter_cm: num(6),   weight_g: num(140) } },
      { skuSuffix: "TCB-D", price: 40.00, attributes: { color: text("Tile Cobalt"),    size: text("Double"), capacity_ml: num(90), height_cm: num(6.5), diameter_cm: num(6.5), weight_g: num(170) } },
    ]),
    imageBundle: ECS_BUNDLE,
  },
  {
    name: "Tea Tumbler",
    attributes: {
      material:        text("Porcelain"),
      technique:       text("Hand-thrown"),
      origin_region:   text("Marrakesh, Morocco"),
      handle_style:    text("None"),
      includes_saucer: bool(false),
      dishwasher_safe: bool(true),
      microwave_safe:  bool(true),
      food_safe:       bool(true),
      handmade:        bool(true),
    },
    variants: withFinishes([
      { skuSuffix: "MTG-P", price: 24.00, attributes: { color: text("Mint Glass"),    size: text("Petite"),   capacity_ml: num(180), height_cm: num(7.5), diameter_cm: num(6),   weight_g: num(180) } },
      { skuSuffix: "MTG-S", price: 32.00, attributes: { color: text("Mint Glass"),    size: text("Standard"), capacity_ml: num(260), height_cm: num(9),   diameter_cm: num(7),   weight_g: num(240) } },
      { skuSuffix: "ATB-P", price: 24.00, attributes: { color: text("Atlas Blue"),    size: text("Petite"),   capacity_ml: num(180), height_cm: num(7.5), diameter_cm: num(6),   weight_g: num(180) } },
      { skuSuffix: "ATB-S", price: 32.00, attributes: { color: text("Atlas Blue"),    size: text("Standard"), capacity_ml: num(260), height_cm: num(9),   diameter_cm: num(7),   weight_g: num(240) } },
      { skuSuffix: "RHB-P", price: 26.00, attributes: { color: text("Rose Hibiscus"), size: text("Petite"),   capacity_ml: num(180), height_cm: num(7.5), diameter_cm: num(6),   weight_g: num(180) } },
      { skuSuffix: "RHB-S", price: 34.00, attributes: { color: text("Rose Hibiscus"), size: text("Standard"), capacity_ml: num(260), height_cm: num(9),   diameter_cm: num(7),   weight_g: num(240) } },
    ]),
    imageBundle: TTU_BUNDLE,
  },
  {
    name: "Speckled Latte Cup",
    attributes: {
      material:        text("Stoneware"),
      technique:       text("Speckle-glazed"),
      origin_region:   text("Andalusia, Spain"),
      handle_style:    text("Pinched"),
      includes_saucer: bool(false),
      dishwasher_safe: bool(true),
      microwave_safe:  bool(true),
      food_safe:       bool(true),
      handmade:        bool(true),
    },
    variants: withFinishes([
      { skuSuffix: "SCM-C", price: 26.00, attributes: { color: text("Salted Caramel"),  size: text("Cortado"), capacity_ml: num(180), height_cm: num(6),   diameter_cm: num(9),  weight_g: num(280) } },
      { skuSuffix: "SCM-L", price: 34.00, attributes: { color: text("Salted Caramel"),  size: text("Latte"),   capacity_ml: num(320), height_cm: num(8),   diameter_cm: num(11), weight_g: num(380) } },
      { skuSuffix: "CSD-C", price: 26.00, attributes: { color: text("Cobalt Stardust"), size: text("Cortado"), capacity_ml: num(180), height_cm: num(6),   diameter_cm: num(9),  weight_g: num(280) } },
      { skuSuffix: "CSD-L", price: 34.00, attributes: { color: text("Cobalt Stardust"), size: text("Latte"),   capacity_ml: num(320), height_cm: num(8),   diameter_cm: num(11), weight_g: num(380) } },
      { skuSuffix: "SGS-C", price: 28.00, attributes: { color: text("Sage Speckle"),    size: text("Cortado"), capacity_ml: num(180), height_cm: num(6),   diameter_cm: num(9),  weight_g: num(280) } },
      { skuSuffix: "SGS-L", price: 36.00, attributes: { color: text("Sage Speckle"),    size: text("Latte"),   capacity_ml: num(320), height_cm: num(8),   diameter_cm: num(11), weight_g: num(380) } },
    ]),
    imageBundle: SLC_BUNDLE,
  },
  {
    name: "Carved Tea Mug",
    attributes: {
      material:        text("Stoneware"),
      technique:       text("Sgraffito carved"),
      origin_region:   text("Crete, Greece"),
      handle_style:    text("Curved Loop"),
      includes_saucer: bool(false),
      dishwasher_safe: bool(true),
      microwave_safe:  bool(true),
      food_safe:       bool(true),
      handmade:        bool(true),
    },
    variants: withFinishes([
      { skuSuffix: "CYC-S", price: 34.00, attributes: { color: text("Cypress Carve"), size: text("Standard"), capacity_ml: num(320), height_cm: num(10),   diameter_cm: num(9),   weight_g: num(360) } },
      { skuSuffix: "CYC-M", price: 42.00, attributes: { color: text("Cypress Carve"), size: text("Mug"),      capacity_ml: num(400), height_cm: num(11),   diameter_cm: num(9.5), weight_g: num(420) } },
      { skuSuffix: "AGW-S", price: 34.00, attributes: { color: text("Aegean Wave"),   size: text("Standard"), capacity_ml: num(320), height_cm: num(10),   diameter_cm: num(9),   weight_g: num(360) } },
      { skuSuffix: "AGW-M", price: 42.00, attributes: { color: text("Aegean Wave"),   size: text("Mug"),      capacity_ml: num(400), height_cm: num(11),   diameter_cm: num(9.5), weight_g: num(420) } },
      { skuSuffix: "SNE-S", price: 36.00, attributes: { color: text("Sunset Etch"),   size: text("Standard"), capacity_ml: num(320), height_cm: num(10),   diameter_cm: num(9),   weight_g: num(360) } },
      { skuSuffix: "SNE-M", price: 44.00, attributes: { color: text("Sunset Etch"),   size: text("Mug"),      capacity_ml: num(400), height_cm: num(11),   diameter_cm: num(9.5), weight_g: num(420) } },
    ]),
    imageBundle: CTM_BUNDLE,
  },
  {
    name: "Hand-Painted Cappuccino Cup",
    attributes: {
      material:        text("Stoneware"),
      technique:       text("Hand-painted folk motif"),
      origin_region:   text("Vietri, Italy"),
      handle_style:    text("Pulled"),
      includes_saucer: bool(true),
      dishwasher_safe: bool(true),
      microwave_safe:  bool(true),
      food_safe:       bool(true),
      handmade:        bool(true),
    },
    variants: withFinishes([
      { skuSuffix: "LMG-C", price: 38.00, attributes: { color: text("Lemon Grove"),       size: text("Cappuccino"), capacity_ml: num(200), height_cm: num(7),   diameter_cm: num(9),   weight_g: num(320) } },
      { skuSuffix: "LMG-M", price: 46.00, attributes: { color: text("Lemon Grove"),       size: text("Mug"),        capacity_ml: num(300), height_cm: num(9),   diameter_cm: num(9.5), weight_g: num(400) } },
      { skuSuffix: "PMF-C", price: 38.00, attributes: { color: text("Pomegranate Folk"),  size: text("Cappuccino"), capacity_ml: num(200), height_cm: num(7),   diameter_cm: num(9),   weight_g: num(320) } },
      { skuSuffix: "PMF-M", price: 46.00, attributes: { color: text("Pomegranate Folk"),  size: text("Mug"),        capacity_ml: num(300), height_cm: num(9),   diameter_cm: num(9.5), weight_g: num(400) } },
      { skuSuffix: "VYB-C", price: 40.00, attributes: { color: text("Vineyard Blue"),     size: text("Cappuccino"), capacity_ml: num(200), height_cm: num(7),   diameter_cm: num(9),   weight_g: num(320) } },
      { skuSuffix: "VYB-M", price: 48.00, attributes: { color: text("Vineyard Blue"),     size: text("Mug"),        capacity_ml: num(300), height_cm: num(9),   diameter_cm: num(9.5), weight_g: num(400) } },
    ]),
    imageBundle: HCC_BUNDLE,
  },
  {
    name: "Stoneware Bistro Mug",
    attributes: {
      material: text("Stoneware"), technique: text("Wheel-thrown banded glaze"), origin_region: text("Lyon, France"),
      handle_style: text("D-handle"), includes_saucer: bool(false), dishwasher_safe: bool(true),
      microwave_safe: bool(true), food_safe: bool(true), handmade: bool(true),
    },
    variants: withFinishes([
      { skuSuffix: "HNA-B", price: 30.00, attributes: { color: text("Honey Amber"), size: text("Bistro"), capacity_ml: num(300), height_cm: num(11), diameter_cm: num(9),   weight_g: num(380) } },
      { skuSuffix: "HNA-G", price: 38.00, attributes: { color: text("Honey Amber"), size: text("Grande"), capacity_ml: num(420), height_cm: num(13), diameter_cm: num(9.5), weight_g: num(460) } },
      { skuSuffix: "SMS-B", price: 30.00, attributes: { color: text("Smoke Slate"), size: text("Bistro"), capacity_ml: num(300), height_cm: num(11), diameter_cm: num(9),   weight_g: num(380) } },
      { skuSuffix: "SMS-G", price: 38.00, attributes: { color: text("Smoke Slate"), size: text("Grande"), capacity_ml: num(420), height_cm: num(13), diameter_cm: num(9.5), weight_g: num(460) } },
      { skuSuffix: "IVL-B", price: 32.00, attributes: { color: text("Ivory Lace"),  size: text("Bistro"), capacity_ml: num(300), height_cm: num(11), diameter_cm: num(9),   weight_g: num(380) } },
      { skuSuffix: "IVL-G", price: 40.00, attributes: { color: text("Ivory Lace"),  size: text("Grande"), capacity_ml: num(420), height_cm: num(13), diameter_cm: num(9.5), weight_g: num(460) } },
    ]),
    imageBundle: SBM_BUNDLE,
  },
  {
    name: "Hammered Cortado Cup",
    attributes: {
      material: text("Stoneware"), technique: text("Hand-hammered texture"), origin_region: text("Lecce, Italy"),
      handle_style: text("Looped"), includes_saucer: bool(false), dishwasher_safe: bool(true),
      microwave_safe: bool(true), food_safe: bool(true), handmade: bool(true),
    },
    variants: withFinishes([
      { skuSuffix: "CPH-C", price: 30.00, attributes: { color: text("Copper Hammer"), size: text("Cortado"),   capacity_ml: num(140), height_cm: num(7),   diameter_cm: num(7),   weight_g: num(190) } },
      { skuSuffix: "CPH-M", price: 26.00, attributes: { color: text("Copper Hammer"), size: text("Macchiato"), capacity_ml: num(100), height_cm: num(6),   diameter_cm: num(6.5), weight_g: num(160) } },
      { skuSuffix: "PWM-C", price: 30.00, attributes: { color: text("Pewter Mist"),   size: text("Cortado"),   capacity_ml: num(140), height_cm: num(7),   diameter_cm: num(7),   weight_g: num(190) } },
      { skuSuffix: "PWM-M", price: 26.00, attributes: { color: text("Pewter Mist"),   size: text("Macchiato"), capacity_ml: num(100), height_cm: num(6),   diameter_cm: num(6.5), weight_g: num(160) } },
      { skuSuffix: "BSD-C", price: 28.00, attributes: { color: text("Brushed Sand"),  size: text("Cortado"),   capacity_ml: num(140), height_cm: num(7),   diameter_cm: num(7),   weight_g: num(190) } },
      { skuSuffix: "BSD-M", price: 24.00, attributes: { color: text("Brushed Sand"),  size: text("Macchiato"), capacity_ml: num(100), height_cm: num(6),   diameter_cm: num(6.5), weight_g: num(160) } },
    ]),
    imageBundle: HMCC_BUNDLE,
  },
  {
    name: "Painted Folk Tea Cup",
    attributes: {
      material: text("Porcelain"), technique: text("Hand-painted folk motif"), origin_region: text("Coimbra, Portugal"),
      handle_style: text("Pulled"), includes_saucer: bool(true), dishwasher_safe: bool(true),
      microwave_safe: bool(true), food_safe: bool(true), handmade: bool(true),
    },
    variants: withFinishes([
      { skuSuffix: "FDP-T", price: 36.00, attributes: { color: text("Field Poppy"),     size: text("Tea"), capacity_ml: num(200), height_cm: num(7),   diameter_cm: num(8),   weight_g: num(280) } },
      { skuSuffix: "FDP-U", price: 44.00, attributes: { color: text("Field Poppy"),     size: text("Mug"), capacity_ml: num(320), height_cm: num(9),   diameter_cm: num(9),   weight_g: num(360) } },
      { skuSuffix: "GDF-T", price: 36.00, attributes: { color: text("Goldenrod Folk"),  size: text("Tea"), capacity_ml: num(200), height_cm: num(7),   diameter_cm: num(8),   weight_g: num(280) } },
      { skuSuffix: "GDF-U", price: 44.00, attributes: { color: text("Goldenrod Folk"),  size: text("Mug"), capacity_ml: num(320), height_cm: num(9),   diameter_cm: num(9),   weight_g: num(360) } },
      { skuSuffix: "IRP-T", price: 38.00, attributes: { color: text("Iris Sprig"),      size: text("Tea"), capacity_ml: num(200), height_cm: num(7),   diameter_cm: num(8),   weight_g: num(280) } },
      { skuSuffix: "IRP-U", price: 46.00, attributes: { color: text("Iris Sprig"),      size: text("Mug"), capacity_ml: num(320), height_cm: num(9),   diameter_cm: num(9),   weight_g: num(360) } },
    ]),
    imageBundle: PFTC_BUNDLE,
  },
  {
    name: "Rustic Soup Mug",
    attributes: {
      material: text("Earthenware"), technique: text("Wheel-thrown unglazed exterior"), origin_region: text("Provence, France"),
      handle_style: text("Pulled"), includes_saucer: bool(false), dishwasher_safe: bool(false),
      microwave_safe: bool(true), food_safe: bool(true), handmade: bool(true),
    },
    variants: withFinishes([
      { skuSuffix: "HRR-B", price: 28.00, attributes: { color: text("Hearth Red"),  size: text("Bowl Mug"), capacity_ml: num(450), height_cm: num(9),   diameter_cm: num(11),  weight_g: num(520) } },
      { skuSuffix: "HRR-L", price: 36.00, attributes: { color: text("Hearth Red"),  size: text("Large"),    capacity_ml: num(600), height_cm: num(11),  diameter_cm: num(12),  weight_g: num(640) } },
      { skuSuffix: "BLT-B", price: 28.00, attributes: { color: text("Burlap Tan"),  size: text("Bowl Mug"), capacity_ml: num(450), height_cm: num(9),   diameter_cm: num(11),  weight_g: num(520) } },
      { skuSuffix: "BLT-L", price: 36.00, attributes: { color: text("Burlap Tan"),  size: text("Large"),    capacity_ml: num(600), height_cm: num(11),  diameter_cm: num(12),  weight_g: num(640) } },
      { skuSuffix: "SPG-B", price: 30.00, attributes: { color: text("Soup Sage"),   size: text("Bowl Mug"), capacity_ml: num(450), height_cm: num(9),   diameter_cm: num(11),  weight_g: num(520) } },
      { skuSuffix: "SPG-L", price: 38.00, attributes: { color: text("Soup Sage"),   size: text("Large"),    capacity_ml: num(600), height_cm: num(11),  diameter_cm: num(12),  weight_g: num(640) } },
    ]),
    imageBundle: RSM_BUNDLE,
  },
  {
    name: "Glazed Travel Mug",
    attributes: {
      material: text("Stoneware"), technique: text("Slip-cast hand-glazed"), origin_region: text("Barcelona, Spain"),
      handle_style: text("None"), includes_saucer: bool(false), dishwasher_safe: bool(true),
      microwave_safe: bool(true), food_safe: bool(true), handmade: bool(false),
    },
    variants: withFinishes([
      { skuSuffix: "MAT-C", price: 42.00, attributes: { color: text("Marina Teal"),  size: text("Commuter"),   capacity_ml: num(340), height_cm: num(14), diameter_cm: num(8),   weight_g: num(460) } },
      { skuSuffix: "MAT-L", price: 52.00, attributes: { color: text("Marina Teal"),  size: text("Long-haul"),  capacity_ml: num(480), height_cm: num(17), diameter_cm: num(8.5), weight_g: num(560) } },
      { skuSuffix: "DNC-C", price: 42.00, attributes: { color: text("Dune Cream"),   size: text("Commuter"),   capacity_ml: num(340), height_cm: num(14), diameter_cm: num(8),   weight_g: num(460) } },
      { skuSuffix: "DNC-L", price: 52.00, attributes: { color: text("Dune Cream"),   size: text("Long-haul"),  capacity_ml: num(480), height_cm: num(17), diameter_cm: num(8.5), weight_g: num(560) } },
      { skuSuffix: "GRW-C", price: 42.00, attributes: { color: text("Granite Wash"), size: text("Commuter"),   capacity_ml: num(340), height_cm: num(14), diameter_cm: num(8),   weight_g: num(460) } },
      { skuSuffix: "GRW-L", price: 52.00, attributes: { color: text("Granite Wash"), size: text("Long-haul"),  capacity_ml: num(480), height_cm: num(17), diameter_cm: num(8.5), weight_g: num(560) } },
    ]),
    imageBundle: GTM_BUNDLE,
  },
  {
    name: "Faceted Drinking Cup",
    attributes: {
      material: text("Porcelain"), technique: text("Hand-faceted"), origin_region: text("Athens, Greece"),
      handle_style: text("None"), includes_saucer: bool(false), dishwasher_safe: bool(true),
      microwave_safe: bool(true), food_safe: bool(true), handmade: bool(true),
    },
    variants: withFinishes([
      { skuSuffix: "QZP-T", price: 30.00, attributes: { color: text("Quartz Pink"),    size: text("Tumbler"),  capacity_ml: num(220), height_cm: num(11), diameter_cm: num(7),   weight_g: num(260) } },
      { skuSuffix: "QZP-H", price: 38.00, attributes: { color: text("Quartz Pink"),    size: text("Highball"), capacity_ml: num(320), height_cm: num(14), diameter_cm: num(7.5), weight_g: num(320) } },
      { skuSuffix: "AMV-T", price: 30.00, attributes: { color: text("Amethyst Veil"),  size: text("Tumbler"),  capacity_ml: num(220), height_cm: num(11), diameter_cm: num(7),   weight_g: num(260) } },
      { skuSuffix: "AMV-H", price: 38.00, attributes: { color: text("Amethyst Veil"),  size: text("Highball"), capacity_ml: num(320), height_cm: num(14), diameter_cm: num(7.5), weight_g: num(320) } },
      { skuSuffix: "CTG-T", price: 30.00, attributes: { color: text("Citrine Glow"),   size: text("Tumbler"),  capacity_ml: num(220), height_cm: num(11), diameter_cm: num(7),   weight_g: num(260) } },
      { skuSuffix: "CTG-H", price: 38.00, attributes: { color: text("Citrine Glow"),   size: text("Highball"), capacity_ml: num(320), height_cm: num(14), diameter_cm: num(7.5), weight_g: num(320) } },
    ]),
    imageBundle: FDC_BUNDLE,
  },
  {
    name: "Ribbed Chai Mug",
    attributes: {
      material: text("Stoneware"), technique: text("Hand-ribbed"), origin_region: text("Jaipur, India"),
      handle_style: text("Curved Loop"), includes_saucer: bool(false), dishwasher_safe: bool(true),
      microwave_safe: bool(true), food_safe: bool(true), handmade: bool(true),
    },
    variants: withFinishes([
      { skuSuffix: "CHS-S", price: 30.00, attributes: { color: text("Chai Spice"), size: text("Standard"), capacity_ml: num(280), height_cm: num(10), diameter_cm: num(9),   weight_g: num(340) } },
      { skuSuffix: "CHS-T", price: 38.00, attributes: { color: text("Chai Spice"), size: text("Tall"),     capacity_ml: num(380), height_cm: num(12), diameter_cm: num(9),   weight_g: num(420) } },
      { skuSuffix: "PLP-S", price: 30.00, attributes: { color: text("Plum Pour"),  size: text("Standard"), capacity_ml: num(280), height_cm: num(10), diameter_cm: num(9),   weight_g: num(340) } },
      { skuSuffix: "PLP-T", price: 38.00, attributes: { color: text("Plum Pour"),  size: text("Tall"),     capacity_ml: num(380), height_cm: num(12), diameter_cm: num(9),   weight_g: num(420) } },
      { skuSuffix: "BNW-S", price: 30.00, attributes: { color: text("Bone Wash"),  size: text("Standard"), capacity_ml: num(280), height_cm: num(10), diameter_cm: num(9),   weight_g: num(340) } },
      { skuSuffix: "BNW-T", price: 38.00, attributes: { color: text("Bone Wash"),  size: text("Tall"),     capacity_ml: num(380), height_cm: num(12), diameter_cm: num(9),   weight_g: num(420) } },
    ]),
    imageBundle: RCM_BUNDLE,
  },
  {
    name: "Slip-Cast Mocha Mug",
    attributes: {
      material: text("Porcelain"), technique: text("Slip-cast hand-painted"), origin_region: text("Catania, Italy"),
      handle_style: text("Pulled"), includes_saucer: bool(true), dishwasher_safe: bool(true),
      microwave_safe: bool(true), food_safe: bool(true), handmade: bool(true),
    },
    variants: withFinishes([
      { skuSuffix: "MCP-M", price: 38.00, attributes: { color: text("Mocha Pour"),       size: text("Mocha"),  capacity_ml: num(260), height_cm: num(8),  diameter_cm: num(8),   weight_g: num(310) } },
      { skuSuffix: "MCP-G", price: 46.00, attributes: { color: text("Mocha Pour"),       size: text("Grande"), capacity_ml: num(360), height_cm: num(10), diameter_cm: num(8.5), weight_g: num(390) } },
      { skuSuffix: "CMD-M", price: 38.00, attributes: { color: text("Caramel Drizzle"),  size: text("Mocha"),  capacity_ml: num(260), height_cm: num(8),  diameter_cm: num(8),   weight_g: num(310) } },
      { skuSuffix: "CMD-G", price: 46.00, attributes: { color: text("Caramel Drizzle"),  size: text("Grande"), capacity_ml: num(360), height_cm: num(10), diameter_cm: num(8.5), weight_g: num(390) } },
      { skuSuffix: "TSC-M", price: 38.00, attributes: { color: text("Toasted Cream"),    size: text("Mocha"),  capacity_ml: num(260), height_cm: num(8),  diameter_cm: num(8),   weight_g: num(310) } },
      { skuSuffix: "TSC-G", price: 46.00, attributes: { color: text("Toasted Cream"),    size: text("Grande"), capacity_ml: num(360), height_cm: num(10), diameter_cm: num(8.5), weight_g: num(390) } },
    ]),
    imageBundle: SCMM_BUNDLE,
  },
  {
    name: "Marbled Agate Mug",
    attributes: {
      material: text("Stoneware"), technique: text("Marbled agateware"), origin_region: text("Northern Portugal"),
      handle_style: text("Pulled"), includes_saucer: bool(false), dishwasher_safe: bool(true),
      microwave_safe: bool(true), food_safe: bool(true), handmade: bool(true),
    },
    variants: withFinishes([
      { skuSuffix: "MBI-S", price: 36.00, attributes: { color: text("Marbled Indigo"), size: text("Standard"), capacity_ml: num(320), height_cm: num(10), diameter_cm: num(9),   weight_g: num(380) } },
      { skuSuffix: "MBI-T", price: 44.00, attributes: { color: text("Marbled Indigo"), size: text("Tall"),     capacity_ml: num(420), height_cm: num(12), diameter_cm: num(9),   weight_g: num(460) } },
      { skuSuffix: "MBS-S", price: 36.00, attributes: { color: text("Marbled Sienna"), size: text("Standard"), capacity_ml: num(320), height_cm: num(10), diameter_cm: num(9),   weight_g: num(380) } },
      { skuSuffix: "MBS-T", price: 44.00, attributes: { color: text("Marbled Sienna"), size: text("Tall"),     capacity_ml: num(420), height_cm: num(12), diameter_cm: num(9),   weight_g: num(460) } },
      { skuSuffix: "MBV-S", price: 36.00, attributes: { color: text("Marbled Ivory"),  size: text("Standard"), capacity_ml: num(320), height_cm: num(10), diameter_cm: num(9),   weight_g: num(380) } },
      { skuSuffix: "MBV-T", price: 44.00, attributes: { color: text("Marbled Ivory"),  size: text("Tall"),     capacity_ml: num(420), height_cm: num(12), diameter_cm: num(9),   weight_g: num(460) } },
    ]),
    imageBundle: MAM_BUNDLE,
  },
  {
    name: "Pinch-Pot Sake Cup",
    attributes: {
      material: text("Stoneware"), technique: text("Hand-pinched"), origin_region: text("Lisbon, Portugal"),
      handle_style: text("None"), includes_saucer: bool(false), dishwasher_safe: bool(true),
      microwave_safe: bool(true), food_safe: bool(true), handmade: bool(true),
    },
    variants: withFinishes([
      { skuSuffix: "SKG-S", price: 22.00, attributes: { color: text("Sake Green"),     size: text("Sake"),     capacity_ml: num(80),  height_cm: num(6),   diameter_cm: num(6),   weight_g: num(120) } },
      { skuSuffix: "SKG-A", price: 26.00, attributes: { color: text("Sake Green"),     size: text("Aperitif"), capacity_ml: num(120), height_cm: num(7),   diameter_cm: num(6.5), weight_g: num(150) } },
      { skuSuffix: "LCB-S", price: 22.00, attributes: { color: text("Lacquer Black"),  size: text("Sake"),     capacity_ml: num(80),  height_cm: num(6),   diameter_cm: num(6),   weight_g: num(120) } },
      { skuSuffix: "LCB-A", price: 26.00, attributes: { color: text("Lacquer Black"),  size: text("Aperitif"), capacity_ml: num(120), height_cm: num(7),   diameter_cm: num(6.5), weight_g: num(150) } },
      { skuSuffix: "CHB-S", price: 24.00, attributes: { color: text("Cherry Blossom"), size: text("Sake"),     capacity_ml: num(80),  height_cm: num(6),   diameter_cm: num(6),   weight_g: num(120) } },
      { skuSuffix: "CHB-A", price: 28.00, attributes: { color: text("Cherry Blossom"), size: text("Aperitif"), capacity_ml: num(120), height_cm: num(7),   diameter_cm: num(6.5), weight_g: num(150) } },
    ]),
    imageBundle: PPSC_BUNDLE,
  },
];

// Specific color → family slug. Families are defined globally in
// scripts/lib/attribute-families.ts.
const COLOR_FAMILIES: Record<string, string> = {
  "Riverstone":        "grey",
  "Wheat Field":       "ochre",
  "Olive Grove":       "green",
  "Espresso Brown":    "brown",
  "Cream Crema":       "cream",
  "Tile Cobalt":       "blue",
  "Mint Glass":        "green",
  "Atlas Blue":        "blue",
  "Rose Hibiscus":     "pink",
  "Salted Caramel":    "brown",
  "Cobalt Stardust":   "blue",
  "Sage Speckle":      "green",
  "Cypress Carve":     "green",
  "Aegean Wave":       "blue",
  "Sunset Etch":       "ochre",
  "Lemon Grove":       "ochre",
  "Pomegranate Folk":  "red",
  "Vineyard Blue":     "blue",
  "Honey Amber":       "ochre",
  "Smoke Slate":       "grey",
  "Ivory Lace":        "cream",
  "Copper Hammer":     "brown",
  "Pewter Mist":       "grey",
  "Brushed Sand":      "cream",
  "Field Poppy":       "red",
  "Goldenrod Folk":    "ochre",
  "Iris Sprig":        "pink",
  "Hearth Red":        "red",
  "Burlap Tan":        "brown",
  "Soup Sage":         "green",
  "Marina Teal":       "blue",
  "Dune Cream":        "cream",
  "Granite Wash":      "grey",
  "Quartz Pink":       "pink",
  "Amethyst Veil":     "pink",
  "Citrine Glow":      "ochre",
  "Chai Spice":        "brown",
  "Plum Pour":         "red",
  "Bone Wash":         "cream",
  "Mocha Pour":        "brown",
  "Caramel Drizzle":   "brown",
  "Toasted Cream":     "cream",
  "Marbled Indigo":    "blue",
  "Marbled Sienna":    "terracotta",
  "Marbled Ivory":     "cream",
  "Sake Green":        "green",
  "Lacquer Black":     "black",
  "Cherry Blossom":    "pink",
};

const SIZE_FAMILIES: Record<string, string> = {
  "Aperitif":   "small",
  "Cortado":    "small",
  "Macchiato":  "small",
  "Sake":       "small",
  "Single":     "small",
  "Petite":     "small",
  "Bistro":     "medium",
  "Cappuccino": "medium",
  "Latte":      "medium",
  "Mocha":      "medium",
  "Mug":        "medium",
  "Standard":   "medium",
  "Tea":        "medium",
  "Tumbler":    "medium",
  "Bowl Mug":   "large",
  "Commuter":   "large",
  "Double":     "large",
  "Grande":     "large",
  "Highball":   "large",
  "Large":      "large",
  "Long-haul":  "large",
  "Tall":       "large",
};

const TECHNIQUE_FAMILIES: Record<string, string> = {
  "Hand-thrown":                    "thrown",
  "Wheel-thrown":                   "thrown",
  "Wheel-thrown banded glaze":      "thrown",
  "Wheel-thrown unglazed exterior": "thrown",
  "Hand-pinched":                   "hand-built",
  "Hand-faceted":                   "hand-built",
  "Hand-ribbed":                    "hand-built",
  "Hand-hammered texture":          "hand-built",
  "Slip-cast hand-glazed":          "cast",
  "Slip-cast hand-painted":         "cast",
  "Hand-painted folk motif":        "decorated",
  "Marbled agateware":              "decorated",
  "Sgraffito carved":               "decorated",
  "Speckle-glazed":                 "decorated",
};

const ORIGINS_BY_COUNTRY: Record<string, string> = {
  "Alentejo, Portugal":  "portugal",
  "Andalusia, Spain":    "spain",
  "Athens, Greece":      "greece",
  "Barcelona, Spain":    "spain",
  "Catania, Italy":      "italy",
  "Coimbra, Portugal":   "portugal",
  "Crete, Greece":       "greece",
  "Florence, Italy":     "italy",
  "Jaipur, India":       "india",
  "Lecce, Italy":        "italy",
  "Lisbon, Portugal":    "portugal",
  "Lyon, France":        "france",
  "Marrakesh, Morocco":  "morocco",
  "Northern Portugal":   "portugal",
  "Provence, France":    "france",
  "Vietri, Italy":       "italy",
};

const skuPrefixFor = (productName: string): string => {
  const overrides: Record<string, string> = {
    "Hand-Thrown Coffee Mug": "HTCM",
    "Espresso Cup with Saucer": "ECS",
    "Tea Tumbler": "TTU",
    "Speckled Latte Cup": "SLC",
    "Carved Tea Mug": "CTM",
    "Hand-Painted Cappuccino Cup": "HCC",
    "Stoneware Bistro Mug": "SBM",
    "Hammered Cortado Cup": "HMCC",
    "Painted Folk Tea Cup": "PFTC",
    "Rustic Soup Mug": "RSM",
    "Glazed Travel Mug": "GTM",
    "Faceted Drinking Cup": "FDC",
    "Ribbed Chai Mug": "RCM",
    "Slip-Cast Mocha Mug": "SCMM",
    "Marbled Agate Mug": "MAM",
    "Pinch-Pot Sake Cup": "PPSC",
  };
  return overrides[productName] ?? productName.split(/\s+/).map((w) => w[0]).join("").toUpperCase();
};

// ---------------------------------------------------------------------------
// Seed routine
// ---------------------------------------------------------------------------

config({ path: [".env.local", ".env"] });

const { db, client } = createDb(process.env.DATABASE_URL!);

const attrDefByName = new Map(MUGS_ATTRIBUTES.map((a) => [a.attributeName, a]));

function validateAttrs(attrs: Record<string, AttrValue>, expectedScope: "product" | "variant", label: string) {
  for (const [name, value] of Object.entries(attrs)) {
    const def = attrDefByName.get(name);
    if (!def) throw new Error(`Unknown attribute "${name}" on ${label}`);
    if (def.scope !== expectedScope) throw new Error(`"${name}" is ${def.scope}-scoped, not ${expectedScope}-scoped (on ${label})`);
    if (def.dataType !== value.kind) throw new Error(`"${name}" expects ${def.dataType}, got ${value.kind} (on ${label})`);
  }
}

async function seed() {
  await client.connect();
  console.log("Seeding Mugs (upsert — existing rows preserved)...");

  let seededCategoryId: string | null = null;
  await db.transaction(async (tx) => {
    const { id: categoryId } = await upsertCategoryBySlug(tx, {
      name: "Mugs",
      slug: "mugs",
      description: "Coffee, tea & between",
      parentId: null,
    });
    seededCategoryId = categoryId;
    console.log(`  category: Mugs (${categoryId})`);

    await upsertCategoryAttributes(tx, categoryId, MUGS_ATTRIBUTES);
    console.log(`  category_attributes: ${MUGS_ATTRIBUTES.length} rows upserted`);

    await seedColorFamilies(tx, {
      colorFamilies: COLOR_FAMILIES,
      usedColors: PRODUCTS.flatMap((p) =>
        p.variants
          .map((v) => v.attributes.color)
          .filter((c): c is AttrValue & { kind: "text" } => c?.kind === "text")
          .map((c) => c.value),
      ),
    });

    await seedSizeFamilies(tx, {
      sizeFamilies: SIZE_FAMILIES,
      usedSizes: PRODUCTS.flatMap((p) =>
        p.variants
          .map((v) => v.attributes.size)
          .filter((s): s is AttrValue & { kind: "text" } => s?.kind === "text")
          .map((s) => s.value),
      ),
    });

    await seedTechniqueFamilies(tx, {
      techniqueFamilies: TECHNIQUE_FAMILIES,
      usedTechniques: PRODUCTS.map((p) => p.attributes.technique)
        .filter((t): t is AttrValue & { kind: "text" } => t?.kind === "text")
        .map((t) => t.value),
    });

    await seedOriginCountries(tx, {
      originsByCountry: ORIGINS_BY_COUNTRY,
      usedOrigins: PRODUCTS.map((p) => p.attributes.origin_region)
        .filter((o): o is AttrValue & { kind: "text" } => o?.kind === "text")
        .map((o) => o.value),
    });

    for (const p of PRODUCTS) {
      validateAttrs(p.attributes, "product", p.name);

      const { id: productId } = await upsertProductBySlug(tx, {
        name: p.name,
        slug: slugify(p.name),
        categoryId,
      });

      await upsertProductAttributes(tx, productId, p.attributes);
      console.log(`    product: ${p.name} (${productId})`);

      const skuPrefix = skuPrefixFor(p.name);
      for (const v of p.variants) {
        validateAttrs(v.attributes, "variant", `${skuPrefix}-${v.skuSuffix}`);

        const sku = `${skuPrefix}-${v.skuSuffix}`;
        const { id: variantId } = await upsertVariantBySku(tx, {
          sku,
          productId,
          price: v.price,
        });

        await upsertVariantAttributes(tx, variantId, v.attributes);
        console.log(`      variant: ${sku} ($${v.price.toFixed(2)})`);
      }
    }
  });

  const manifest: Manifest = {
    category_slug: "mugs",
    ai_model_default: "chatgpt-image",
    ai_seed_default: null,
    products: PRODUCTS.map((p) => ({
      slug: slugify(p.name),
      name: p.name,
      images: buildSlots(p.imageBundle, hasFinishAxis(p) ? FINISHES : undefined),
    })),
  };

  const path = writeManifest(manifest);
  const totalSlots = manifest.products.reduce((n, p) => n + p.images.length, 0);
  console.log(`\nManifest: ${path} (${manifest.products.length} products, ${totalSlots} image slots)`);

  if (seededCategoryId) {
    await refreshFacetIndex(db, seededCategoryId);
    console.log(`  facet index refreshed for category ${seededCategoryId}`);
  }
}

seed()
  .then(() => {
    console.log("\nSeed complete.");
  })
  .catch((err) => {
    console.error("Seed failed:", err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await client.end();
    process.exit(process.exitCode ?? 0);
  });
