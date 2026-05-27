/**
 * Seed: Plates category
 *
 * Pure upsert: re-running adds new products without duplicating existing
 * ones. Slugs match → row updated in place; new slugs → new rows inserted.
 * No deletes.
 *
 * Side effect: writes products/plates/manifest.json with one image slot per
 * image we plan to generate (per-color hero/detail/swatch + one shared
 * lifestyle per product). Per-product subdirs are created empty so the
 * generated images have somewhere to land.
 *
 * Run: npm run db:seed:plates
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

const PLATES_ATTRIBUTES: CategoryAttrDef[] = [
  // Product-scoped — intrinsic to the design, same across all SKUs
  { attributeName: "material",         displayLabel: "Material",         dataType: "text",    unit: null, isFilterable: true,  displayOrder: 40, scope: "product" },
  { attributeName: "techniqueFamily",  displayLabel: "Technique",        dataType: "text",    unit: null, isFilterable: true,  displayOrder: 50, scope: "product", rendererKey: "pill" },
  { attributeName: "technique",        displayLabel: "Technique",        dataType: "text",    unit: null, isFilterable: false, displayOrder: 210, scope: "product" },
  { attributeName: "originCountry",    displayLabel: "Origin",           dataType: "text",    unit: null, isFilterable: true,  displayOrder: 60, scope: "product", rendererKey: "pill" },
  { attributeName: "origin_region",    displayLabel: "Origin",           dataType: "text",    unit: null, isFilterable: false, displayOrder: 220, scope: "product" },
  { attributeName: "shape",            displayLabel: "Shape",            dataType: "text",    unit: null, isFilterable: true,  displayOrder: 70, scope: "product" },
  { attributeName: "dishwasher_safe",  displayLabel: "Dishwasher Safe",  dataType: "boolean", unit: null, isFilterable: true,  displayOrder: 100, scope: "product", groupKey: "care" },
  { attributeName: "microwave_safe",   displayLabel: "Microwave Safe",   dataType: "boolean", unit: null, isFilterable: true,  displayOrder: 110, scope: "product", groupKey: "care" },
  { attributeName: "oven_safe",        displayLabel: "Oven Safe",        dataType: "boolean", unit: null, isFilterable: true,  displayOrder: 115, scope: "product", groupKey: "care" },
  { attributeName: "food_safe",        displayLabel: "Food Safe",        dataType: "boolean", unit: null, isFilterable: false, displayOrder: 230, scope: "product", groupKey: "care" },
  { attributeName: "handmade",         displayLabel: "Handmade",         dataType: "boolean", unit: null, isFilterable: true,  displayOrder: 120, scope: "product", groupKey: "features" },

  // Variant-scoped
  { attributeName: "color",         displayLabel: "Color",      dataType: "text",    unit: null, isFilterable: false, displayOrder: 240, scope: "variant", rendererKey: "swatch" },
  { attributeName: "colorFamily",   displayLabel: "Color",      dataType: "text",    unit: null, isFilterable: true,  displayOrder: 10,  scope: "variant", rendererKey: "swatch-family" },
  { attributeName: "sizeFamily",    displayLabel: "Size",       dataType: "text",    unit: null, isFilterable: true,  displayOrder: 20, scope: "variant", rendererKey: "pill" },
  { attributeName: "size",          displayLabel: "Size",       dataType: "text",    unit: null, isFilterable: false, displayOrder: 250, scope: "variant" },
  { attributeName: "diameter_cm",   displayLabel: "Diameter",   dataType: "numeric", unit: "cm", isFilterable: true,  displayOrder: 80, scope: "variant" },
  { attributeName: "rim_height_cm", displayLabel: "Rim Height", dataType: "numeric", unit: "cm", isFilterable: false, displayOrder: 270, scope: "variant" },
  { attributeName: "weight_g",      displayLabel: "Weight",     dataType: "numeric", unit: "g",  isFilterable: false, displayOrder: 260, scope: "variant" },
];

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
  /** Text substituted for the per-product placeholder ({{DECORATION}}/{{FINISH}}/{{GLAZE}}). */
  baseVariation: string;
  /** Text substituted for {{SWATCH_VARIATION}} in the swatch template. */
  swatchVariation: string;
  heroAlt: string;
  detailAlt: string;
  swatchAlt: string;
};

type ImageBundle = {
  basePrompt: string;
  /** Placeholder name in basePrompt that gets replaced per color. */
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

function buildSlots(bundle: ImageBundle): ImageSlot[] {
  const slots: ImageSlot[] = [];
  for (const v of bundle.variants) {
    slots.push({
      slot_id: `hero-${slugify(v.color)}`,
      role: "hero",
      position: 0,
      filters: { color: v.color },
      alt_text: v.heroAlt,
      prompt: assemble(bundle.basePrompt, { VIEW: bundle.views.hero, [bundle.variationKey]: v.baseVariation }),
    });
  }
  for (const v of bundle.variants) {
    slots.push({
      slot_id: `detail-${slugify(v.color)}`,
      role: "detail",
      position: 0,
      filters: { color: v.color },
      alt_text: v.detailAlt,
      prompt: assemble(bundle.basePrompt, { VIEW: bundle.views.detail, [bundle.variationKey]: v.baseVariation }),
    });
  }
  slots.push({
    slot_id: "lifestyle",
    role: "lifestyle",
    position: 0,
    filters: {},
    alt_text: bundle.lifestyle.alt,
    prompt: assemble(bundle.lifestyle.prompt, {}),
  });
  for (const v of bundle.variants) {
    slots.push({
      slot_id: `swatch-${slugify(v.color)}`,
      role: "swatch",
      position: 0,
      filters: { color: v.color },
      alt_text: v.swatchAlt,
      prompt: assemble(bundle.swatchTemplate, { SWATCH_VARIATION: v.swatchVariation }),
    });
  }
  return slots;
}

// ---------------------------------------------------------------------------
// Product definitions (DB + image bundle)
// ---------------------------------------------------------------------------

type ProductDef = {
  name: string;
  attributes: Record<string, AttrValue>;
  variants: { skuSuffix: string; price: number; attributes: Record<string, AttrValue> }[];
  imageBundle: ImageBundle;
};

const ADP_BUNDLE: ImageBundle = {
  basePrompt:
    "A handmade ceramic dinner plate, approximately 26cm in diameter with a gently sloped wide rim, " +
    "lying flat on a warm stucco-white plaster surface. The plate is white stoneware with hand-painted " +
    "azulejo-style tile decoration. {{VIEW}} {{DECORATION}} [STYLE]",
  variationKey: "DECORATION",
  views: {
    hero: "Three-quarter angle view from above, the plate slightly tilted toward the viewer so the pattern reads fully.",
    detail: "Directly top-down view, the plate filling about 75% of the frame so the pattern dominates.",
  },
  swatchTemplate:
    "Extreme close-up texture of hand-painted azulejo ceramic glaze, square crop, filling the entire frame. " +
    "{{SWATCH_VARIATION}} on white stoneware. Brushwork is visible, with the soft sheen of fired tin glaze. [STYLE]",
  lifestyle: {
    prompt:
      "A stack of two azulejo dinner plates on a sunlit wooden table, the top plate holding a halved fig " +
      "and a sprig of rosemary, a folded linen napkin in deep cobalt beside them. Background softly out of focus, " +
      "a wedge of terracotta wall just visible. [STYLE]",
    alt: "Stack of hand-painted azulejo dinner plates on a sunlit wooden table.",
  },
  variants: [
    {
      color: "Cobalt Tile",
      baseVariation:
        "Painted in classic Portuguese azulejo motifs in deep cobalt blue on the white ground — " +
        "a central radial star with intertwined vines, framed by a continuous geometric border around the rim.",
      swatchVariation: "Deep cobalt blue azulejo motifs — radial star and vine border on white",
      heroAlt: "Azulejo Dinner Plate in Cobalt Tile — cobalt star and vine pattern.",
      detailAlt: "Top view of Cobalt Tile plate showing radial pattern.",
      swatchAlt: "Cobalt Tile azulejo pattern swatch.",
    },
    {
      color: "Verdigris Tile",
      baseVariation:
        "Painted in muted verdigris-green on a white ground — a central botanical medallion of curling leaves, " +
        "framed by an angular Moorish-style border with small dot accents along the rim.",
      swatchVariation: "Muted verdigris-green botanical medallion and Moorish border on white",
      heroAlt: "Azulejo Dinner Plate in Verdigris Tile — green botanical medallion.",
      detailAlt: "Top view of Verdigris Tile plate showing leaf medallion.",
      swatchAlt: "Verdigris Tile azulejo pattern swatch.",
    },
    {
      color: "Mustard Tile",
      baseVariation:
        "Painted in mustard-yellow with deep cobalt accents on a white ground — a sun-burst central motif " +
        "of radiating rays and a checkerboard rim border in alternating mustard and white squares.",
      swatchVariation: "Mustard-yellow sunburst with cobalt accents and checkerboard rim on white",
      heroAlt: "Azulejo Dinner Plate in Mustard Tile — yellow sunburst pattern.",
      detailAlt: "Top view of Mustard Tile plate showing sunburst rays.",
      swatchAlt: "Mustard Tile azulejo pattern swatch.",
    },
  ],
};

const RCP_BUNDLE: ImageBundle = {
  basePrompt:
    "A handmade ceramic charger plate, approximately 32cm in diameter, wheel-thrown with a wide flat rim " +
    "and faint throwing rings visible across the surface, lying flat on a warm stucco-white plaster surface. " +
    "{{VIEW}} {{FINISH}} [STYLE]",
  variationKey: "FINISH",
  views: {
    hero: "Three-quarter angle view from above, the plate slightly tilted toward the viewer, the broad rim catching the light.",
    detail: "Directly top-down view, the plate filling about 80% of the frame, the rim and any subtle glaze variation clearly visible.",
  },
  swatchTemplate:
    "Extreme close-up texture of {{SWATCH_VARIATION}} on a wheel-thrown ceramic surface, square crop, filling the entire frame. " +
    "The glaze pooling and the faint horizontal lines of the wheel are visible. [STYLE]",
  lifestyle: {
    prompt:
      "A rustic charger plate set as the base of a Mediterranean place setting on a long wooden farm table, " +
      "with a smaller dinner plate on top holding grilled vegetables and herbs. A linen runner in deep olive " +
      "lies beneath, a hand-blown wine glass and a small ceramic carafe of olive oil flank the setting. " +
      "Soft afternoon Mediterranean light from a window out of frame. [STYLE]",
    alt: "Rustic charger plate set as the base of a Mediterranean place setting.",
  },
  variants: [
    {
      color: "Burnt Sienna",
      baseVariation:
        "Glazed in a rich burnt-sienna with subtle darker pooling around the throwing rings and rim, " +
        "the surface satin and slightly variegated, like a sun-warmed brick.",
      swatchVariation: "Burnt-sienna glaze with subtle darker pooling around throwing rings",
      heroAlt: "Rustic Charger Plate in Burnt Sienna — wheel-thrown with warm pooled glaze.",
      detailAlt: "Top view of Burnt Sienna charger plate showing pooled rim.",
      swatchAlt: "Burnt Sienna glaze swatch.",
    },
    {
      color: "Olivewood",
      baseVariation:
        "Glazed in a deep olivewood-green with warm brown undertones where the glaze thins, " +
        "the rim slightly darker, the well showing soft tonal shifts.",
      swatchVariation: "Olivewood-green glaze with warm brown undertones where it thins",
      heroAlt: "Rustic Charger Plate in Olivewood — deep green wheel-thrown glaze.",
      detailAlt: "Top view of Olivewood charger plate showing tonal shifts.",
      swatchAlt: "Olivewood glaze swatch.",
    },
    {
      color: "Stone Pebble",
      baseVariation:
        "Glazed in a warm stone-grey with cream highlights and tiny iron speckles scattered across the surface, " +
        "evoking a beach pebble worn smooth by water.",
      swatchVariation: "Warm stone-grey glaze with cream highlights and small iron speckles",
      heroAlt: "Rustic Charger Plate in Stone Pebble — grey speckled glaze.",
      detailAlt: "Top view of Stone Pebble charger plate showing iron speckles.",
      swatchAlt: "Stone Pebble glaze swatch.",
    },
  ],
};

const WSP_BUNDLE: ImageBundle = {
  basePrompt:
    "A handmade porcelain side plate, approximately 18cm in diameter with a slim curved rim, " +
    "lying flat on a warm stucco-white plaster surface. The plate has wax-resist decoration — areas of " +
    "bare porcelain shielded with wax before glazing, leaving crisp white motifs against a glazed background. " +
    "{{VIEW}} {{DECORATION}} [STYLE]",
  variationKey: "DECORATION",
  views: {
    hero: "Three-quarter angle view from above, the plate slightly tilted, the contrast between white and glazed areas legible.",
    detail: "Directly top-down view, the plate filling about 70% of the frame, the wax-resist motifs in sharp focus.",
  },
  swatchTemplate:
    "Extreme close-up texture of wax-resist decoration on porcelain, square crop, filling the entire frame. " +
    "{{SWATCH_VARIATION}}. The edge where the glaze meets the resisted bare porcelain is crisp and slightly raised. [STYLE]",
  lifestyle: {
    prompt:
      "A wax-resist porcelain side plate on a marble countertop holding a single buttered crostini topped with sliced radish " +
      "and a pinch of flaky salt. A linen napkin in faded blue lies bunched nearby, with a small porcelain pitcher in the background. " +
      "Crisp morning Mediterranean light. [STYLE]",
    alt: "Porcelain wax-resist side plate with crostini and radish on marble.",
  },
  variants: [
    {
      color: "Sea Salt",
      baseVariation:
        "Pale sea-salt grey glaze across the body, with wax-resist motifs of small irregular salt-crystal shapes " +
        "scattered across the well and clustered around the rim, leaving white porcelain showing through.",
      swatchVariation: "Pale sea-salt grey glaze with wax-resisted white crystal shapes",
      heroAlt: "Wax-Resist Side Plate in Sea Salt — grey glaze with white crystal motifs.",
      detailAlt: "Top view of Sea Salt plate showing scattered crystal shapes.",
      swatchAlt: "Sea Salt wax-resist swatch.",
    },
    {
      color: "Lemon Resist",
      baseVariation:
        "Soft warm yellow glaze across the body, with wax-resist motifs of small lemon-leaf branches " +
        "running diagonally across the plate, leaving crisp white porcelain leaves on the yellow ground.",
      swatchVariation: "Soft warm yellow glaze with wax-resisted white lemon-leaf branches",
      heroAlt: "Wax-Resist Side Plate in Lemon Resist — yellow glaze with white leaves.",
      detailAlt: "Top view of Lemon Resist plate showing leaf branches.",
      swatchAlt: "Lemon Resist wax-resist swatch.",
    },
    {
      color: "Ink Branch",
      baseVariation:
        "Deep ink-blue glaze across the body, with wax-resist motifs of bare branch silhouettes — " +
        "spare, calligraphic lines and tiny buds — running across the plate in white porcelain.",
      swatchVariation: "Deep ink-blue glaze with wax-resisted white branch silhouettes",
      heroAlt: "Wax-Resist Side Plate in Ink Branch — blue glaze with white branches.",
      detailAlt: "Top view of Ink Branch plate showing branch silhouettes.",
      swatchAlt: "Ink Branch wax-resist swatch.",
    },
  ],
};

const SPP_BUNDLE: ImageBundle = {
  basePrompt:
    "A handmade ceramic pasta plate, approximately 24cm in diameter, wide and shallow with a generous flat rim, " +
    "lying flat on a warm stucco-white plaster surface. The rim is decorated with hand-stamped impressions " +
    "pressed into the soft clay before firing, then highlighted by a thin contrasting glaze that pools in each impression. " +
    "{{VIEW}} {{DECORATION}} [STYLE]",
  variationKey: "DECORATION",
  views: {
    hero: "Three-quarter angle view from above, the stamped rim catching the side light clearly.",
    detail: "Directly top-down view, the stamped rim filling the outer band of the frame and the smooth well at the center.",
  },
  swatchTemplate:
    "Extreme close-up texture of hand-stamped ceramic rim, square crop, filling the entire frame. " +
    "{{SWATCH_VARIATION}}. The slight depth of each impression and the way the glaze pools inside it is clearly visible. [STYLE]",
  lifestyle: {
    prompt:
      "A stamped pasta plate on a rustic wooden table, holding orecchiette with brown butter and crisp sage leaves. " +
      "A linen napkin in muted gold lies under the rim of the plate, a wooden pepper mill and a small wedge " +
      "of parmigiano on a board nearby. Warm afternoon Mediterranean light. [STYLE]",
    alt: "Stamped pasta plate with orecchiette, sage, and parmigiano on a wooden table.",
  },
  variants: [
    {
      color: "Wheatgold",
      baseVariation:
        "Stamped with a repeating wheat-ear motif around the rim, the impressions filled with a deeper golden-amber glaze " +
        "that pools darker into each detail. The well of the plate is a soft cream.",
      swatchVariation: "Repeating wheat-ear stamps with golden-amber glaze pooling on cream",
      heroAlt: "Stamped Pasta Plate in Wheatgold — wheat-ear stamped rim with amber glaze.",
      detailAlt: "Top view of Wheatgold plate showing wheat-ear stamps.",
      swatchAlt: "Wheatgold stamped pattern swatch.",
    },
    {
      color: "Cinnamon Stamp",
      baseVariation:
        "Stamped with small rosette motifs around the rim, the impressions filled with a warm cinnamon-brown glaze. " +
        "The well of the plate is a creamy off-white.",
      swatchVariation: "Small rosette stamps with cinnamon-brown glaze pooling on creamy off-white",
      heroAlt: "Stamped Pasta Plate in Cinnamon Stamp — rosette-stamped rim with brown glaze.",
      detailAlt: "Top view of Cinnamon Stamp plate showing rosette pattern.",
      swatchAlt: "Cinnamon Stamp pattern swatch.",
    },
    {
      color: "Sage Print",
      baseVariation:
        "Stamped with small sage-leaf and tiny dot motifs around the rim, the impressions filled with a muted sage-green glaze. " +
        "The well of the plate is a soft warm white.",
      swatchVariation: "Sage-leaf and dot stamps with muted sage-green glaze on warm white",
      heroAlt: "Stamped Pasta Plate in Sage Print — sage-leaf stamped rim with green glaze.",
      detailAlt: "Top view of Sage Print plate showing leaf stamps.",
      swatchAlt: "Sage Print pattern swatch.",
    },
  ],
};

const CSP_BUNDLE: ImageBundle = {
  basePrompt:
    "A handmade ceramic coupe plate, approximately 22cm in diameter, no rim — just a smooth shallow curve " +
    "from edge to center — lying flat on a warm stucco-white plaster surface. The plate has a reactive glaze " +
    "that pools and breaks differently around the curved profile. {{VIEW}} {{GLAZE}} [STYLE]",
  variationKey: "GLAZE",
  views: {
    hero: "Three-quarter angle view from above, the coupe profile clearly readable, the glaze variation across the curve visible.",
    detail: "Directly top-down view, the plate filling about 70% of the frame, the reactive glaze patterns dominating.",
  },
  swatchTemplate:
    "Extreme close-up texture of {{SWATCH_VARIATION}} reactive glaze, square crop, filling the entire frame. " +
    "The unpredictable pooling, crystalline breaks, and color variation are clearly visible. [STYLE]",
  lifestyle: {
    prompt:
      "A coupe salad plate on a sunlit ceramic-tiled table, holding a small heap of bitter greens, blood-orange segments, " +
      "and shaved fennel. A pale linen napkin lies casually nearby, a small carafe of vinaigrette catches the light. [STYLE]",
    alt: "Coupe salad plate with blood orange and fennel salad on a tiled table.",
  },
  variants: [
    {
      color: "Tidepool Blue",
      baseVariation:
        "Reactive glaze of deep ocean-blue pooling at the center and breaking to pale turquoise around the curved edge, " +
        "with tiny iron-spot speckles emerging where the glaze thins.",
      swatchVariation: "Ocean-blue glaze pooling to pale turquoise with iron-spot speckles",
      heroAlt: "Coupe Salad Plate in Tidepool Blue — reactive blue glaze coupe.",
      detailAlt: "Top view of Tidepool Blue plate showing glaze pooling.",
      swatchAlt: "Tidepool Blue reactive glaze swatch.",
    },
    {
      color: "Volcanic Ash",
      baseVariation:
        "Reactive glaze of deep matte black at the well, breaking to a chalky charcoal-grey around the curved edge, " +
        "with subtle bronze crystalline flecks scattered across the surface.",
      swatchVariation: "Matte black glaze breaking to chalky charcoal-grey with bronze crystalline flecks",
      heroAlt: "Coupe Salad Plate in Volcanic Ash — black and charcoal reactive coupe.",
      detailAlt: "Top view of Volcanic Ash plate showing chalky edge break.",
      swatchAlt: "Volcanic Ash reactive glaze swatch.",
    },
    {
      color: "Cream Wave",
      baseVariation:
        "Reactive glaze of warm cream pooling at the center and breaking to soft caramel-tan along the curved edge, " +
        "the rim showing a thin darker line where the glaze pulled away.",
      swatchVariation: "Cream glaze pooling to caramel-tan with a thin dark line at the edge",
      heroAlt: "Coupe Salad Plate in Cream Wave — cream and caramel reactive coupe.",
      detailAlt: "Top view of Cream Wave plate showing edge break.",
      swatchAlt: "Cream Wave reactive glaze swatch.",
    },
  ],
};

const MBP_BUNDLE: ImageBundle = {
  basePrompt:
    "A handmade ceramic bread plate, approximately 16cm in diameter with a modest curved rim, " +
    "lying flat on a warm stucco-white plaster surface. The plate is decorated to evoke an inlaid mosaic — " +
    "small geometric tile-like shapes hand-painted in clean blocks of color, framed by darker grout-style lines. " +
    "{{VIEW}} {{DECORATION}} [STYLE]",
  variationKey: "DECORATION",
  views: {
    hero: "Three-quarter angle view from above, the mosaic pattern fully readable.",
    detail: "Directly top-down view, the plate filling about 75% of the frame, the geometric mosaic dominating.",
  },
  swatchTemplate:
    "Extreme close-up texture of mosaic-style hand-painted ceramic, square crop, filling the entire frame. " +
    "{{SWATCH_VARIATION}}. The small tile shapes and the darker grout-style lines between them are clearly visible. [STYLE]",
  lifestyle: {
    prompt:
      "A mosaic bread plate on a sunlit Mediterranean table, holding a torn piece of focaccia, a small dish of olive oil, " +
      "and a few olives. A linen napkin in cream lies under the plate. Soft afternoon Mediterranean light. [STYLE]",
    alt: "Mosaic bread plate with focaccia, olive oil, and olives on a sunlit table.",
  },
  variants: [
    {
      color: "Lattice Indigo",
      baseVariation:
        "Mosaic pattern of small indigo-blue and white square tiles arranged in a tight lattice, " +
        "with a continuous darker indigo border of small tiles around the rim.",
      swatchVariation: "Indigo and white square tiles in a tight lattice with dark grout lines",
      heroAlt: "Mosaic Bread Plate in Lattice Indigo — indigo and white mosaic lattice.",
      detailAlt: "Top view of Lattice Indigo plate showing tight lattice pattern.",
      swatchAlt: "Lattice Indigo mosaic swatch.",
    },
    {
      color: "Star Saffron",
      baseVariation:
        "Mosaic pattern of saffron-yellow and cream tiles arranged into a central eight-point star motif, " +
        "with tiny cobalt accent tiles at the star's points and a saffron border around the rim.",
      swatchVariation: "Saffron and cream tiles forming an eight-point star with cobalt accents",
      heroAlt: "Mosaic Bread Plate in Star Saffron — saffron mosaic star.",
      detailAlt: "Top view of Star Saffron plate showing star motif.",
      swatchAlt: "Star Saffron mosaic swatch.",
    },
    {
      color: "Brick Terracotta",
      baseVariation:
        "Mosaic pattern of terracotta and ochre rectangular tiles arranged in an interlocking brick pattern, " +
        "with a band of small alternating cream and terracotta tiles around the rim.",
      swatchVariation: "Terracotta and ochre rectangular tiles in interlocking brick pattern",
      heroAlt: "Mosaic Bread Plate in Brick Terracotta — terracotta brick mosaic.",
      detailAlt: "Top view of Brick Terracotta plate showing brick pattern.",
      swatchAlt: "Brick Terracotta mosaic swatch.",
    },
  ],
};

const PRODUCTS: ProductDef[] = [
  {
    name: "Azulejo Dinner Plate",
    attributes: {
      material:        text("Stoneware"),
      technique:       text("Hand-painted azulejo"),
      origin_region:   text("Sintra, Portugal"),
      shape:           text("Round"),
      dishwasher_safe: bool(true),
      microwave_safe:  bool(true),
      oven_safe:       bool(false),
      food_safe:       bool(true),
      handmade:        bool(true),
    },
    variants: [
      { skuSuffix: "COB-S", price: 58.00, attributes: { color: text("Cobalt Tile"),    size: text("Salad"),  diameter_cm: num(22), rim_height_cm: num(1.6), weight_g: num(560) } },
      { skuSuffix: "COB-D", price: 74.00, attributes: { color: text("Cobalt Tile"),    size: text("Dinner"), diameter_cm: num(28), rim_height_cm: num(2.0), weight_g: num(880) } },
      { skuSuffix: "VRD-S", price: 58.00, attributes: { color: text("Verdigris Tile"), size: text("Salad"),  diameter_cm: num(22), rim_height_cm: num(1.6), weight_g: num(560) } },
      { skuSuffix: "VRD-D", price: 74.00, attributes: { color: text("Verdigris Tile"), size: text("Dinner"), diameter_cm: num(28), rim_height_cm: num(2.0), weight_g: num(880) } },
      { skuSuffix: "MUS-S", price: 62.00, attributes: { color: text("Mustard Tile"),   size: text("Salad"),  diameter_cm: num(22), rim_height_cm: num(1.6), weight_g: num(560) } },
      { skuSuffix: "MUS-D", price: 78.00, attributes: { color: text("Mustard Tile"),   size: text("Dinner"), diameter_cm: num(28), rim_height_cm: num(2.0), weight_g: num(880) } },
    ],
    imageBundle: ADP_BUNDLE,
  },
  {
    name: "Rustic Charger Plate",
    attributes: {
      material:        text("Stoneware"),
      technique:       text("Wheel-thrown"),
      origin_region:   text("Tuscany, Italy"),
      shape:           text("Round"),
      dishwasher_safe: bool(true),
      microwave_safe:  bool(true),
      oven_safe:       bool(true),
      food_safe:       bool(true),
      handmade:        bool(true),
    },
    variants: [
      { skuSuffix: "BRS-D", price: 68.00, attributes: { color: text("Burnt Sienna"), size: text("Dinner"),  diameter_cm: num(28), rim_height_cm: num(2.5), weight_g: num(980) } },
      { skuSuffix: "BRS-C", price: 92.00, attributes: { color: text("Burnt Sienna"), size: text("Charger"), diameter_cm: num(33), rim_height_cm: num(3.0), weight_g: num(1500) } },
      { skuSuffix: "OLW-D", price: 68.00, attributes: { color: text("Olivewood"),    size: text("Dinner"),  diameter_cm: num(28), rim_height_cm: num(2.5), weight_g: num(980) } },
      { skuSuffix: "OLW-C", price: 92.00, attributes: { color: text("Olivewood"),    size: text("Charger"), diameter_cm: num(33), rim_height_cm: num(3.0), weight_g: num(1500) } },
      { skuSuffix: "STP-D", price: 72.00, attributes: { color: text("Stone Pebble"), size: text("Dinner"),  diameter_cm: num(28), rim_height_cm: num(2.5), weight_g: num(980) } },
      { skuSuffix: "STP-C", price: 96.00, attributes: { color: text("Stone Pebble"), size: text("Charger"), diameter_cm: num(33), rim_height_cm: num(3.0), weight_g: num(1500) } },
    ],
    imageBundle: RCP_BUNDLE,
  },
  {
    name: "Wax-Resist Side Plate",
    attributes: {
      material:        text("Porcelain"),
      technique:       text("Wax-resist"),
      origin_region:   text("Coastal Galicia, Spain"),
      shape:           text("Round"),
      dishwasher_safe: bool(true),
      microwave_safe:  bool(true),
      oven_safe:       bool(false),
      food_safe:       bool(true),
      handmade:        bool(true),
    },
    variants: [
      { skuSuffix: "SSA-B", price: 32.00, attributes: { color: text("Sea Salt"),     size: text("Bread"), diameter_cm: num(16), rim_height_cm: num(1.4), weight_g: num(260) } },
      { skuSuffix: "SSA-D", price: 44.00, attributes: { color: text("Sea Salt"),     size: text("Side"),  diameter_cm: num(20), rim_height_cm: num(1.6), weight_g: num(380) } },
      { skuSuffix: "LMR-B", price: 32.00, attributes: { color: text("Lemon Resist"), size: text("Bread"), diameter_cm: num(16), rim_height_cm: num(1.4), weight_g: num(260) } },
      { skuSuffix: "LMR-D", price: 44.00, attributes: { color: text("Lemon Resist"), size: text("Side"),  diameter_cm: num(20), rim_height_cm: num(1.6), weight_g: num(380) } },
      { skuSuffix: "INK-B", price: 36.00, attributes: { color: text("Ink Branch"),   size: text("Bread"), diameter_cm: num(16), rim_height_cm: num(1.4), weight_g: num(260) } },
      { skuSuffix: "INK-D", price: 48.00, attributes: { color: text("Ink Branch"),   size: text("Side"),  diameter_cm: num(20), rim_height_cm: num(1.6), weight_g: num(380) } },
    ],
    imageBundle: WSP_BUNDLE,
  },
  {
    name: "Stamped Pasta Plate",
    attributes: {
      material:        text("Stoneware"),
      technique:       text("Hand-stamped impression"),
      origin_region:   text("Provence, France"),
      shape:           text("Round"),
      dishwasher_safe: bool(true),
      microwave_safe:  bool(true),
      oven_safe:       bool(false),
      food_safe:       bool(true),
      handmade:        bool(true),
    },
    variants: [
      { skuSuffix: "WHG-P", price: 52.00, attributes: { color: text("Wheatgold"),      size: text("Pasta"),  diameter_cm: num(24), rim_height_cm: num(2.2), weight_g: num(720) } },
      { skuSuffix: "WHG-F", price: 68.00, attributes: { color: text("Wheatgold"),      size: text("Family"), diameter_cm: num(28), rim_height_cm: num(2.5), weight_g: num(940) } },
      { skuSuffix: "CNS-P", price: 52.00, attributes: { color: text("Cinnamon Stamp"), size: text("Pasta"),  diameter_cm: num(24), rim_height_cm: num(2.2), weight_g: num(720) } },
      { skuSuffix: "CNS-F", price: 68.00, attributes: { color: text("Cinnamon Stamp"), size: text("Family"), diameter_cm: num(28), rim_height_cm: num(2.5), weight_g: num(940) } },
      { skuSuffix: "SGP-P", price: 54.00, attributes: { color: text("Sage Print"),     size: text("Pasta"),  diameter_cm: num(24), rim_height_cm: num(2.2), weight_g: num(720) } },
      { skuSuffix: "SGP-F", price: 72.00, attributes: { color: text("Sage Print"),     size: text("Family"), diameter_cm: num(28), rim_height_cm: num(2.5), weight_g: num(940) } },
    ],
    imageBundle: SPP_BUNDLE,
  },
  {
    name: "Coupe Salad Plate",
    attributes: {
      material:        text("Stoneware"),
      technique:       text("Reactive glaze"),
      origin_region:   text("Sicily, Italy"),
      shape:           text("Coupe"),
      dishwasher_safe: bool(true),
      microwave_safe:  bool(true),
      oven_safe:       bool(false),
      food_safe:       bool(true),
      handmade:        bool(true),
    },
    variants: [
      { skuSuffix: "TPB-S", price: 42.00, attributes: { color: text("Tidepool Blue"), size: text("Salad"), diameter_cm: num(22), rim_height_cm: num(2.0), weight_g: num(540) } },
      { skuSuffix: "TPB-L", price: 56.00, attributes: { color: text("Tidepool Blue"), size: text("Lunch"), diameter_cm: num(26), rim_height_cm: num(2.4), weight_g: num(760) } },
      { skuSuffix: "VLA-S", price: 44.00, attributes: { color: text("Volcanic Ash"),  size: text("Salad"), diameter_cm: num(22), rim_height_cm: num(2.0), weight_g: num(540) } },
      { skuSuffix: "VLA-L", price: 58.00, attributes: { color: text("Volcanic Ash"),  size: text("Lunch"), diameter_cm: num(26), rim_height_cm: num(2.4), weight_g: num(760) } },
      { skuSuffix: "CRW-S", price: 42.00, attributes: { color: text("Cream Wave"),    size: text("Salad"), diameter_cm: num(22), rim_height_cm: num(2.0), weight_g: num(540) } },
      { skuSuffix: "CRW-L", price: 56.00, attributes: { color: text("Cream Wave"),    size: text("Lunch"), diameter_cm: num(26), rim_height_cm: num(2.4), weight_g: num(760) } },
    ],
    imageBundle: CSP_BUNDLE,
  },
  {
    name: "Mosaic Bread Plate",
    attributes: {
      material:        text("Earthenware"),
      technique:       text("Mosaic-inlay painted"),
      origin_region:   text("Andalusia, Spain"),
      shape:           text("Round"),
      dishwasher_safe: bool(false),
      microwave_safe:  bool(true),
      oven_safe:       bool(false),
      food_safe:       bool(true),
      handmade:        bool(true),
    },
    variants: [
      { skuSuffix: "LIN-T", price: 28.00, attributes: { color: text("Lattice Indigo"),   size: text("Tapas"), diameter_cm: num(14), rim_height_cm: num(1.2), weight_g: num(220) } },
      { skuSuffix: "LIN-B", price: 38.00, attributes: { color: text("Lattice Indigo"),   size: text("Bread"), diameter_cm: num(16), rim_height_cm: num(1.4), weight_g: num(280) } },
      { skuSuffix: "STS-T", price: 28.00, attributes: { color: text("Star Saffron"),     size: text("Tapas"), diameter_cm: num(14), rim_height_cm: num(1.2), weight_g: num(220) } },
      { skuSuffix: "STS-B", price: 38.00, attributes: { color: text("Star Saffron"),     size: text("Bread"), diameter_cm: num(16), rim_height_cm: num(1.4), weight_g: num(280) } },
      { skuSuffix: "BRT-T", price: 28.00, attributes: { color: text("Brick Terracotta"), size: text("Tapas"), diameter_cm: num(14), rim_height_cm: num(1.2), weight_g: num(220) } },
      { skuSuffix: "BRT-B", price: 38.00, attributes: { color: text("Brick Terracotta"), size: text("Bread"), diameter_cm: num(16), rim_height_cm: num(1.4), weight_g: num(280) } },
    ],
    imageBundle: MBP_BUNDLE,
  },
];

const skuPrefixFor = (productName: string): string => {
  const overrides: Record<string, string> = {
    "Azulejo Dinner Plate": "ADP",
    "Rustic Charger Plate": "RCP",
    "Wax-Resist Side Plate": "WSP",
    "Stamped Pasta Plate": "SPP",
    "Coupe Salad Plate": "CSP",
    "Mosaic Bread Plate": "MBP",
  };
  return overrides[productName] ?? productName.split(/\s+/).map((w) => w[0]).join("").toUpperCase();
};

// Specific color → family slug. Families are defined globally in
// scripts/lib/attribute-families.ts. Every color used in PRODUCTS must
// appear here or the seed will warn.
const COLOR_FAMILIES: Record<string, string> = {
  "Cobalt Tile":       "blue",
  "Verdigris Tile":    "green",
  "Mustard Tile":      "ochre",
  "Burnt Sienna":      "terracotta",
  "Olivewood":         "green",
  "Stone Pebble":      "grey",
  "Sea Salt":          "cream",
  "Lemon Resist":      "ochre",
  "Ink Branch":        "black",
  "Wheatgold":         "ochre",
  "Cinnamon Stamp":    "brown",
  "Sage Print":        "green",
  "Tidepool Blue":     "blue",
  "Volcanic Ash":      "grey",
  "Cream Wave":        "cream",
  "Lattice Indigo":    "blue",
  "Star Saffron":      "ochre",
  "Brick Terracotta":  "terracotta",
};

const SIZE_FAMILIES: Record<string, string> = {
  "Bread":   "small",
  "Side":    "small",
  "Tapas":   "small",
  "Lunch":   "medium",
  "Salad":   "medium",
  "Pasta":   "medium",
  "Dinner":  "medium",
  "Charger": "large",
  "Family":  "large",
};

const TECHNIQUE_FAMILIES: Record<string, string> = {
  "Wheel-thrown":            "thrown",
  "Hand-painted azulejo":    "decorated",
  "Hand-stamped impression": "decorated",
  "Mosaic-inlay painted":    "decorated",
  "Reactive glaze":          "decorated",
  "Wax-resist":              "decorated",
};

const ORIGINS_BY_COUNTRY: Record<string, string> = {
  "Andalusia, Spain":       "spain",
  "Coastal Galicia, Spain": "spain",
  "Provence, France":       "france",
  "Sicily, Italy":          "italy",
  "Sintra, Portugal":       "portugal",
  "Tuscany, Italy":         "italy",
};

// ---------------------------------------------------------------------------
// Seed routine
// ---------------------------------------------------------------------------

config({ path: [".env.local", ".env"] });

const { db, client } = createDb(process.env.DATABASE_URL!);

const attrDefByName = new Map(PLATES_ATTRIBUTES.map((a) => [a.attributeName, a]));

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
  console.log("Seeding Plates (upsert — existing rows preserved)...");

  let seededCategoryId: string | null = null;
  await db.transaction(async (tx) => {
    const { id: categoryId } = await upsertCategoryBySlug(tx, {
      name: "Plates",
      slug: "plates",
      description: "Dinner, dessert & display",
      parentId: null,
    });
    seededCategoryId = categoryId;
    console.log(`  category: Plates (${categoryId})`);

    await upsertCategoryAttributes(tx, categoryId, PLATES_ATTRIBUTES);
    console.log(`  category_attributes: ${PLATES_ATTRIBUTES.length} rows upserted`);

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
    category_slug: "plates",
    ai_model_default: "chatgpt-image",
    ai_seed_default: null,
    products: PRODUCTS.map((p) => ({
      slug: slugify(p.name),
      name: p.name,
      images: buildSlots(p.imageBundle),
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
