/**
 * Seed: Planters category
 *
 * Pure upsert: re-running adds new products without duplicating existing
 * ones. Slugs match → row updated in place; new slugs → new rows inserted.
 * No deletes.
 *
 * Side effect: writes products/planters/manifest.json with one image slot
 * per image we plan to generate (per-color hero/detail/swatch + one shared
 * lifestyle per product). Per-product subdirs are created empty so the
 * generated images have somewhere to land.
 *
 * Run: npm run db:seed:planters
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

const PLANTERS_ATTRIBUTES: CategoryAttrDef[] = [
  // Product-scoped
  { attributeName: "material",         displayLabel: "Material",         dataType: "text",    unit: null, isFilterable: true,  displayOrder: 40, scope: "product" },
  { attributeName: "techniqueFamily",  displayLabel: "Technique",        dataType: "text",    unit: null, isFilterable: true,  displayOrder: 50, scope: "product", rendererKey: "pill" },
  { attributeName: "technique",        displayLabel: "Technique",        dataType: "text",    unit: null, isFilterable: false, displayOrder: 210, scope: "product" },
  { attributeName: "originCountry",    displayLabel: "Origin",           dataType: "text",    unit: null, isFilterable: true,  displayOrder: 60, scope: "product", rendererKey: "pill" },
  { attributeName: "origin_region",    displayLabel: "Origin",           dataType: "text",    unit: null, isFilterable: false, displayOrder: 220, scope: "product" },
  { attributeName: "indoor_outdoor",   displayLabel: "Use",              dataType: "text",    unit: null, isFilterable: true,  displayOrder: 70, scope: "product" },
  { attributeName: "drainage_hole",    displayLabel: "Drainage Hole",    dataType: "boolean", unit: null, isFilterable: true,  displayOrder: 120, scope: "product", groupKey: "features" },
  { attributeName: "includes_saucer",  displayLabel: "Includes Saucer",  dataType: "boolean", unit: null, isFilterable: true,  displayOrder: 130, scope: "product", groupKey: "features" },
  { attributeName: "frost_resistant",  displayLabel: "Frost Resistant",  dataType: "boolean", unit: null, isFilterable: true,  displayOrder: 140, scope: "product", groupKey: "features" },
  { attributeName: "handmade",         displayLabel: "Handmade",         dataType: "boolean", unit: null, isFilterable: true,  displayOrder: 150, scope: "product", groupKey: "features" },

  // Variant-scoped
  { attributeName: "color",        displayLabel: "Color",    dataType: "text",    unit: null, isFilterable: false, displayOrder: 240, scope: "variant", rendererKey: "swatch" },
  { attributeName: "colorFamily",  displayLabel: "Color",    dataType: "text",    unit: null, isFilterable: true,  displayOrder: 10,  scope: "variant", rendererKey: "swatch-family" },
  { attributeName: "sizeFamily",   displayLabel: "Size",     dataType: "text",    unit: null, isFilterable: true,  displayOrder: 20, scope: "variant", rendererKey: "pill" },
  { attributeName: "size",         displayLabel: "Size",     dataType: "text",    unit: null, isFilterable: false, displayOrder: 250, scope: "variant" },
  { attributeName: "height_cm",    displayLabel: "Height",   dataType: "numeric", unit: "cm", isFilterable: true,  displayOrder: 80, scope: "variant" },
  { attributeName: "diameter_cm",  displayLabel: "Diameter", dataType: "numeric", unit: "cm", isFilterable: true,  displayOrder: 90, scope: "variant" },
  { attributeName: "capacity_l",   displayLabel: "Capacity", dataType: "numeric", unit: "L",  isFilterable: false, displayOrder: 270, scope: "variant" },
  { attributeName: "weight_g",     displayLabel: "Weight",   dataType: "numeric", unit: "g",  isFilterable: false, displayOrder: 260, scope: "variant" },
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

const CTP_BUNDLE: ImageBundle = {
  basePrompt:
    "A classic Italian terracotta planter pot with a tapered profile and a rolled rim, " +
    "sitting on a warm stucco-white plaster surface. Wheel-thrown unglazed terracotta with visible throwing rings. " +
    "{{VIEW}} {{FINISH}} [STYLE]",
  variationKey: "FINISH",
  views: {
    hero: "Three-quarter front view, slightly above eye level, the tapered profile and rolled rim clearly visible.",
    detail: "Eye-level side profile, the silhouette and rolled rim sharp against the plaster background.",
  },
  swatchTemplate:
    "Extreme close-up texture of {{SWATCH_VARIATION}} terracotta surface, square crop, filling the entire frame. " +
    "The natural clay grain and firing variation are visible. [STYLE]",
  lifestyle: {
    prompt:
      "A row of classic terracotta planter pots along a sunlit Tuscan stone terrace, each holding a small olive sapling or potted herb. " +
      "A weathered wooden bench is visible in the background, cypress trees silhouetted beyond. Warm afternoon Mediterranean light. [STYLE]",
    alt: "Row of classic terracotta planter pots on a sunlit Tuscan terrace.",
  },
  variants: [
    {
      color: "Natural Terracotta",
      baseVariation: "Warm natural terracotta orange-brown, uniform unfired-clay color with subtle firing variation, the rim slightly darker.",
      swatchVariation: "uniform warm orange-brown unglazed",
      heroAlt: "Classic Terracotta Pot in Natural Terracotta finish.",
      detailAlt: "Side profile of Natural Terracotta pot showing rolled rim.",
      swatchAlt: "Natural Terracotta finish swatch.",
    },
    {
      color: "Sun-Bleached",
      baseVariation: "Pale chalky sun-bleached terracotta, much lighter than natural with weathered patches and tonal variation suggesting decades outdoors.",
      swatchVariation: "pale chalky weathered terracotta with patches and tonal variation",
      heroAlt: "Classic Terracotta Pot in Sun-Bleached finish.",
      detailAlt: "Side profile of Sun-Bleached pot showing weathered surface.",
      swatchAlt: "Sun-Bleached finish swatch.",
    },
    {
      color: "Smoked Patina",
      baseVariation: "Smoke-fired terracotta with dark charcoal and ash-grey patina across the upper third, fading to warm terracotta at the base.",
      swatchVariation: "dark charcoal patina fading to warm terracotta",
      heroAlt: "Classic Terracotta Pot in Smoked Patina finish.",
      detailAlt: "Side profile of Smoked Patina pot showing patina gradient.",
      swatchAlt: "Smoked Patina finish swatch.",
    },
  ],
};

const TOP_BUNDLE: ImageBundle = {
  basePrompt:
    "A tall ceramic planter for a small olive tree, approximately a meter high, with a wide tapered profile and a heavy turned rim. " +
    "Standing on a warm stucco-white plaster surface. Hand-built earthenware with subtle paddle marks across the body. " +
    "{{VIEW}} {{FINISH}} [STYLE]",
  variationKey: "FINISH",
  views: {
    hero: "Three-quarter front view, slightly below eye level so the planter feels imposing, the tapered profile clearly visible.",
    detail: "Close eye-level view of the upper third, the heavy turned rim and the finish texture in sharp focus.",
  },
  swatchTemplate:
    "Extreme close-up texture of {{SWATCH_VARIATION}} ceramic surface, square crop, filling the entire frame. " +
    "The paddle marks and finish variation are visible. [STYLE]",
  lifestyle: {
    prompt:
      "A tall olive-tree planter holding a young olive tree, standing beside a sunlit Andalusian whitewashed wall. " +
      "Bright bougainvillea spills from above, a wrought-iron lantern hanging nearby. Soft afternoon Mediterranean light. [STYLE]",
    alt: "Tall olive tree planter with young olive against a whitewashed Andalusian wall.",
  },
  variants: [
    {
      color: "Verdigris Bronze",
      baseVariation: "Deep verdigris-green oxidized-bronze patina across the surface, with copper undertones where the finish thins along the rim.",
      swatchVariation: "verdigris-green oxidized-bronze patina with copper undertones",
      heroAlt: "Tall Olive Tree Planter in Verdigris Bronze finish.",
      detailAlt: "Upper third of Verdigris Bronze planter showing rim and patina.",
      swatchAlt: "Verdigris Bronze finish swatch.",
    },
    {
      color: "Weathered Stone",
      baseVariation: "Pale weathered-stone grey finish with darker streaks of moss and lichen-like variation across the surface.",
      swatchVariation: "weathered-stone grey with darker moss and lichen streaks",
      heroAlt: "Tall Olive Tree Planter in Weathered Stone finish.",
      detailAlt: "Upper third of Weathered Stone planter showing rim and moss streaks.",
      swatchAlt: "Weathered Stone finish swatch.",
    },
    {
      color: "Burnt Umber",
      baseVariation: "Deep burnt-umber brown finish with subtle darker pooling around the rim and reddish undertones at the body.",
      swatchVariation: "deep burnt-umber brown with reddish undertones and dark rim pooling",
      heroAlt: "Tall Olive Tree Planter in Burnt Umber finish.",
      detailAlt: "Upper third of Burnt Umber planter showing rim and undertones.",
      swatchAlt: "Burnt Umber finish swatch.",
    },
  ],
};

const STP_BUNDLE: ImageBundle = {
  basePrompt:
    "A handmade ceramic strawberry pot — a tall pot with multiple hand-pinched cup-like pockets protruding from its sides, " +
    "sitting on a warm stucco-white plaster surface. Earthenware with a thin matte glaze. " +
    "{{VIEW}} {{FINISH}} [STYLE]",
  variationKey: "FINISH",
  views: {
    hero: "Three-quarter front view, slightly above eye level, multiple pockets visible across the body, the silhouette clearly showing the staggered cups.",
    detail: "Close oblique view of two adjacent pockets, the hand-pinched edges in sharp focus.",
  },
  swatchTemplate:
    "Extreme close-up texture of {{SWATCH_VARIATION}} matte-glazed earthenware, square crop, filling the entire frame. " +
    "The hand-pinched edge of a pocket and the glaze surface are visible. [STYLE]",
  lifestyle: {
    prompt:
      "A strawberry pot on a sunlit Provençal kitchen-garden terrace, herbs spilling from each pocket — rosemary, thyme, oregano, and a few strawberries ripening. " +
      "A wooden trug rests nearby. Soft afternoon Mediterranean light. [STYLE]",
    alt: "Strawberry pot with herbs and ripening strawberries on a Provençal terrace.",
  },
  variants: [
    {
      color: "Provence Lavender",
      baseVariation: "Soft Provençal lavender-grey glaze across the body and pockets, with darker pooling inside each pocket.",
      swatchVariation: "soft lavender-grey matte glaze with darker pooling",
      heroAlt: "Strawberry Pot in Provence Lavender finish.",
      detailAlt: "Adjacent pockets of Provence Lavender strawberry pot.",
      swatchAlt: "Provence Lavender finish swatch.",
    },
    {
      color: "Wheat Cream",
      baseVariation: "Warm wheat-cream matte glaze across the body with cream highlights and amber undertones where the glaze thins.",
      swatchVariation: "warm wheat-cream matte glaze with amber undertones",
      heroAlt: "Strawberry Pot in Wheat Cream finish.",
      detailAlt: "Adjacent pockets of Wheat Cream strawberry pot.",
      swatchAlt: "Wheat Cream finish swatch.",
    },
    {
      color: "Garden Green",
      baseVariation: "Muted garden-green matte glaze across the body and pockets, with mossy darker undertones in the pocket interiors.",
      swatchVariation: "muted garden-green matte glaze with mossy interiors",
      heroAlt: "Strawberry Pot in Garden Green finish.",
      detailAlt: "Adjacent pockets of Garden Green strawberry pot.",
      swatchAlt: "Garden Green finish swatch.",
    },
  ],
};

const HWP_BUNDLE: ImageBundle = {
  basePrompt:
    "A wall-mounted ceramic herb planter — a half-round trough designed to sit flush against a wall, " +
    "shown propped upright on a warm stucco-white plaster surface. Hand-thrown stoneware with a matte glaze. " +
    "{{VIEW}} {{FINISH}} [STYLE]",
  variationKey: "FINISH",
  views: {
    hero: "Three-quarter front view, slightly above eye level, the half-round profile and flat back clearly readable.",
    detail: "Directly top-down view, the open trough filling the upper portion of the frame, the well visible.",
  },
  swatchTemplate:
    "Extreme close-up texture of {{SWATCH_VARIATION}} matte-glazed stoneware, square crop, filling the entire frame. " +
    "The glaze surface and subtle variation are visible. [STYLE]",
  lifestyle: {
    prompt:
      "A trio of wall-mounted herb planters fixed to a sunlit Cretan whitewashed wall, holding basil, parsley, and thyme. " +
      "A wooden ladder leans casually nearby. Soft afternoon Mediterranean light. [STYLE]",
    alt: "Trio of wall-mounted herb planters with basil, parsley, and thyme on a Cretan wall.",
  },
  variants: [
    {
      color: "Aegean White",
      baseVariation: "Bright Aegean-white matte glaze across the trough's exterior, with the well showing soft cream undertones.",
      swatchVariation: "Aegean-white matte glaze with soft cream undertones",
      heroAlt: "Herb Wall Planter in Aegean White finish.",
      detailAlt: "Top view of Aegean White wall planter showing the well.",
      swatchAlt: "Aegean White finish swatch.",
    },
    {
      color: "Cypress Green",
      baseVariation: "Deep cypress-green matte glaze with darker pooling along the lower curve and subtle olive undertones.",
      swatchVariation: "deep cypress-green matte glaze with darker pooling",
      heroAlt: "Herb Wall Planter in Cypress Green finish.",
      detailAlt: "Top view of Cypress Green wall planter showing the well.",
      swatchAlt: "Cypress Green finish swatch.",
    },
    {
      color: "Sand Gold",
      baseVariation: "Warm sand-gold matte glaze with cream highlights along the upper rim and amber pooling at the lower curve.",
      swatchVariation: "sand-gold matte glaze with cream highlights and amber pooling",
      heroAlt: "Herb Wall Planter in Sand Gold finish.",
      detailAlt: "Top view of Sand Gold wall planter showing the well.",
      swatchAlt: "Sand Gold finish swatch.",
    },
  ],
};

const HAP_BUNDLE: ImageBundle = {
  basePrompt:
    "A hand-painted azulejo-style ceramic planter pot, approximately 25cm tall with a slightly tapered profile and a rolled rim, " +
    "sitting on a warm stucco-white plaster surface. White tin-glazed earthenware with painted azulejo motifs. " +
    "{{VIEW}} {{DECORATION}} [STYLE]",
  variationKey: "DECORATION",
  views: {
    hero: "Three-quarter front view, slightly above eye level, the painted pattern clearly readable across the visible face.",
    detail: "Close eye-level view of the central body, the painted motif filling the central portion of the frame.",
  },
  swatchTemplate:
    "Extreme close-up texture of hand-painted azulejo ceramic glaze, square crop, filling the entire frame. " +
    "{{SWATCH_VARIATION}} on white tin glaze. Brushwork is visible. [STYLE]",
  lifestyle: {
    prompt:
      "A hand-painted azulejo planter holding a small lemon tree on a sunlit Lisbon balcony, the painted motifs catching the light. " +
      "Wrought-iron railings and a glimpse of pastel buildings in the background. Soft afternoon Mediterranean light. [STYLE]",
    alt: "Hand-painted azulejo planter with a lemon tree on a sunlit Lisbon balcony.",
  },
  variants: [
    {
      color: "Lisbon Blue",
      baseVariation: "Painted in deep cobalt-blue azulejo motifs on white — central radial star and intertwined vines, with a continuous geometric border at the rim.",
      swatchVariation: "Deep cobalt-blue azulejo radial star and vine border on white",
      heroAlt: "Hand-Painted Azulejo Planter in Lisbon Blue.",
      detailAlt: "Central body of Lisbon Blue planter showing radial star.",
      swatchAlt: "Lisbon Blue azulejo swatch.",
    },
    {
      color: "Sintra Yellow",
      baseVariation: "Painted in mustard-yellow with cobalt accents on white — a sunburst central motif and a checkerboard rim border.",
      swatchVariation: "Mustard-yellow sunburst with cobalt accents and checkerboard border on white",
      heroAlt: "Hand-Painted Azulejo Planter in Sintra Yellow.",
      detailAlt: "Central body of Sintra Yellow planter showing sunburst.",
      swatchAlt: "Sintra Yellow azulejo swatch.",
    },
    {
      color: "Porto Green",
      baseVariation: "Painted in verdigris-green on white — a botanical medallion of curling leaves and an angular Moorish border with dot accents.",
      swatchVariation: "Verdigris-green botanical medallion and Moorish border on white",
      heroAlt: "Hand-Painted Azulejo Planter in Porto Green.",
      detailAlt: "Central body of Porto Green planter showing botanical medallion.",
      swatchAlt: "Porto Green azulejo swatch.",
    },
  ],
};

const WBP_BUNDLE: ImageBundle = {
  basePrompt:
    "A rectangular ceramic window-box planter, approximately 60cm long and 18cm tall, with a flat bottom and softly rolled top edge, " +
    "sitting on a warm stucco-white plaster surface. Earthenware with a glossy glaze. " +
    "{{VIEW}} {{GLAZE}} [STYLE]",
  variationKey: "GLAZE",
  views: {
    hero: "Three-quarter front view, slightly above eye level, the long rectangular profile and rolled edge clearly readable.",
    detail: "Directly top-down view, the open box filling most of the frame so the inner well is visible.",
  },
  swatchTemplate:
    "Extreme close-up texture of {{SWATCH_VARIATION}} glossy glazed earthenware, square crop, filling the entire frame. " +
    "The glaze sheen and any variation are visible. [STYLE]",
  lifestyle: {
    prompt:
      "A window-box planter resting on a sunlit Amalfi-coast balustrade, brimming with geraniums and trailing ivy. " +
      "A glimpse of bright blue sea and cliffside lemon trees beyond. Soft afternoon Mediterranean light. [STYLE]",
    alt: "Window-box planter with geraniums and ivy on an Amalfi balustrade.",
  },
  variants: [
    {
      color: "Amalfi Lemon",
      baseVariation: "Bright glossy lemon-yellow glaze across the body, with a faint cream rim line where the glaze pulled away.",
      swatchVariation: "bright lemon-yellow glossy glaze",
      heroAlt: "Window Box Planter in Amalfi Lemon glaze.",
      detailAlt: "Top view of Amalfi Lemon window box showing the inner well.",
      swatchAlt: "Amalfi Lemon glaze swatch.",
    },
    {
      color: "Coastal Blue",
      baseVariation: "Deep coastal-blue glossy glaze across the body, with subtle darker pooling along the bottom edges.",
      swatchVariation: "deep coastal-blue glossy glaze with pooling along the bottom",
      heroAlt: "Window Box Planter in Coastal Blue glaze.",
      detailAlt: "Top view of Coastal Blue window box showing the inner well.",
      swatchAlt: "Coastal Blue glaze swatch.",
    },
    {
      color: "Olive Black",
      baseVariation: "Deep olive-black glossy glaze across the body, the surface mirror-like, with subtle green undertones at the rim.",
      swatchVariation: "deep olive-black mirror-glossy glaze with subtle green undertones",
      heroAlt: "Window Box Planter in Olive Black glaze.",
      detailAlt: "Top view of Olive Black window box showing the inner well.",
      swatchAlt: "Olive Black glaze swatch.",
    },
  ],
};

const BDT_BUNDLE: ImageBundle = {
  basePrompt:
    "A shallow rectangular bonsai display tray, approximately 30cm long and 4cm tall, with flat sides and four small clay feet, " +
    "sitting on a warm stucco-white plaster surface. Hand-built stoneware with a matte glaze. " +
    "{{VIEW}} {{GLAZE}} [STYLE]",
  variationKey: "GLAZE",
  views: {
    hero: "Three-quarter front view, slightly above eye level, the low profile and small feet visible.",
    detail: "Directly top-down view, the open tray filling most of the frame, the inner surface visible.",
  },
  swatchTemplate:
    "Extreme close-up texture of {{SWATCH_VARIATION}} matte-glazed stoneware, square crop, filling the entire frame. [STYLE]",
  lifestyle: {
    prompt:
      "A bonsai display tray on a sunlit Marrakesh-style carved cedar table, holding a small juniper bonsai with mossy soil around its roots. " +
      "A pair of tiny clipping shears rests nearby. Soft afternoon Mediterranean light. [STYLE]",
    alt: "Bonsai display tray with juniper bonsai on a Marrakesh cedar table.",
  },
  variants: [
    {
      color: "Sand Beige",
      baseVariation: "Warm sand-beige matte glaze with subtle darker pooling along the inner corners.",
      swatchVariation: "warm sand-beige matte glaze",
      heroAlt: "Bonsai Display Tray in Sand Beige glaze.",
      detailAlt: "Top view of Sand Beige bonsai tray showing the inner surface.",
      swatchAlt: "Sand Beige glaze swatch.",
    },
    {
      color: "Charcoal Slate",
      baseVariation: "Deep charcoal-slate matte glaze with subtle lighter streaks across the inner well.",
      swatchVariation: "deep charcoal-slate matte glaze with lighter streaks",
      heroAlt: "Bonsai Display Tray in Charcoal Slate glaze.",
      detailAlt: "Top view of Charcoal Slate bonsai tray showing the inner surface.",
      swatchAlt: "Charcoal Slate glaze swatch.",
    },
    {
      color: "Tea Green",
      baseVariation: "Muted tea-green matte glaze with subtle darker pooling and small lighter speckles across the well.",
      swatchVariation: "muted tea-green matte glaze with darker pooling and speckles",
      heroAlt: "Bonsai Display Tray in Tea Green glaze.",
      detailAlt: "Top view of Tea Green bonsai tray showing the inner surface.",
      swatchAlt: "Tea Green glaze swatch.",
    },
  ],
};

const ICP_BUNDLE: ImageBundle = {
  basePrompt:
    "A classical Italian citrus pot, approximately 45cm tall with a wide tapered profile and decorative relief festoons of fruit and garlands around the upper third, " +
    "sitting on a warm stucco-white plaster surface. Hand-cast earthenware with a thin matte glaze. " +
    "{{VIEW}} {{DECORATION}} [STYLE]",
  variationKey: "DECORATION",
  views: {
    hero: "Three-quarter front view, slightly above eye level, the relief festoons clearly readable.",
    detail: "Close eye-level view of the upper third, the relief festoons of fruit and garlands filling the frame in sharp focus.",
  },
  swatchTemplate:
    "Extreme close-up texture of relief-decorated ceramic surface, square crop, filling the entire frame. " +
    "{{SWATCH_VARIATION}}. The raised relief and the depth of shadow in each detail are visible. [STYLE]",
  lifestyle: {
    prompt:
      "A classical citrus pot holding a small lemon tree on a sunlit Florentine palazzo terrace, the relief festoons catching the side light. " +
      "Stone balustrades and distant Tuscan hills visible beyond. Soft afternoon Mediterranean light. [STYLE]",
    alt: "Classical Italian citrus pot with lemon tree on a Florentine terrace.",
  },
  variants: [
    {
      color: "Renaissance Cream",
      baseVariation: "Soft Renaissance-cream matte glaze across the body, with subtle darker shadow pooling inside the relief festoons.",
      swatchVariation: "Renaissance-cream matte glaze with darker shadow pooling in relief",
      heroAlt: "Italian Citrus Pot in Renaissance Cream finish.",
      detailAlt: "Upper third of Renaissance Cream citrus pot showing relief festoons.",
      swatchAlt: "Renaissance Cream relief swatch.",
    },
    {
      color: "Aged Patina",
      baseVariation: "Aged-patina finish — pale cream highlights on the raised relief and darker grey shadows in the recesses, evoking weathered antique stone.",
      swatchVariation: "aged stone-patina with cream highlights on relief and grey shadows in recesses",
      heroAlt: "Italian Citrus Pot in Aged Patina finish.",
      detailAlt: "Upper third of Aged Patina citrus pot showing relief festoons.",
      swatchAlt: "Aged Patina relief swatch.",
    },
    {
      color: "Botanical Sage",
      baseVariation: "Muted botanical-sage matte glaze across the body, the relief festoons of fruit slightly darker where the glaze pools.",
      swatchVariation: "muted botanical-sage matte glaze with darker relief pooling",
      heroAlt: "Italian Citrus Pot in Botanical Sage finish.",
      detailAlt: "Upper third of Botanical Sage citrus pot showing relief festoons.",
      swatchAlt: "Botanical Sage relief swatch.",
    },
  ],
};

const GRP_BUNDLE: ImageBundle = {
  basePrompt:
    "A modern ceramic planter pot with a heavy rolled rim and a clean cylindrical body, " +
    "sitting on a warm stucco-white plaster surface. Wheel-thrown stoneware with a thick reactive glaze. " +
    "{{VIEW}} {{GLAZE}} [STYLE]",
  variationKey: "GLAZE",
  views: {
    hero: "Three-quarter front view, slightly above eye level, the rolled rim and cylindrical profile clearly visible.",
    detail: "Close eye-level view of the upper half, the rolled rim and the reactive glaze break across it in sharp focus.",
  },
  swatchTemplate:
    "Extreme close-up texture of {{SWATCH_VARIATION}} reactive glaze, square crop, filling the entire frame. " +
    "The unpredictable pooling and crystalline breaks are visible. [STYLE]",
  lifestyle: {
    prompt:
      "A glazed rolled-rim planter on a sunlit Sicilian veranda, holding a young fig tree, the lava-glaze surface catching the light. " +
      "A volcanic-stone tiled floor and distant Etna in the background. Soft afternoon Mediterranean light. [STYLE]",
    alt: "Glazed rolled-rim planter with fig tree on a Sicilian veranda.",
  },
  variants: [
    {
      color: "Etna Black",
      baseVariation: "Reactive glaze of deep matte black across the body, breaking to chalky charcoal-grey at the rolled rim where the glaze pulled, with subtle bronze crystalline flecks.",
      swatchVariation: "matte black reactive glaze breaking to chalky charcoal at the rim with bronze flecks",
      heroAlt: "Glazed Rolled Rim Pot in Etna Black glaze.",
      detailAlt: "Upper half of Etna Black pot showing rim glaze break.",
      swatchAlt: "Etna Black reactive glaze swatch.",
    },
    {
      color: "Sea Pebble Grey",
      baseVariation: "Reactive glaze of warm pebble-grey across the body, breaking to a darker steel-grey along the rolled rim with fine cream speckling.",
      swatchVariation: "warm pebble-grey reactive glaze breaking to steel-grey with cream speckling",
      heroAlt: "Glazed Rolled Rim Pot in Sea Pebble Grey glaze.",
      detailAlt: "Upper half of Sea Pebble Grey pot showing rim glaze break.",
      swatchAlt: "Sea Pebble Grey reactive glaze swatch.",
    },
    {
      color: "Lemon Cream",
      baseVariation: "Reactive glaze of warm lemon-cream across the body, breaking to a thin caramel band along the rolled rim where the glaze pulled away.",
      swatchVariation: "warm lemon-cream reactive glaze breaking to a caramel band at the rim",
      heroAlt: "Glazed Rolled Rim Pot in Lemon Cream glaze.",
      detailAlt: "Upper half of Lemon Cream pot showing rim glaze break.",
      swatchAlt: "Lemon Cream reactive glaze swatch.",
    },
  ],
};

const HMP_BUNDLE: ImageBundle = {
  basePrompt:
    "A round ceramic hanging planter, approximately 18cm in diameter with a softly rounded bowl-like profile and three small holes near the rim for hanging cords, " +
    "shown sitting upright on a warm stucco-white plaster surface (no cords visible). Hand-thrown earthenware with a matte glaze. " +
    "{{VIEW}} {{GLAZE}} [STYLE]",
  variationKey: "GLAZE",
  views: {
    hero: "Three-quarter front view, slightly above eye level, the rounded profile and rim hanging holes visible.",
    detail: "Directly top-down view, the open bowl filling most of the frame, the three rim holes evenly spaced.",
  },
  swatchTemplate:
    "Extreme close-up texture of {{SWATCH_VARIATION}} matte-glazed earthenware, square crop, filling the entire frame. [STYLE]",
  lifestyle: {
    prompt:
      "A hanging macrame planter suspended from a sunlit Granada patio archway by a knotted natural-rope macrame net, holding a trailing pothos vine. " +
      "Whitewashed Moorish arches in the background. Soft afternoon Mediterranean light. [STYLE]",
    alt: "Hanging macrame planter with pothos suspended in a Granada patio archway.",
  },
  variants: [
    {
      color: "Linen White",
      baseVariation: "Soft linen-white matte glaze across the body, with cream undertones and faint blue shadow inside the bowl.",
      swatchVariation: "soft linen-white matte glaze with cream undertones",
      heroAlt: "Hanging Macrame Planter in Linen White glaze.",
      detailAlt: "Top view of Linen White hanging planter showing rim holes.",
      swatchAlt: "Linen White glaze swatch.",
    },
    {
      color: "Terracotta Warm",
      baseVariation: "Warm terracotta-orange matte glaze with cream highlights near the rim and amber pooling inside the bowl.",
      swatchVariation: "warm terracotta-orange matte glaze with cream rim and amber pooling",
      heroAlt: "Hanging Macrame Planter in Terracotta Warm glaze.",
      detailAlt: "Top view of Terracotta Warm hanging planter showing rim holes.",
      swatchAlt: "Terracotta Warm glaze swatch.",
    },
    {
      color: "Indigo Dye",
      baseVariation: "Deep indigo-dye blue matte glaze with subtle lighter veins, evoking shibori-dyed cloth.",
      swatchVariation: "deep indigo-dye blue matte glaze with lighter veins",
      heroAlt: "Hanging Macrame Planter in Indigo Dye glaze.",
      detailAlt: "Top view of Indigo Dye hanging planter showing rim holes.",
      swatchAlt: "Indigo Dye glaze swatch.",
    },
  ],
};

const SDT_BUNDLE: ImageBundle = {
  basePrompt:
    "A round ceramic drip saucer for under-planter use, approximately 22cm in diameter and 3cm tall with a slightly upturned rim, " +
    "lying flat on a warm stucco-white plaster surface. Wheel-thrown earthenware with a matte glaze. " +
    "{{VIEW}} {{GLAZE}} [STYLE]",
  variationKey: "GLAZE",
  views: {
    hero: "Three-quarter front view, slightly above eye level, the low profile and upturned rim clearly visible.",
    detail: "Directly top-down view, the saucer filling most of the frame, the shallow well clearly visible.",
  },
  swatchTemplate:
    "Extreme close-up texture of {{SWATCH_VARIATION}} matte-glazed earthenware, square crop, filling the entire frame. [STYLE]",
  lifestyle: {
    prompt:
      "Three drip saucers stacked on a sunlit Coimbra workshop bench, beside a hand-thrown planter mid-trim and a wooden rib tool. " +
      "Soft afternoon Mediterranean light from a high workshop window. [STYLE]",
    alt: "Stack of three ceramic drip saucers on a sunlit potter's workshop bench.",
  },
  variants: [
    {
      color: "Bisque Ivory",
      baseVariation: "Soft bisque-ivory matte glaze with cream undertones and a faintly darker rim where the glaze pools.",
      swatchVariation: "soft bisque-ivory matte glaze with darker rim",
      heroAlt: "Saucer Drip Tray in Bisque Ivory glaze.",
      detailAlt: "Top view of Bisque Ivory drip saucer showing shallow well.",
      swatchAlt: "Bisque Ivory glaze swatch.",
    },
    {
      color: "Slate Grey",
      baseVariation: "Deep slate-grey matte glaze with subtle darker pooling in the well center.",
      swatchVariation: "deep slate-grey matte glaze with darker pooling in the center",
      heroAlt: "Saucer Drip Tray in Slate Grey glaze.",
      detailAlt: "Top view of Slate Grey drip saucer showing shallow well.",
      swatchAlt: "Slate Grey glaze swatch.",
    },
    {
      color: "Moss Green",
      baseVariation: "Muted moss-green matte glaze with darker pooling along the rim's inner curve and lighter undertones at the center.",
      swatchVariation: "muted moss-green matte glaze with darker rim pooling",
      heroAlt: "Saucer Drip Tray in Moss Green glaze.",
      detailAlt: "Top view of Moss Green drip saucer showing shallow well.",
      swatchAlt: "Moss Green glaze swatch.",
    },
  ],
};

const FGU_BUNDLE: ImageBundle = {
  basePrompt:
    "A footed garden urn — a wide-mouthed classical urn on a short pedestal foot with twin scroll handles, approximately 50cm tall, " +
    "standing on a warm stucco-white plaster surface. Cast earthenware with a stone-like finish. " +
    "{{VIEW}} {{FINISH}} [STYLE]",
  variationKey: "FINISH",
  views: {
    hero: "Three-quarter front view, slightly below eye level, the scroll handles and pedestal foot clearly visible.",
    detail: "Close eye-level view of one handle and the upper rim, the curvature and finish in sharp focus.",
  },
  swatchTemplate:
    "Extreme close-up texture of {{SWATCH_VARIATION}} stone-like earthenware surface, square crop, filling the entire frame. [STYLE]",
  lifestyle: {
    prompt:
      "A footed garden urn standing at the edge of a sunlit Roman garden, holding a riot of trailing red geraniums. " +
      "Cypress trees and a glimpse of an ancient stone wall in the background. Soft afternoon Mediterranean light. [STYLE]",
    alt: "Footed garden urn with trailing geraniums in a sunlit Roman garden.",
  },
  variants: [
    {
      color: "Marble White",
      baseVariation: "Pale marble-white stone-like finish with faint grey veining and subtle warm undertones in the recesses of the relief.",
      swatchVariation: "marble-white stone finish with faint grey veining and warm recesses",
      heroAlt: "Footed Garden Urn in Marble White finish.",
      detailAlt: "Close view of Marble White urn's handle and rim.",
      swatchAlt: "Marble White finish swatch.",
    },
    {
      color: "Bronze Antique",
      baseVariation: "Antique-bronze finish with patinated green oxidization around the rim and handles, and dark bronze in the recesses.",
      swatchVariation: "antique bronze finish with green patina around relief and dark bronze recesses",
      heroAlt: "Footed Garden Urn in Bronze Antique finish.",
      detailAlt: "Close view of Bronze Antique urn's handle and rim.",
      swatchAlt: "Bronze Antique finish swatch.",
    },
    {
      color: "Garden Patina",
      baseVariation: "Weathered garden-patina finish — pale grey stone with mossy green-grey streaks and lichen-like patches across the body.",
      swatchVariation: "weathered pale-grey stone with mossy green streaks and lichen patches",
      heroAlt: "Footed Garden Urn in Garden Patina finish.",
      detailAlt: "Close view of Garden Patina urn's handle and rim.",
      swatchAlt: "Garden Patina finish swatch.",
    },
  ],
};

const MTP_BUNDLE: ImageBundle = {
  basePrompt:
    "A ceramic planter pot decorated with hand-applied mosaic tilework — small tessera tiles in a geometric Moorish pattern set across the body in grout, " +
    "approximately 28cm tall, sitting on a warm stucco-white plaster surface. " +
    "{{VIEW}} {{DECORATION}} [STYLE]",
  variationKey: "DECORATION",
  views: {
    hero: "Three-quarter front view, slightly above eye level, the mosaic pattern clearly readable across the visible face.",
    detail: "Close eye-level view of the central body, the mosaic tilework filling most of the frame in sharp focus.",
  },
  swatchTemplate:
    "Extreme close-up texture of hand-applied mosaic tilework, square crop, filling the entire frame. " +
    "{{SWATCH_VARIATION}}. The small tessera tiles and the grout lines between them are clearly visible. [STYLE]",
  lifestyle: {
    prompt:
      "A mosaic-tile planter in a sunlit Sevillian courtyard fountain area, holding a young orange tree, the mosaic catching the light. " +
      "Andalusian tiled walls and a glimpse of a stone fountain in the background. Soft afternoon Mediterranean light. [STYLE]",
    alt: "Mosaic tile planter with orange tree in a Sevillian courtyard.",
  },
  variants: [
    {
      color: "Andalusian Cobalt",
      baseVariation: "Mosaic tilework of small deep cobalt-blue and white tessera tiles arranged in a Moorish interlace pattern, dark grout lines between.",
      swatchVariation: "deep cobalt-blue and white tessera in Moorish interlace with dark grout",
      heroAlt: "Mosaic Tile Planter in Andalusian Cobalt.",
      detailAlt: "Central body of Andalusian Cobalt planter showing mosaic interlace.",
      swatchAlt: "Andalusian Cobalt mosaic swatch.",
    },
    {
      color: "Moorish Saffron",
      baseVariation: "Mosaic tilework of small saffron-yellow, cream, and cobalt tessera tiles arranged in repeating eight-point stars with cream grout.",
      swatchVariation: "saffron-yellow, cream, and cobalt tessera in eight-point stars with cream grout",
      heroAlt: "Mosaic Tile Planter in Moorish Saffron.",
      detailAlt: "Central body of Moorish Saffron planter showing star mosaic.",
      swatchAlt: "Moorish Saffron mosaic swatch.",
    },
    {
      color: "Granada Crimson",
      baseVariation: "Mosaic tilework of small crimson-red and warm terracotta tessera tiles arranged in radiating diamond bands with dark grout.",
      swatchVariation: "crimson-red and terracotta tessera in radiating diamond bands with dark grout",
      heroAlt: "Mosaic Tile Planter in Granada Crimson.",
      detailAlt: "Central body of Granada Crimson planter showing diamond mosaic.",
      swatchAlt: "Granada Crimson mosaic swatch.",
    },
  ],
};

const CMP_BUNDLE: ImageBundle = {
  basePrompt:
    "A modern ceramic cylinder planter, approximately 25cm tall and 22cm in diameter, perfectly cylindrical with a clean unornamented rim, " +
    "standing on a warm stucco-white plaster surface. Slip-cast stoneware with a matte finish. " +
    "{{VIEW}} {{FINISH}} [STYLE]",
  variationKey: "FINISH",
  views: {
    hero: "Three-quarter front view, slightly above eye level, the cylindrical silhouette clean and minimal.",
    detail: "Close eye-level view of the upper rim and shoulder, the matte finish texture clearly visible.",
  },
  swatchTemplate:
    "Extreme close-up texture of {{SWATCH_VARIATION}} matte-finished stoneware, square crop, filling the entire frame. [STYLE]",
  lifestyle: {
    prompt:
      "A modern cylinder planter on a sunlit Catalonian terrace beside a low concrete bench, holding a tall sansevieria. " +
      "A clean architectural background of pale render and steel-framed glass. Crisp afternoon Mediterranean light. [STYLE]",
    alt: "Modern cylinder planter with sansevieria on a Catalonian architectural terrace.",
  },
  variants: [
    {
      color: "Matte Bone",
      baseVariation: "Matte bone-white finish across the body, the surface a soft chalk-like matte with subtle warm undertones.",
      swatchVariation: "matte bone-white finish with subtle warm undertones",
      heroAlt: "Cylinder Modern Planter in Matte Bone finish.",
      detailAlt: "Upper rim and shoulder of Matte Bone planter.",
      swatchAlt: "Matte Bone finish swatch.",
    },
    {
      color: "Matte Pebble",
      baseVariation: "Matte pebble-grey finish across the body, the surface a soft chalk-like matte with faint blue undertones.",
      swatchVariation: "matte pebble-grey finish with faint blue undertones",
      heroAlt: "Cylinder Modern Planter in Matte Pebble finish.",
      detailAlt: "Upper rim and shoulder of Matte Pebble planter.",
      swatchAlt: "Matte Pebble finish swatch.",
    },
    {
      color: "Matte Charcoal",
      baseVariation: "Matte charcoal-black finish across the body, the surface a deep chalk-like matte with faint warm undertones near the rim.",
      swatchVariation: "matte charcoal-black finish with faint warm rim undertones",
      heroAlt: "Cylinder Modern Planter in Matte Charcoal finish.",
      detailAlt: "Upper rim and shoulder of Matte Charcoal planter.",
      swatchAlt: "Matte Charcoal finish swatch.",
    },
  ],
};

const RST_BUNDLE: ImageBundle = {
  basePrompt:
    "A long rectangular ceramic trough planter, approximately 70cm long, 25cm wide, and 22cm tall, with rough hand-built walls evoking carved stone, " +
    "sitting on a warm stucco-white plaster surface. {{VIEW}} {{FINISH}} [STYLE]",
  variationKey: "FINISH",
  views: {
    hero: "Three-quarter front view, slightly above eye level, the long rectangular profile and rough stone-like walls visible.",
    detail: "Close eye-level view of one corner, the textural wall and rim in sharp focus.",
  },
  swatchTemplate:
    "Extreme close-up texture of {{SWATCH_VARIATION}} stone-like ceramic surface, square crop, filling the entire frame. " +
    "The chipped and irregular surface variation is visible. [STYLE]",
  lifestyle: {
    prompt:
      "A long rustic stone trough on a sunlit Provençal stone terrace, brimming with lavender and trailing rosemary. " +
      "Old stone walls and a glimpse of distant fields beyond. Soft afternoon Mediterranean light. [STYLE]",
    alt: "Long rustic stone trough with lavender and rosemary on a Provençal terrace.",
  },
  variants: [
    {
      color: "Limestone Cream",
      baseVariation: "Pale limestone-cream finish across the body, with subtle warm shadow in the chipped surface and darker undertones in the recesses.",
      swatchVariation: "pale limestone-cream finish with warm shadows in chipped surface",
      heroAlt: "Rustic Stone Trough in Limestone Cream finish.",
      detailAlt: "Corner of Limestone Cream trough showing rough wall and rim.",
      swatchAlt: "Limestone Cream finish swatch.",
    },
    {
      color: "Granite Grey",
      baseVariation: "Deep granite-grey finish with darker speckles and faint mica-like glints across the rough surface.",
      swatchVariation: "deep granite-grey finish with darker speckles and mica glints",
      heroAlt: "Rustic Stone Trough in Granite Grey finish.",
      detailAlt: "Corner of Granite Grey trough showing rough wall and rim.",
      swatchAlt: "Granite Grey finish swatch.",
    },
    {
      color: "Sandstone Tan",
      baseVariation: "Warm sandstone-tan finish with subtle horizontal banding suggesting sedimentary stone strata, the rim slightly darker.",
      swatchVariation: "warm sandstone-tan with horizontal banding suggesting strata",
      heroAlt: "Rustic Stone Trough in Sandstone Tan finish.",
      detailAlt: "Corner of Sandstone Tan trough showing rough wall and rim.",
      swatchAlt: "Sandstone Tan finish swatch.",
    },
  ],
};

const BFV_BUNDLE: ImageBundle = {
  basePrompt:
    "A bulb-forcing vase — a small narrow-necked ceramic vessel about 15cm tall, designed to suspend a flower bulb above water with its roots dangling into the bulb's neck below, " +
    "sitting on a warm stucco-white plaster surface. Slip-cast porcelain with a glossy glaze. " +
    "{{VIEW}} {{GLAZE}} [STYLE]",
  variationKey: "GLAZE",
  views: {
    hero: "Three-quarter front view, slightly above eye level, the narrow neck and bulb-shaped lower chamber clearly visible.",
    detail: "Eye-level side profile, the silhouette sharp against the plaster background, the curved transition from chamber to neck visible.",
  },
  swatchTemplate:
    "Extreme close-up texture of {{SWATCH_VARIATION}} glossy-glazed porcelain, square crop, filling the entire frame. [STYLE]",
  lifestyle: {
    prompt:
      "A trio of bulb-forcing vases on a sunlit Athens windowsill, each holding a hyacinth bulb with white roots descending into clear water inside the lower chamber, " +
      "fragrant blue blooms reaching up. A worn copy of a botanical book lies open nearby. Soft morning Mediterranean light. [STYLE]",
    alt: "Trio of bulb-forcing vases with blooming hyacinths on an Athens windowsill.",
  },
  variants: [
    {
      color: "Hyacinth Blue",
      baseVariation: "Glossy hyacinth-blue glaze across the body with subtle lighter highlights along the neck's curve.",
      swatchVariation: "glossy hyacinth-blue glaze with lighter highlights",
      heroAlt: "Bulb Forcing Vase in Hyacinth Blue glaze.",
      detailAlt: "Side profile of Hyacinth Blue bulb-forcing vase.",
      swatchAlt: "Hyacinth Blue glaze swatch.",
    },
    {
      color: "Crocus Cream",
      baseVariation: "Glossy crocus-cream glaze across the body with faint warm undertones where the glaze pools at the bulb chamber's lowest curve.",
      swatchVariation: "glossy crocus-cream glaze with warm pooling at the base",
      heroAlt: "Bulb Forcing Vase in Crocus Cream glaze.",
      detailAlt: "Side profile of Crocus Cream bulb-forcing vase.",
      swatchAlt: "Crocus Cream glaze swatch.",
    },
    {
      color: "Daffodil Yellow",
      baseVariation: "Glossy daffodil-yellow glaze across the body, the surface bright and cheerful with subtle darker amber pooling at the base.",
      swatchVariation: "glossy daffodil-yellow glaze with amber pooling at the base",
      heroAlt: "Bulb Forcing Vase in Daffodil Yellow glaze.",
      detailAlt: "Side profile of Daffodil Yellow bulb-forcing vase.",
      swatchAlt: "Daffodil Yellow glaze swatch.",
    },
  ],
};

const CXB_BUNDLE: ImageBundle = {
  basePrompt:
    "A shallow wide ceramic cactus bowl, approximately 24cm in diameter and 8cm tall, with a low gently curved wall, " +
    "sitting on a warm stucco-white plaster surface. Hand-thrown stoneware with a matte glaze. " +
    "{{VIEW}} {{GLAZE}} [STYLE]",
  variationKey: "GLAZE",
  views: {
    hero: "Three-quarter front view, slightly above eye level, the wide low profile clearly visible.",
    detail: "Directly top-down view, the open bowl filling most of the frame, the inner well visible.",
  },
  swatchTemplate:
    "Extreme close-up texture of {{SWATCH_VARIATION}} matte-glazed stoneware, square crop, filling the entire frame. [STYLE]",
  lifestyle: {
    prompt:
      "A cactus bowl on a sunlit Almerian terrace holding a small arrangement of golden barrel cacti and a sprinkling of pale gravel. " +
      "Dry stone walls and a glimpse of arid hills beyond. Crisp afternoon Mediterranean light. [STYLE]",
    alt: "Cactus bowl with barrel cacti arrangement on a sunlit Almerian terrace.",
  },
  variants: [
    {
      color: "Desert Rose",
      baseVariation: "Soft desert-rose matte glaze across the body with subtle dusty undertones and a slightly darker rim where the glaze gathers.",
      swatchVariation: "soft desert-rose matte glaze with dusty undertones",
      heroAlt: "Cactus Bowl in Desert Rose glaze.",
      detailAlt: "Top view of Desert Rose cactus bowl showing inner well.",
      swatchAlt: "Desert Rose glaze swatch.",
    },
    {
      color: "Cactus Pad",
      baseVariation: "Muted cactus-pad green matte glaze with darker pooling at the base of the well and subtle blue undertones at the rim.",
      swatchVariation: "muted cactus-pad green matte glaze with darker pooling",
      heroAlt: "Cactus Bowl in Cactus Pad glaze.",
      detailAlt: "Top view of Cactus Pad bowl showing inner well.",
      swatchAlt: "Cactus Pad glaze swatch.",
    },
    {
      color: "Sun Sand",
      baseVariation: "Warm sun-sand beige matte glaze with subtle golden undertones and tiny cream speckles across the surface.",
      swatchVariation: "warm sun-sand beige matte glaze with golden undertones and cream speckles",
      heroAlt: "Cactus Bowl in Sun Sand glaze.",
      detailAlt: "Top view of Sun Sand cactus bowl showing inner well.",
      swatchAlt: "Sun Sand glaze swatch.",
    },
  ],
};

const SGP_BUNDLE: ImageBundle = {
  basePrompt:
    "A ceramic garden planter with sgraffito carving — patterns scratched through an outer slip layer to reveal the contrasting clay body — approximately 30cm tall with a slightly tapered profile, " +
    "sitting on a warm stucco-white plaster surface. {{VIEW}} {{DECORATION}} [STYLE]",
  variationKey: "DECORATION",
  views: {
    hero: "Three-quarter front view, slightly above eye level, the carved pattern reading clearly across the body.",
    detail: "Close oblique view of the central body, the carved pattern occupying most of the frame in sharp focus.",
  },
  swatchTemplate:
    "Extreme close-up texture of carved sgraffito ceramic surface, square crop, filling the entire frame. " +
    "{{SWATCH_VARIATION}}. The scratched lines and slip-layer contrast are clearly visible. [STYLE]",
  lifestyle: {
    prompt:
      "A sgraffito garden planter on a sunlit Mykonos terrace, holding a small fig tree, the carved pattern catching the side light. " +
      "Whitewashed walls and a glimpse of bright Aegean blue beyond. Soft afternoon Mediterranean light. [STYLE]",
    alt: "Sgraffito-carved garden planter with fig tree on a sunlit Mykonos terrace.",
  },
  variants: [
    {
      color: "Olive Slip",
      baseVariation: "Outer slip layer is a deep olive-green; the carved pattern reveals warm buff clay underneath, with motifs of leafy branches wrapping the body.",
      swatchVariation: "deep olive-green slip carved to buff clay in leafy branch motifs",
      heroAlt: "Sgraffito Garden Planter in Olive Slip — green slip with leaf pattern.",
      detailAlt: "Close view of Olive Slip planter showing leafy branches.",
      swatchAlt: "Olive Slip sgraffito swatch.",
    },
    {
      color: "Cobalt Slip",
      baseVariation: "Outer slip layer is a deep cobalt-blue; the carved pattern reveals pale cream clay underneath, with motifs of cresting wave curves and small dots horizontally banded.",
      swatchVariation: "deep cobalt-blue slip carved to cream clay in cresting wave curves",
      heroAlt: "Sgraffito Garden Planter in Cobalt Slip — blue slip with wave pattern.",
      detailAlt: "Close view of Cobalt Slip planter showing wave curves.",
      swatchAlt: "Cobalt Slip sgraffito swatch.",
    },
    {
      color: "Saffron Slip",
      baseVariation: "Outer slip layer is a warm saffron-yellow; the carved pattern reveals darker terracotta clay underneath, with motifs of radiating sunrays and dots arranged in vertical panels.",
      swatchVariation: "warm saffron-yellow slip carved to terracotta in radiating sunray panels",
      heroAlt: "Sgraffito Garden Planter in Saffron Slip — yellow slip with sunray pattern.",
      detailAlt: "Close view of Saffron Slip planter showing sunrays.",
      swatchAlt: "Saffron Slip sgraffito swatch.",
    },
  ],
};

const GMC_BUNDLE: ImageBundle = {
  basePrompt:
    "A modern ceramic cube planter with sharp edges and perfectly square proportions, approximately 25cm on each side, " +
    "sitting on a warm stucco-white plaster surface. Slip-cast stoneware with a high-gloss glaze. " +
    "{{VIEW}} {{GLAZE}} [STYLE]",
  variationKey: "GLAZE",
  views: {
    hero: "Three-quarter front view, slightly above eye level, two faces and the top edge visible, the gloss catching the light.",
    detail: "Close eye-level view of one corner, the sharp edge and gloss reflection in sharp focus.",
  },
  swatchTemplate:
    "Extreme close-up texture of {{SWATCH_VARIATION}} high-gloss glaze, square crop, filling the entire frame. " +
    "The mirror-like reflection of the light source is visible. [STYLE]",
  lifestyle: {
    prompt:
      "A glossy cube planter on a sunlit Milanese loft terrace beside a sleek metal lounge chair, holding a tall fiddle-leaf fig. " +
      "Crisp architectural lines and a glimpse of the city beyond. Afternoon Mediterranean light. [STYLE]",
    alt: "Glossy modern cube planter with fiddle-leaf fig on a Milanese loft terrace.",
  },
  variants: [
    {
      color: "High Gloss Black",
      baseVariation: "Deep high-gloss black glaze across all faces, the surface a near-mirror finish with crisp reflections of the studio light.",
      swatchVariation: "deep mirror-gloss black glaze",
      heroAlt: "Glossy Modern Cube in High Gloss Black glaze.",
      detailAlt: "Corner of High Gloss Black cube planter showing sharp edge.",
      swatchAlt: "High Gloss Black glaze swatch.",
    },
    {
      color: "High Gloss White",
      baseVariation: "Crisp high-gloss white glaze across all faces, the surface a clean mirror finish with bright reflections.",
      swatchVariation: "crisp mirror-gloss white glaze",
      heroAlt: "Glossy Modern Cube in High Gloss White glaze.",
      detailAlt: "Corner of High Gloss White cube planter showing sharp edge.",
      swatchAlt: "High Gloss White glaze swatch.",
    },
    {
      color: "High Gloss Coral",
      baseVariation: "Bright high-gloss coral glaze across all faces, the surface a vivid mirror finish with warm reflections.",
      swatchVariation: "bright mirror-gloss coral glaze",
      heroAlt: "Glossy Modern Cube in High Gloss Coral glaze.",
      detailAlt: "Corner of High Gloss Coral cube planter showing sharp edge.",
      swatchAlt: "High Gloss Coral glaze swatch.",
    },
  ],
};

const EGP_BUNDLE: ImageBundle = {
  basePrompt:
    "A small egg-shaped indoor planter, approximately 14cm tall with a softly tapered top opening and a self-stable rounded base, " +
    "sitting upright on a warm stucco-white plaster surface. Slip-cast porcelain with a soft satin glaze. " +
    "{{VIEW}} {{GLAZE}} [STYLE]",
  variationKey: "GLAZE",
  views: {
    hero: "Three-quarter front view, slightly above eye level, the egg silhouette and tapered opening clearly visible.",
    detail: "Eye-level side profile, the egg-shaped silhouette sharp against the plaster background.",
  },
  swatchTemplate:
    "Extreme close-up texture of {{SWATCH_VARIATION}} satin-glazed porcelain, square crop, filling the entire frame. [STYLE]",
  lifestyle: {
    prompt:
      "A trio of egg-shaped indoor planters on a sunlit Neapolitan windowsill, each holding a single small succulent. " +
      "A glimpse of pastel-pink and ochre buildings across a narrow street beyond. Soft morning Mediterranean light. [STYLE]",
    alt: "Trio of egg-shaped indoor planters with succulents on a Neapolitan windowsill.",
  },
  variants: [
    {
      color: "Robin Egg",
      baseVariation: "Soft robin-egg blue satin glaze across the body, with subtle darker pooling around the tapered opening.",
      swatchVariation: "soft robin-egg blue satin glaze with darker pooling at the opening",
      heroAlt: "Egg Cup Indoor Planter in Robin Egg glaze.",
      detailAlt: "Side profile of Robin Egg planter showing egg silhouette.",
      swatchAlt: "Robin Egg glaze swatch.",
    },
    {
      color: "Clay Egg",
      baseVariation: "Warm clay-terracotta satin glaze across the body with cream undertones near the opening and amber pooling at the base.",
      swatchVariation: "warm clay-terracotta satin glaze with cream undertones",
      heroAlt: "Egg Cup Indoor Planter in Clay Egg glaze.",
      detailAlt: "Side profile of Clay Egg planter showing egg silhouette.",
      swatchAlt: "Clay Egg glaze swatch.",
    },
    {
      color: "Cream Egg",
      baseVariation: "Soft cream satin glaze across the body with faint ivory undertones and a slightly darker rim where the glaze gathers.",
      swatchVariation: "soft cream satin glaze with faint ivory undertones",
      heroAlt: "Egg Cup Indoor Planter in Cream Egg glaze.",
      detailAlt: "Side profile of Cream Egg planter showing egg silhouette.",
      swatchAlt: "Cream Egg glaze swatch.",
    },
  ],
};

const PRODUCTS: ProductDef[] = [
  {
    name: "Classic Terracotta Pot",
    attributes: {
      material:        text("Terracotta"),
      technique:       text("Wheel-thrown unglazed"),
      origin_region:   text("Tuscany, Italy"),
      indoor_outdoor:  text("Both"),
      drainage_hole:   bool(true),
      includes_saucer: bool(false),
      frost_resistant: bool(true),
      handmade:        bool(true),
    },
    variants: [
      { skuSuffix: "NTC-M", price: 24.00, attributes: { color: text("Natural Terracotta"), size: text("Medium"), height_cm: num(22), diameter_cm: num(22), capacity_l: num(5),  weight_g: num(2200) } },
      { skuSuffix: "NTC-L", price: 38.00, attributes: { color: text("Natural Terracotta"), size: text("Large"),  height_cm: num(28), diameter_cm: num(30), capacity_l: num(10), weight_g: num(3800) } },
      { skuSuffix: "SBL-M", price: 26.00, attributes: { color: text("Sun-Bleached"),       size: text("Medium"), height_cm: num(22), diameter_cm: num(22), capacity_l: num(5),  weight_g: num(2200) } },
      { skuSuffix: "SBL-L", price: 40.00, attributes: { color: text("Sun-Bleached"),       size: text("Large"),  height_cm: num(28), diameter_cm: num(30), capacity_l: num(10), weight_g: num(3800) } },
      { skuSuffix: "SMP-M", price: 28.00, attributes: { color: text("Smoked Patina"),      size: text("Medium"), height_cm: num(22), diameter_cm: num(22), capacity_l: num(5),  weight_g: num(2200) } },
      { skuSuffix: "SMP-L", price: 42.00, attributes: { color: text("Smoked Patina"),      size: text("Large"),  height_cm: num(28), diameter_cm: num(30), capacity_l: num(10), weight_g: num(3800) } },
    ],
    imageBundle: CTP_BUNDLE,
  },
  {
    name: "Tall Olive Tree Planter",
    attributes: {
      material:        text("Earthenware"),
      technique:       text("Hand-built paddled"),
      origin_region:   text("Andalusia, Spain"),
      indoor_outdoor:  text("Outdoor"),
      drainage_hole:   bool(true),
      includes_saucer: bool(false),
      frost_resistant: bool(true),
      handmade:        bool(true),
    },
    variants: [
      { skuSuffix: "VRB-S", price: 220.00, attributes: { color: text("Verdigris Bronze"),  size: text("Standard"), height_cm: num(80),  diameter_cm: num(50), capacity_l: num(60),  weight_g: num(22000) } },
      { skuSuffix: "VRB-X", price: 340.00, attributes: { color: text("Verdigris Bronze"),  size: text("XL"),       height_cm: num(110), diameter_cm: num(60), capacity_l: num(110), weight_g: num(34000) } },
      { skuSuffix: "WST-S", price: 220.00, attributes: { color: text("Weathered Stone"),   size: text("Standard"), height_cm: num(80),  diameter_cm: num(50), capacity_l: num(60),  weight_g: num(22000) } },
      { skuSuffix: "WST-X", price: 340.00, attributes: { color: text("Weathered Stone"),   size: text("XL"),       height_cm: num(110), diameter_cm: num(60), capacity_l: num(110), weight_g: num(34000) } },
      { skuSuffix: "BUM-S", price: 220.00, attributes: { color: text("Burnt Umber"),       size: text("Standard"), height_cm: num(80),  diameter_cm: num(50), capacity_l: num(60),  weight_g: num(22000) } },
      { skuSuffix: "BUM-X", price: 340.00, attributes: { color: text("Burnt Umber"),       size: text("XL"),       height_cm: num(110), diameter_cm: num(60), capacity_l: num(110), weight_g: num(34000) } },
    ],
    imageBundle: TOP_BUNDLE,
  },
  {
    name: "Strawberry Pot",
    attributes: {
      material:        text("Earthenware"),
      technique:       text("Hand-thrown pinched pockets"),
      origin_region:   text("Provence, France"),
      indoor_outdoor:  text("Outdoor"),
      drainage_hole:   bool(true),
      includes_saucer: bool(false),
      frost_resistant: bool(false),
      handmade:        bool(true),
    },
    variants: [
      { skuSuffix: "PVL-S", price: 68.00, attributes: { color: text("Provence Lavender"), size: text("Standard"), height_cm: num(35), diameter_cm: num(22), capacity_l: num(8),  weight_g: num(3200) } },
      { skuSuffix: "PVL-L", price: 92.00, attributes: { color: text("Provence Lavender"), size: text("Large"),    height_cm: num(48), diameter_cm: num(28), capacity_l: num(14), weight_g: num(4800) } },
      { skuSuffix: "WHC-S", price: 68.00, attributes: { color: text("Wheat Cream"),       size: text("Standard"), height_cm: num(35), diameter_cm: num(22), capacity_l: num(8),  weight_g: num(3200) } },
      { skuSuffix: "WHC-L", price: 92.00, attributes: { color: text("Wheat Cream"),       size: text("Large"),    height_cm: num(48), diameter_cm: num(28), capacity_l: num(14), weight_g: num(4800) } },
      { skuSuffix: "GGN-S", price: 72.00, attributes: { color: text("Garden Green"),      size: text("Standard"), height_cm: num(35), diameter_cm: num(22), capacity_l: num(8),  weight_g: num(3200) } },
      { skuSuffix: "GGN-L", price: 96.00, attributes: { color: text("Garden Green"),      size: text("Large"),    height_cm: num(48), diameter_cm: num(28), capacity_l: num(14), weight_g: num(4800) } },
    ],
    imageBundle: STP_BUNDLE,
  },
  {
    name: "Herb Wall Planter",
    attributes: {
      material:        text("Stoneware"),
      technique:       text("Hand-thrown wall-mount"),
      origin_region:   text("Crete, Greece"),
      indoor_outdoor:  text("Both"),
      drainage_hole:   bool(true),
      includes_saucer: bool(false),
      frost_resistant: bool(true),
      handmade:        bool(true),
    },
    variants: [
      { skuSuffix: "AGW-S", price: 38.00, attributes: { color: text("Aegean White"),  size: text("Small"), height_cm: num(14), diameter_cm: num(18), capacity_l: num(2),   weight_g: num(900) } },
      { skuSuffix: "AGW-L", price: 54.00, attributes: { color: text("Aegean White"),  size: text("Large"), height_cm: num(18), diameter_cm: num(28), capacity_l: num(4),   weight_g: num(1500) } },
      { skuSuffix: "CYG-S", price: 38.00, attributes: { color: text("Cypress Green"), size: text("Small"), height_cm: num(14), diameter_cm: num(18), capacity_l: num(2),   weight_g: num(900) } },
      { skuSuffix: "CYG-L", price: 54.00, attributes: { color: text("Cypress Green"), size: text("Large"), height_cm: num(18), diameter_cm: num(28), capacity_l: num(4),   weight_g: num(1500) } },
      { skuSuffix: "SNG-S", price: 40.00, attributes: { color: text("Sand Gold"),     size: text("Small"), height_cm: num(14), diameter_cm: num(18), capacity_l: num(2),   weight_g: num(900) } },
      { skuSuffix: "SNG-L", price: 56.00, attributes: { color: text("Sand Gold"),     size: text("Large"), height_cm: num(14), diameter_cm: num(28), capacity_l: num(4),   weight_g: num(1500) } },
    ],
    imageBundle: HWP_BUNDLE,
  },
  {
    name: "Hand-Painted Azulejo Planter",
    attributes: {
      material:        text("Earthenware"),
      technique:       text("Tin-glazed hand-painted"),
      origin_region:   text("Lisbon, Portugal"),
      indoor_outdoor:  text("Both"),
      drainage_hole:   bool(true),
      includes_saucer: bool(true),
      frost_resistant: bool(false),
      handmade:        bool(true),
    },
    variants: [
      { skuSuffix: "LBB-S", price: 84.00,  attributes: { color: text("Lisbon Blue"),   size: text("Standard"), height_cm: num(25), diameter_cm: num(24), capacity_l: num(7),  weight_g: num(2600) } },
      { skuSuffix: "LBB-L", price: 118.00, attributes: { color: text("Lisbon Blue"),   size: text("Large"),    height_cm: num(32), diameter_cm: num(30), capacity_l: num(12), weight_g: num(3700) } },
      { skuSuffix: "STY-S", price: 84.00,  attributes: { color: text("Sintra Yellow"), size: text("Standard"), height_cm: num(25), diameter_cm: num(24), capacity_l: num(7),  weight_g: num(2600) } },
      { skuSuffix: "STY-L", price: 118.00, attributes: { color: text("Sintra Yellow"), size: text("Large"),    height_cm: num(32), diameter_cm: num(30), capacity_l: num(12), weight_g: num(3700) } },
      { skuSuffix: "PTG-S", price: 88.00,  attributes: { color: text("Porto Green"),   size: text("Standard"), height_cm: num(25), diameter_cm: num(24), capacity_l: num(7),  weight_g: num(2600) } },
      { skuSuffix: "PTG-L", price: 124.00, attributes: { color: text("Porto Green"),   size: text("Large"),    height_cm: num(32), diameter_cm: num(30), capacity_l: num(12), weight_g: num(3700) } },
    ],
    imageBundle: HAP_BUNDLE,
  },
  {
    name: "Window Box Planter",
    attributes: {
      material:        text("Earthenware"),
      technique:       text("Slab-built glossy-glazed"),
      origin_region:   text("Ravello, Italy"),
      indoor_outdoor:  text("Outdoor"),
      drainage_hole:   bool(true),
      includes_saucer: bool(false),
      frost_resistant: bool(false),
      handmade:        bool(true),
    },
    variants: [
      { skuSuffix: "AML-S", price: 64.00, attributes: { color: text("Amalfi Lemon"), size: text("Standard"), height_cm: num(18), diameter_cm: num(60), capacity_l: num(10), weight_g: num(3400) } },
      { skuSuffix: "AML-L", price: 88.00, attributes: { color: text("Amalfi Lemon"), size: text("Long"),     height_cm: num(18), diameter_cm: num(90), capacity_l: num(16), weight_g: num(5200) } },
      { skuSuffix: "CSB-S", price: 64.00, attributes: { color: text("Coastal Blue"), size: text("Standard"), height_cm: num(18), diameter_cm: num(60), capacity_l: num(10), weight_g: num(3400) } },
      { skuSuffix: "CSB-L", price: 88.00, attributes: { color: text("Coastal Blue"), size: text("Long"),     height_cm: num(18), diameter_cm: num(90), capacity_l: num(16), weight_g: num(5200) } },
      { skuSuffix: "OBK-S", price: 66.00, attributes: { color: text("Olive Black"),  size: text("Standard"), height_cm: num(18), diameter_cm: num(60), capacity_l: num(10), weight_g: num(3400) } },
      { skuSuffix: "OBK-L", price: 92.00, attributes: { color: text("Olive Black"),  size: text("Long"),     height_cm: num(18), diameter_cm: num(90), capacity_l: num(16), weight_g: num(5200) } },
    ],
    imageBundle: WBP_BUNDLE,
  },
  {
    name: "Bonsai Display Tray",
    attributes: {
      material:        text("Stoneware"),
      technique:       text("Hand-built footed"),
      origin_region:   text("Marrakesh, Morocco"),
      indoor_outdoor:  text("Indoor"),
      drainage_hole:   bool(true),
      includes_saucer: bool(false),
      frost_resistant: bool(false),
      handmade:        bool(true),
    },
    variants: [
      { skuSuffix: "SDB-S", price: 48.00, attributes: { color: text("Sand Beige"),     size: text("Small"),  height_cm: num(4), diameter_cm: num(24), capacity_l: num(1.5), weight_g: num(900) } },
      { skuSuffix: "SDB-M", price: 64.00, attributes: { color: text("Sand Beige"),     size: text("Medium"), height_cm: num(4), diameter_cm: num(34), capacity_l: num(3),   weight_g: num(1400) } },
      { skuSuffix: "CHS-S", price: 48.00, attributes: { color: text("Charcoal Slate"), size: text("Small"),  height_cm: num(4), diameter_cm: num(24), capacity_l: num(1.5), weight_g: num(900) } },
      { skuSuffix: "CHS-M", price: 64.00, attributes: { color: text("Charcoal Slate"), size: text("Medium"), height_cm: num(4), diameter_cm: num(34), capacity_l: num(3),   weight_g: num(1400) } },
      { skuSuffix: "TEG-S", price: 50.00, attributes: { color: text("Tea Green"),      size: text("Small"),  height_cm: num(4), diameter_cm: num(24), capacity_l: num(1.5), weight_g: num(900) } },
      { skuSuffix: "TEG-M", price: 66.00, attributes: { color: text("Tea Green"),      size: text("Medium"), height_cm: num(4), diameter_cm: num(34), capacity_l: num(3),   weight_g: num(1400) } },
    ],
    imageBundle: BDT_BUNDLE,
  },
  {
    name: "Italian Citrus Pot",
    attributes: {
      material:        text("Earthenware"),
      technique:       text("Hand-cast relief"),
      origin_region:   text("Florence, Italy"),
      indoor_outdoor:  text("Outdoor"),
      drainage_hole:   bool(true),
      includes_saucer: bool(false),
      frost_resistant: bool(true),
      handmade:        bool(true),
    },
    variants: [
      { skuSuffix: "RNC-S", price: 148.00, attributes: { color: text("Renaissance Cream"), size: text("Standard"),    height_cm: num(45), diameter_cm: num(38), capacity_l: num(28), weight_g: num(9000) } },
      { skuSuffix: "RNC-E", price: 220.00, attributes: { color: text("Renaissance Cream"), size: text("Estate"),      height_cm: num(60), diameter_cm: num(50), capacity_l: num(55), weight_g: num(14000) } },
      { skuSuffix: "AGP-S", price: 156.00, attributes: { color: text("Aged Patina"),       size: text("Standard"),    height_cm: num(45), diameter_cm: num(38), capacity_l: num(28), weight_g: num(9000) } },
      { skuSuffix: "AGP-E", price: 230.00, attributes: { color: text("Aged Patina"),       size: text("Estate"),      height_cm: num(60), diameter_cm: num(50), capacity_l: num(55), weight_g: num(14000) } },
      { skuSuffix: "BTS-S", price: 152.00, attributes: { color: text("Botanical Sage"),    size: text("Standard"),    height_cm: num(45), diameter_cm: num(38), capacity_l: num(28), weight_g: num(9000) } },
      { skuSuffix: "BTS-E", price: 226.00, attributes: { color: text("Botanical Sage"),    size: text("Estate"),      height_cm: num(60), diameter_cm: num(50), capacity_l: num(55), weight_g: num(14000) } },
    ],
    imageBundle: ICP_BUNDLE,
  },
  {
    name: "Glazed Rolled Rim Pot",
    attributes: {
      material:        text("Stoneware"),
      technique:       text("Wheel-thrown reactive-glazed"),
      origin_region:   text("Sicily, Italy"),
      indoor_outdoor:  text("Both"),
      drainage_hole:   bool(true),
      includes_saucer: bool(true),
      frost_resistant: bool(true),
      handmade:        bool(true),
    },
    variants: [
      { skuSuffix: "ETB-T", price: 72.00,  attributes: { color: text("Etna Black"),      size: text("Tabletop"), height_cm: num(22), diameter_cm: num(22), capacity_l: num(5),  weight_g: num(2200) } },
      { skuSuffix: "ETB-F", price: 124.00, attributes: { color: text("Etna Black"),      size: text("Floor"),    height_cm: num(38), diameter_cm: num(36), capacity_l: num(20), weight_g: num(5800) } },
      { skuSuffix: "SPG-T", price: 72.00,  attributes: { color: text("Sea Pebble Grey"), size: text("Tabletop"), height_cm: num(22), diameter_cm: num(22), capacity_l: num(5),  weight_g: num(2200) } },
      { skuSuffix: "SPG-F", price: 124.00, attributes: { color: text("Sea Pebble Grey"), size: text("Floor"),    height_cm: num(38), diameter_cm: num(36), capacity_l: num(20), weight_g: num(5800) } },
      { skuSuffix: "LMC-T", price: 74.00,  attributes: { color: text("Lemon Cream"),     size: text("Tabletop"), height_cm: num(22), diameter_cm: num(22), capacity_l: num(5),  weight_g: num(2200) } },
      { skuSuffix: "LMC-F", price: 128.00, attributes: { color: text("Lemon Cream"),     size: text("Floor"),    height_cm: num(38), diameter_cm: num(36), capacity_l: num(20), weight_g: num(5800) } },
    ],
    imageBundle: GRP_BUNDLE,
  },
  {
    name: "Hanging Macrame Planter",
    attributes: {
      material:        text("Earthenware"),
      technique:       text("Hand-thrown perforated rim"),
      origin_region:   text("Granada, Spain"),
      indoor_outdoor:  text("Indoor"),
      drainage_hole:   bool(false),
      includes_saucer: bool(false),
      frost_resistant: bool(false),
      handmade:        bool(true),
    },
    variants: [
      { skuSuffix: "LNW-S", price: 36.00, attributes: { color: text("Linen White"),      size: text("Small"), height_cm: num(11), diameter_cm: num(15), capacity_l: num(1.4), weight_g: num(600) } },
      { skuSuffix: "LNW-L", price: 52.00, attributes: { color: text("Linen White"),      size: text("Large"), height_cm: num(14), diameter_cm: num(22), capacity_l: num(3.2), weight_g: num(1100) } },
      { skuSuffix: "TRW-S", price: 36.00, attributes: { color: text("Terracotta Warm"),  size: text("Small"), height_cm: num(11), diameter_cm: num(15), capacity_l: num(1.4), weight_g: num(600) } },
      { skuSuffix: "TRW-L", price: 52.00, attributes: { color: text("Terracotta Warm"),  size: text("Large"), height_cm: num(14), diameter_cm: num(22), capacity_l: num(3.2), weight_g: num(1100) } },
      { skuSuffix: "IND-S", price: 38.00, attributes: { color: text("Indigo Dye"),       size: text("Small"), height_cm: num(11), diameter_cm: num(15), capacity_l: num(1.4), weight_g: num(600) } },
      { skuSuffix: "IND-L", price: 54.00, attributes: { color: text("Indigo Dye"),       size: text("Large"), height_cm: num(14), diameter_cm: num(22), capacity_l: num(3.2), weight_g: num(1100) } },
    ],
    imageBundle: HMP_BUNDLE,
  },
  {
    name: "Saucer Drip Tray",
    attributes: {
      material:        text("Earthenware"),
      technique:       text("Wheel-thrown matte-glazed"),
      origin_region:   text("Coimbra, Portugal"),
      indoor_outdoor:  text("Both"),
      drainage_hole:   bool(false),
      includes_saucer: bool(false),
      frost_resistant: bool(true),
      handmade:        bool(true),
    },
    variants: [
      { skuSuffix: "BSI-S", price: 18.00, attributes: { color: text("Bisque Ivory"), size: text("Small"),  height_cm: num(3), diameter_cm: num(18), capacity_l: num(0.5), weight_g: num(380) } },
      { skuSuffix: "BSI-M", price: 24.00, attributes: { color: text("Bisque Ivory"), size: text("Medium"), height_cm: num(3), diameter_cm: num(26), capacity_l: num(0.9), weight_g: num(580) } },
      { skuSuffix: "SLG-S", price: 18.00, attributes: { color: text("Slate Grey"),   size: text("Small"),  height_cm: num(3), diameter_cm: num(18), capacity_l: num(0.5), weight_g: num(380) } },
      { skuSuffix: "SLG-M", price: 24.00, attributes: { color: text("Slate Grey"),   size: text("Medium"), height_cm: num(3), diameter_cm: num(26), capacity_l: num(0.9), weight_g: num(580) } },
      { skuSuffix: "MSG-S", price: 18.00, attributes: { color: text("Moss Green"),   size: text("Small"),  height_cm: num(3), diameter_cm: num(18), capacity_l: num(0.5), weight_g: num(380) } },
      { skuSuffix: "MSG-M", price: 24.00, attributes: { color: text("Moss Green"),   size: text("Medium"), height_cm: num(3), diameter_cm: num(26), capacity_l: num(0.9), weight_g: num(580) } },
    ],
    imageBundle: SDT_BUNDLE,
  },
  {
    name: "Footed Garden Urn",
    attributes: {
      material:        text("Earthenware"),
      technique:       text("Cast classical relief"),
      origin_region:   text("Rome, Italy"),
      indoor_outdoor:  text("Outdoor"),
      drainage_hole:   bool(true),
      includes_saucer: bool(false),
      frost_resistant: bool(true),
      handmade:        bool(true),
    },
    variants: [
      { skuSuffix: "MBW-G", price: 240.00, attributes: { color: text("Marble White"),   size: text("Garden"),       height_cm: num(50), diameter_cm: num(42), capacity_l: num(32), weight_g: num(12000) } },
      { skuSuffix: "MBW-C", price: 360.00, attributes: { color: text("Marble White"),   size: text("Conservatory"), height_cm: num(72), diameter_cm: num(58), capacity_l: num(72), weight_g: num(20000) } },
      { skuSuffix: "BRA-G", price: 260.00, attributes: { color: text("Bronze Antique"), size: text("Garden"),       height_cm: num(50), diameter_cm: num(42), capacity_l: num(32), weight_g: num(12000) } },
      { skuSuffix: "BRA-C", price: 380.00, attributes: { color: text("Bronze Antique"), size: text("Conservatory"), height_cm: num(72), diameter_cm: num(58), capacity_l: num(72), weight_g: num(20000) } },
      { skuSuffix: "GDP-G", price: 250.00, attributes: { color: text("Garden Patina"),  size: text("Garden"),       height_cm: num(50), diameter_cm: num(42), capacity_l: num(32), weight_g: num(12000) } },
      { skuSuffix: "GDP-C", price: 370.00, attributes: { color: text("Garden Patina"),  size: text("Conservatory"), height_cm: num(72), diameter_cm: num(58), capacity_l: num(72), weight_g: num(20000) } },
    ],
    imageBundle: FGU_BUNDLE,
  },
  {
    name: "Mosaic Tile Planter",
    attributes: {
      material:        text("Earthenware"),
      technique:       text("Inlaid mosaic tilework"),
      origin_region:   text("Seville, Spain"),
      indoor_outdoor:  text("Outdoor"),
      drainage_hole:   bool(true),
      includes_saucer: bool(false),
      frost_resistant: bool(false),
      handmade:        bool(true),
    },
    variants: [
      { skuSuffix: "ANC-S", price: 168.00, attributes: { color: text("Andalusian Cobalt"), size: text("Standard"), height_cm: num(28), diameter_cm: num(28), capacity_l: num(11), weight_g: num(4200) } },
      { skuSuffix: "ANC-L", price: 240.00, attributes: { color: text("Andalusian Cobalt"), size: text("Large"),    height_cm: num(38), diameter_cm: num(36), capacity_l: num(22), weight_g: num(6400) } },
      { skuSuffix: "MRS-S", price: 168.00, attributes: { color: text("Moorish Saffron"),   size: text("Standard"), height_cm: num(28), diameter_cm: num(28), capacity_l: num(11), weight_g: num(4200) } },
      { skuSuffix: "MRS-L", price: 240.00, attributes: { color: text("Moorish Saffron"),   size: text("Large"),    height_cm: num(38), diameter_cm: num(36), capacity_l: num(22), weight_g: num(6400) } },
      { skuSuffix: "GRC-S", price: 172.00, attributes: { color: text("Granada Crimson"),   size: text("Standard"), height_cm: num(28), diameter_cm: num(28), capacity_l: num(11), weight_g: num(4200) } },
      { skuSuffix: "GRC-L", price: 246.00, attributes: { color: text("Granada Crimson"),   size: text("Large"),    height_cm: num(38), diameter_cm: num(36), capacity_l: num(22), weight_g: num(6400) } },
    ],
    imageBundle: MTP_BUNDLE,
  },
  {
    name: "Cylinder Modern Planter",
    attributes: {
      material:        text("Stoneware"),
      technique:       text("Slip-cast matte-finished"),
      origin_region:   text("Catalonia, Spain"),
      indoor_outdoor:  text("Indoor"),
      drainage_hole:   bool(true),
      includes_saucer: bool(true),
      frost_resistant: bool(false),
      handmade:        bool(false),
    },
    variants: [
      { skuSuffix: "MBN-S", price: 58.00,  attributes: { color: text("Matte Bone"),     size: text("Small"), height_cm: num(20), diameter_cm: num(18), capacity_l: num(4),  weight_g: num(1800) } },
      { skuSuffix: "MBN-T", price: 88.00,  attributes: { color: text("Matte Bone"),     size: text("Tall"),  height_cm: num(35), diameter_cm: num(22), capacity_l: num(12), weight_g: num(3400) } },
      { skuSuffix: "MPB-S", price: 58.00,  attributes: { color: text("Matte Pebble"),   size: text("Small"), height_cm: num(20), diameter_cm: num(18), capacity_l: num(4),  weight_g: num(1800) } },
      { skuSuffix: "MPB-T", price: 88.00,  attributes: { color: text("Matte Pebble"),   size: text("Tall"),  height_cm: num(35), diameter_cm: num(22), capacity_l: num(12), weight_g: num(3400) } },
      { skuSuffix: "MCH-S", price: 60.00,  attributes: { color: text("Matte Charcoal"), size: text("Small"), height_cm: num(20), diameter_cm: num(18), capacity_l: num(4),  weight_g: num(1800) } },
      { skuSuffix: "MCH-T", price: 92.00,  attributes: { color: text("Matte Charcoal"), size: text("Tall"),  height_cm: num(35), diameter_cm: num(22), capacity_l: num(12), weight_g: num(3400) } },
    ],
    imageBundle: CMP_BUNDLE,
  },
  {
    name: "Rustic Stone Trough",
    attributes: {
      material:        text("Stoneware"),
      technique:       text("Hand-built stone-textured"),
      origin_region:   text("Aix-en-Provence, France"),
      indoor_outdoor:  text("Outdoor"),
      drainage_hole:   bool(true),
      includes_saucer: bool(false),
      frost_resistant: bool(true),
      handmade:        bool(true),
    },
    variants: [
      { skuSuffix: "LSC-S", price: 188.00, attributes: { color: text("Limestone Cream"), size: text("Standard"), height_cm: num(22), diameter_cm: num(70),  capacity_l: num(30), weight_g: num(12000) } },
      { skuSuffix: "LSC-L", price: 260.00, attributes: { color: text("Limestone Cream"), size: text("Long"),     height_cm: num(22), diameter_cm: num(100), capacity_l: num(44), weight_g: num(17000) } },
      { skuSuffix: "GRG-S", price: 192.00, attributes: { color: text("Granite Grey"),    size: text("Standard"), height_cm: num(22), diameter_cm: num(70),  capacity_l: num(30), weight_g: num(12000) } },
      { skuSuffix: "GRG-L", price: 264.00, attributes: { color: text("Granite Grey"),    size: text("Long"),     height_cm: num(22), diameter_cm: num(100), capacity_l: num(44), weight_g: num(17000) } },
      { skuSuffix: "SST-S", price: 188.00, attributes: { color: text("Sandstone Tan"),   size: text("Standard"), height_cm: num(22), diameter_cm: num(70),  capacity_l: num(30), weight_g: num(12000) } },
      { skuSuffix: "SST-L", price: 260.00, attributes: { color: text("Sandstone Tan"),   size: text("Long"),     height_cm: num(22), diameter_cm: num(100), capacity_l: num(44), weight_g: num(17000) } },
    ],
    imageBundle: RST_BUNDLE,
  },
  {
    name: "Bulb Forcing Vase",
    attributes: {
      material:        text("Porcelain"),
      technique:       text("Slip-cast glossy-glazed"),
      origin_region:   text("Athens, Greece"),
      indoor_outdoor:  text("Indoor"),
      drainage_hole:   bool(false),
      includes_saucer: bool(false),
      frost_resistant: bool(false),
      handmade:        bool(false),
    },
    variants: [
      { skuSuffix: "HYB-S", price: 26.00, attributes: { color: text("Hyacinth Blue"),   size: text("Single Bulb"), height_cm: num(15), diameter_cm: num(9),  capacity_l: num(0.4), weight_g: num(280) } },
      { skuSuffix: "HYB-T", price: 64.00, attributes: { color: text("Hyacinth Blue"),   size: text("Triple Bulb"), height_cm: num(15), diameter_cm: num(28), capacity_l: num(1.2), weight_g: num(820) } },
      { skuSuffix: "CRC-S", price: 26.00, attributes: { color: text("Crocus Cream"),    size: text("Single Bulb"), height_cm: num(15), diameter_cm: num(9),  capacity_l: num(0.4), weight_g: num(280) } },
      { skuSuffix: "CRC-T", price: 64.00, attributes: { color: text("Crocus Cream"),    size: text("Triple Bulb"), height_cm: num(15), diameter_cm: num(28), capacity_l: num(1.2), weight_g: num(820) } },
      { skuSuffix: "DFY-S", price: 26.00, attributes: { color: text("Daffodil Yellow"), size: text("Single Bulb"), height_cm: num(15), diameter_cm: num(9),  capacity_l: num(0.4), weight_g: num(280) } },
      { skuSuffix: "DFY-T", price: 64.00, attributes: { color: text("Daffodil Yellow"), size: text("Triple Bulb"), height_cm: num(15), diameter_cm: num(28), capacity_l: num(1.2), weight_g: num(820) } },
    ],
    imageBundle: BFV_BUNDLE,
  },
  {
    name: "Cactus Bowl",
    attributes: {
      material:        text("Stoneware"),
      technique:       text("Hand-thrown matte-glazed"),
      origin_region:   text("Almeria, Spain"),
      indoor_outdoor:  text("Indoor"),
      drainage_hole:   bool(true),
      includes_saucer: bool(true),
      frost_resistant: bool(false),
      handmade:        bool(true),
    },
    variants: [
      { skuSuffix: "DRS-P", price: 38.00, attributes: { color: text("Desert Rose"), size: text("Petite"),   height_cm: num(6), diameter_cm: num(18), capacity_l: num(1.5), weight_g: num(700) } },
      { skuSuffix: "DRS-S", price: 56.00, attributes: { color: text("Desert Rose"), size: text("Standard"), height_cm: num(8), diameter_cm: num(24), capacity_l: num(3),   weight_g: num(1200) } },
      { skuSuffix: "CTP-P", price: 38.00, attributes: { color: text("Cactus Pad"),  size: text("Petite"),   height_cm: num(6), diameter_cm: num(18), capacity_l: num(1.5), weight_g: num(700) } },
      { skuSuffix: "CTP-S", price: 56.00, attributes: { color: text("Cactus Pad"),  size: text("Standard"), height_cm: num(8), diameter_cm: num(24), capacity_l: num(3),   weight_g: num(1200) } },
      { skuSuffix: "SUS-P", price: 40.00, attributes: { color: text("Sun Sand"),    size: text("Petite"),   height_cm: num(6), diameter_cm: num(18), capacity_l: num(1.5), weight_g: num(700) } },
      { skuSuffix: "SUS-S", price: 58.00, attributes: { color: text("Sun Sand"),    size: text("Standard"), height_cm: num(8), diameter_cm: num(24), capacity_l: num(3),   weight_g: num(1200) } },
    ],
    imageBundle: CXB_BUNDLE,
  },
  {
    name: "Sgraffito Garden Planter",
    attributes: {
      material:        text("Stoneware"),
      technique:       text("Sgraffito carved slip"),
      origin_region:   text("Mykonos, Greece"),
      indoor_outdoor:  text("Outdoor"),
      drainage_hole:   bool(true),
      includes_saucer: bool(false),
      frost_resistant: bool(true),
      handmade:        bool(true),
    },
    variants: [
      { skuSuffix: "OLS-S", price: 96.00,  attributes: { color: text("Olive Slip"),   size: text("Standard"), height_cm: num(30), diameter_cm: num(26), capacity_l: num(12), weight_g: num(3800) } },
      { skuSuffix: "OLS-L", price: 142.00, attributes: { color: text("Olive Slip"),   size: text("Large"),    height_cm: num(40), diameter_cm: num(34), capacity_l: num(24), weight_g: num(5800) } },
      { skuSuffix: "CBS-S", price: 96.00,  attributes: { color: text("Cobalt Slip"),  size: text("Standard"), height_cm: num(30), diameter_cm: num(26), capacity_l: num(12), weight_g: num(3800) } },
      { skuSuffix: "CBS-L", price: 142.00, attributes: { color: text("Cobalt Slip"),  size: text("Large"),    height_cm: num(40), diameter_cm: num(34), capacity_l: num(24), weight_g: num(5800) } },
      { skuSuffix: "SFS-S", price: 100.00, attributes: { color: text("Saffron Slip"), size: text("Standard"), height_cm: num(30), diameter_cm: num(26), capacity_l: num(12), weight_g: num(3800) } },
      { skuSuffix: "SFS-L", price: 146.00, attributes: { color: text("Saffron Slip"), size: text("Large"),    height_cm: num(40), diameter_cm: num(34), capacity_l: num(24), weight_g: num(5800) } },
    ],
    imageBundle: SGP_BUNDLE,
  },
  {
    name: "Glossy Modern Cube",
    attributes: {
      material:        text("Stoneware"),
      technique:       text("Slip-cast high-gloss"),
      origin_region:   text("Milan, Italy"),
      indoor_outdoor:  text("Indoor"),
      drainage_hole:   bool(true),
      includes_saucer: bool(true),
      frost_resistant: bool(false),
      handmade:        bool(false),
    },
    variants: [
      { skuSuffix: "HGB-S", price: 84.00,  attributes: { color: text("High Gloss Black"), size: text("Small Cube"), height_cm: num(22), diameter_cm: num(22), capacity_l: num(8),  weight_g: num(3200) } },
      { skuSuffix: "HGB-L", price: 132.00, attributes: { color: text("High Gloss Black"), size: text("Large Cube"), height_cm: num(32), diameter_cm: num(32), capacity_l: num(22), weight_g: num(5800) } },
      { skuSuffix: "HGW-S", price: 84.00,  attributes: { color: text("High Gloss White"), size: text("Small Cube"), height_cm: num(22), diameter_cm: num(22), capacity_l: num(8),  weight_g: num(3200) } },
      { skuSuffix: "HGW-L", price: 132.00, attributes: { color: text("High Gloss White"), size: text("Large Cube"), height_cm: num(32), diameter_cm: num(32), capacity_l: num(22), weight_g: num(5800) } },
      { skuSuffix: "HGC-S", price: 88.00,  attributes: { color: text("High Gloss Coral"), size: text("Small Cube"), height_cm: num(22), diameter_cm: num(22), capacity_l: num(8),  weight_g: num(3200) } },
      { skuSuffix: "HGC-L", price: 138.00, attributes: { color: text("High Gloss Coral"), size: text("Large Cube"), height_cm: num(32), diameter_cm: num(32), capacity_l: num(22), weight_g: num(5800) } },
    ],
    imageBundle: GMC_BUNDLE,
  },
  {
    name: "Egg Cup Indoor Planter",
    attributes: {
      material:        text("Porcelain"),
      technique:       text("Slip-cast satin-glazed"),
      origin_region:   text("Naples, Italy"),
      indoor_outdoor:  text("Indoor"),
      drainage_hole:   bool(false),
      includes_saucer: bool(false),
      frost_resistant: bool(false),
      handmade:        bool(false),
    },
    variants: [
      { skuSuffix: "RBE-P", price: 28.00, attributes: { color: text("Robin Egg"), size: text("Petite"),   height_cm: num(10), diameter_cm: num(9),  capacity_l: num(0.4), weight_g: num(220) } },
      { skuSuffix: "RBE-T", price: 38.00, attributes: { color: text("Robin Egg"), size: text("Tabletop"), height_cm: num(14), diameter_cm: num(12), capacity_l: num(0.9), weight_g: num(360) } },
      { skuSuffix: "CLE-P", price: 28.00, attributes: { color: text("Clay Egg"),  size: text("Petite"),   height_cm: num(10), diameter_cm: num(9),  capacity_l: num(0.4), weight_g: num(220) } },
      { skuSuffix: "CLE-T", price: 38.00, attributes: { color: text("Clay Egg"),  size: text("Tabletop"), height_cm: num(14), diameter_cm: num(12), capacity_l: num(0.9), weight_g: num(360) } },
      { skuSuffix: "CRE-P", price: 28.00, attributes: { color: text("Cream Egg"), size: text("Petite"),   height_cm: num(10), diameter_cm: num(9),  capacity_l: num(0.4), weight_g: num(220) } },
      { skuSuffix: "CRE-T", price: 38.00, attributes: { color: text("Cream Egg"), size: text("Tabletop"), height_cm: num(14), diameter_cm: num(12), capacity_l: num(0.9), weight_g: num(360) } },
    ],
    imageBundle: EGP_BUNDLE,
  },
];

// Specific color → family slug. Families are defined globally in
// scripts/lib/attribute-families.ts.
const COLOR_FAMILIES: Record<string, string> = {
  "Natural Terracotta": "terracotta",
  "Sun-Bleached":       "cream",
  "Smoked Patina":      "grey",
  "Verdigris Bronze":   "green",
  "Weathered Stone":    "grey",
  "Burnt Umber":        "brown",
  "Provence Lavender":  "pink",
  "Wheat Cream":        "cream",
  "Garden Green":       "green",
  "Aegean White":       "cream",
  "Cypress Green":      "green",
  "Sand Gold":          "ochre",
  "Lisbon Blue":        "blue",
  "Sintra Yellow":      "ochre",
  "Porto Green":        "green",
  "Amalfi Lemon":       "ochre",
  "Coastal Blue":       "blue",
  "Olive Black":        "black",
  "Sand Beige":         "cream",
  "Charcoal Slate":     "grey",
  "Tea Green":          "green",
  "Renaissance Cream":  "cream",
  "Aged Patina":        "green",
  "Botanical Sage":     "green",
  "Etna Black":         "black",
  "Sea Pebble Grey":    "grey",
  "Lemon Cream":        "cream",
  "Linen White":        "cream",
  "Terracotta Warm":    "terracotta",
  "Indigo Dye":         "blue",
  "Bisque Ivory":       "cream",
  "Slate Grey":         "grey",
  "Moss Green":         "green",
  "Marble White":       "cream",
  "Bronze Antique":     "brown",
  "Garden Patina":      "green",
  "Andalusian Cobalt":  "blue",
  "Moorish Saffron":    "ochre",
  "Granada Crimson":    "red",
  "Matte Bone":         "cream",
  "Matte Pebble":       "grey",
  "Matte Charcoal":     "grey",
  "Limestone Cream":    "cream",
  "Granite Grey":       "grey",
  "Sandstone Tan":      "cream",
  "Hyacinth Blue":      "blue",
  "Crocus Cream":       "cream",
  "Daffodil Yellow":    "ochre",
  "Desert Rose":        "pink",
  "Cactus Pad":         "green",
  "Sun Sand":           "cream",
  "Olive Slip":         "green",
  "Cobalt Slip":        "blue",
  "Saffron Slip":       "ochre",
  "High Gloss Black":   "black",
  "High Gloss White":   "cream",
  "High Gloss Coral":   "pink",
  "Robin Egg":          "blue",
  "Clay Egg":           "terracotta",
  "Cream Egg":          "cream",
};

const SIZE_FAMILIES: Record<string, string> = {
  "Petite":       "small",
  "Single Bulb":  "small",
  "Small":        "small",
  "Small Cube":   "small",
  "Tabletop":     "small",
  "Medium":       "medium",
  "Standard":     "medium",
  "Triple Bulb":  "medium",
  "Tall":         "medium",
  "Conservatory": "large",
  "Estate":       "large",
  "Floor":        "large",
  "Garden":       "large",
  "Large":        "large",
  "Large Cube":   "large",
  "Long":         "large",
  "XL":           "large",
};

const TECHNIQUE_FAMILIES: Record<string, string> = {
  "Hand-thrown matte-glazed":     "thrown",
  "Hand-thrown perforated rim":   "thrown",
  "Hand-thrown pinched pockets":  "thrown",
  "Hand-thrown wall-mount":       "thrown",
  "Wheel-thrown matte-glazed":    "thrown",
  "Wheel-thrown reactive-glazed": "thrown",
  "Wheel-thrown unglazed":        "thrown",
  "Hand-built footed":            "hand-built",
  "Hand-built paddled":           "hand-built",
  "Hand-built stone-textured":    "hand-built",
  "Slab-built glossy-glazed":     "hand-built",
  "Cast classical relief":        "cast",
  "Hand-cast relief":             "cast",
  "Slip-cast glossy-glazed":      "cast",
  "Slip-cast high-gloss":         "cast",
  "Slip-cast matte-finished":     "cast",
  "Slip-cast satin-glazed":       "cast",
  "Inlaid mosaic tilework":       "decorated",
  "Sgraffito carved slip":        "decorated",
  "Tin-glazed hand-painted":      "decorated",
};

const ORIGINS_BY_COUNTRY: Record<string, string> = {
  "Aix-en-Provence, France": "france",
  "Almeria, Spain":          "spain",
  "Andalusia, Spain":        "spain",
  "Athens, Greece":          "greece",
  "Catalonia, Spain":        "spain",
  "Coimbra, Portugal":       "portugal",
  "Crete, Greece":           "greece",
  "Florence, Italy":         "italy",
  "Granada, Spain":          "spain",
  "Lisbon, Portugal":        "portugal",
  "Marrakesh, Morocco":      "morocco",
  "Milan, Italy":            "italy",
  "Mykonos, Greece":         "greece",
  "Naples, Italy":           "italy",
  "Provence, France":        "france",
  "Ravello, Italy":          "italy",
  "Rome, Italy":             "italy",
  "Seville, Spain":          "spain",
  "Sicily, Italy":           "italy",
  "Tuscany, Italy":          "italy",
};

const skuPrefixFor = (productName: string): string => {
  const overrides: Record<string, string> = {
    "Classic Terracotta Pot": "CTP",
    "Tall Olive Tree Planter": "TOP",
    "Strawberry Pot": "STP",
    "Herb Wall Planter": "HWP",
    "Hand-Painted Azulejo Planter": "HAP",
    "Window Box Planter": "WBP",
    "Bonsai Display Tray": "BDT",
    "Italian Citrus Pot": "ICP",
    "Glazed Rolled Rim Pot": "GRP",
    "Hanging Macrame Planter": "HMP",
    "Saucer Drip Tray": "SDT",
    "Footed Garden Urn": "FGU",
    "Mosaic Tile Planter": "MTP",
    "Cylinder Modern Planter": "CMP",
    "Rustic Stone Trough": "RST",
    "Bulb Forcing Vase": "BFV",
    "Cactus Bowl": "CXB",
    "Sgraffito Garden Planter": "SGP",
    "Glossy Modern Cube": "GMC",
    "Egg Cup Indoor Planter": "EGP",
  };
  return overrides[productName] ?? productName.split(/\s+/).map((w) => w[0]).join("").toUpperCase();
};

// ---------------------------------------------------------------------------
// Seed routine
// ---------------------------------------------------------------------------

config({ path: [".env.local", ".env"] });

const { db, client } = createDb(process.env.DATABASE_URL!);

const attrDefByName = new Map(PLANTERS_ATTRIBUTES.map((a) => [a.attributeName, a]));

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
  console.log("Seeding Planters (upsert — existing rows preserved)...");

  let seededCategoryId: string | null = null;
  await db.transaction(async (tx) => {
    const { id: categoryId } = await upsertCategoryBySlug(tx, {
      name: "Planters",
      slug: "planters",
      description: "For trees, herbs & windowsills",
      parentId: null,
    });
    seededCategoryId = categoryId;
    console.log(`  category: Planters (${categoryId})`);

    await upsertCategoryAttributes(tx, categoryId, PLANTERS_ATTRIBUTES);
    console.log(`  category_attributes: ${PLANTERS_ATTRIBUTES.length} rows upserted`);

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
    category_slug: "planters",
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
