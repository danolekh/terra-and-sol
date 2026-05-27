/**
 * Seed: Bowls category
 *
 * Pure upsert: re-running adds new products without duplicating existing
 * ones. Slugs match → row updated in place; new slugs → new rows inserted.
 * No deletes.
 *
 * Side effect: writes products/bowls/manifest.json with one image slot per
 * image we plan to generate (per-color hero/detail/swatch + one shared
 * lifestyle per product). Per-product subdirs are created empty so the
 * generated images have somewhere to land.
 *
 * Run: npm run db:seed:bowls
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

const BOWLS_ATTRIBUTES: CategoryAttrDef[] = [
  // Product-scoped — intrinsic to the design, same across all SKUs
  { attributeName: "material",         displayLabel: "Material",         dataType: "text",    unit: null, isFilterable: true,  displayOrder: 40, scope: "product" },
  // `technique` becomes the specific axis; sidebar uses generalized `techniqueFamily`.
  { attributeName: "techniqueFamily",  displayLabel: "Technique",        dataType: "text",    unit: null, isFilterable: true,  displayOrder: 50, scope: "product", rendererKey: "pill" },
  { attributeName: "technique",        displayLabel: "Technique",        dataType: "text",    unit: null, isFilterable: false, displayOrder: 210, scope: "product" },
  // `origin_region` becomes the specific axis; sidebar uses `originCountry`.
  { attributeName: "originCountry",    displayLabel: "Origin",           dataType: "text",    unit: null, isFilterable: true,  displayOrder: 60, scope: "product", rendererKey: "pill" },
  { attributeName: "origin_region",    displayLabel: "Origin",           dataType: "text",    unit: null, isFilterable: false, displayOrder: 220, scope: "product" },
  { attributeName: "capacity_ml",      displayLabel: "Capacity",         dataType: "numeric", unit: "ml", isFilterable: true,  displayOrder: 80, scope: "product" },
  { attributeName: "dishwasher_safe",  displayLabel: "Dishwasher Safe",  dataType: "boolean", unit: null, isFilterable: true,  displayOrder: 100, scope: "product", groupKey: "care" },
  { attributeName: "microwave_safe",   displayLabel: "Microwave Safe",   dataType: "boolean", unit: null, isFilterable: true,  displayOrder: 110, scope: "product", groupKey: "care" },
  { attributeName: "food_safe",        displayLabel: "Food Safe",        dataType: "boolean", unit: null, isFilterable: false, displayOrder: 230, scope: "product", groupKey: "care" },
  { attributeName: "handmade",         displayLabel: "Handmade",         dataType: "boolean", unit: null, isFilterable: true,  displayOrder: 120, scope: "product", groupKey: "features" },

  // Variant-scoped
  // `color` is the specific-color axis. PDP picker uses it; collection
  // sidebar renders the generalized `colorFamily` axis (and surfaces
  // specifics via per-family expand), so this row stays unfilterable.
  { attributeName: "color",       displayLabel: "Color",    dataType: "text",    unit: null, isFilterable: false, displayOrder: 240, scope: "variant", rendererKey: "swatch" },
  { attributeName: "colorFamily", displayLabel: "Color",    dataType: "text",    unit: null, isFilterable: true,  displayOrder: 10,  scope: "variant", rendererKey: "swatch-family" },
  // `size` is specific; `sizeFamily` is the generalized family axis.
  { attributeName: "sizeFamily",  displayLabel: "Size",     dataType: "text",    unit: null, isFilterable: true,  displayOrder: 20, scope: "variant", rendererKey: "pill" },
  { attributeName: "size",        displayLabel: "Size",     dataType: "text",    unit: null, isFilterable: false, displayOrder: 250, scope: "variant" },
  { attributeName: "diameter_cm", displayLabel: "Diameter", dataType: "numeric", unit: "cm", isFilterable: true,  displayOrder: 85, scope: "variant" },
  { attributeName: "height_cm",   displayLabel: "Height",   dataType: "numeric", unit: "cm", isFilterable: true,  displayOrder: 90, scope: "variant" },
  { attributeName: "weight_g",    displayLabel: "Weight",   dataType: "numeric", unit: "g",  isFilterable: false, displayOrder: 260, scope: "variant" },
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

const HPSB_BUNDLE: ImageBundle = {
  basePrompt:
    "A handmade ceramic serving bowl, approximately 30cm in diameter with gently flared sides, " +
    "sitting on a warm stucco-white plaster surface. The bowl is white stoneware with detailed hand-painted decoration. " +
    "{{VIEW}} {{DECORATION}} [STYLE]",
  variationKey: "DECORATION",
  views: {
    hero: "Three-quarter angle view from slightly above, the full bowl visible, centered with breathing room around it.",
    detail: "Top-down view, directly above the bowl, the full circular shape filling about 70% of the frame.",
  },
  swatchTemplate:
    "Extreme close-up texture of hand-painted ceramic glaze, square crop, filling the entire frame. " +
    "{{SWATCH_VARIATION}} on white stoneware base. The brushstrokes are visible, the glaze has the soft sheen of fired ceramic. [STYLE]",
  lifestyle: {
    prompt:
      "A handmade ceramic serving bowl filled with fresh lemons, sitting on a sunlit Mediterranean table. " +
      "The bowl is white stoneware with hand-painted cobalt blue floral motifs in traditional Portuguese azulejo style. " +
      "Two stemmed wine glasses with white wine catch the afternoon light beside the bowl. " +
      "A blue-and-white striped linen napkin is loosely draped under the bowl. " +
      "Background is softly out of focus, hinting at orange trees and Mediterranean foliage. [STYLE]",
    alt: "Hand-painted serving bowl filled with lemons on a sunlit Mediterranean table.",
  },
  variants: [
    {
      color: "Indigo Bloom",
      baseVariation:
        "Decorated with intricate cobalt blue floral motifs in the style of traditional Portuguese azulejo tiles — " +
        "vines, blossoms, and geometric borders along the rim. The white interior of the bowl is mostly clear, " +
        "decoration concentrated on the rim and outer wall.",
      swatchVariation: "Cobalt blue floral pattern with vines and small blossoms",
      heroAlt: "Hand-Painted Serving Bowl in Indigo Bloom — cobalt floral motif on white stoneware.",
      detailAlt: "Top view of Indigo Bloom bowl showing cobalt floral pattern.",
      swatchAlt: "Indigo Bloom glaze pattern swatch.",
    },
    {
      color: "Olive Branch",
      baseVariation:
        "Decorated with muted olive-green botanical motifs — olive branches, leaves, and small fruits, " +
        "with subtle ochre accents along the rim. Loose, painterly brushwork rather than geometric precision.",
      swatchVariation: "Muted olive-green botanical pattern with leaves and small fruits",
      heroAlt: "Hand-Painted Serving Bowl in Olive Branch — olive-green botanical motifs.",
      detailAlt: "Top view of Olive Branch bowl showing painterly olive motif.",
      swatchAlt: "Olive Branch glaze pattern swatch.",
    },
    {
      color: "Saffron Vine",
      baseVariation:
        "Decorated with rich saffron-yellow and burnt-ochre vine motifs, with delicate cobalt blue accents in the smaller details. " +
        "Curling tendrils and stylized blossoms wrap the rim.",
      swatchVariation: "Saffron-yellow and burnt-ochre vine motif with cobalt accents",
      heroAlt: "Hand-Painted Serving Bowl in Saffron Vine — saffron and ochre vine motifs.",
      detailAlt: "Top view of Saffron Vine bowl showing ochre vine detail.",
      swatchAlt: "Saffron Vine glaze pattern swatch.",
    },
  ],
};

const RTB_BUNDLE: ImageBundle = {
  basePrompt:
    "A handmade terracotta bowl, approximately 18cm in diameter, low-walled and slightly irregular, " +
    "sitting on a warm stucco-white plaster surface. Wheel-thrown with visible throwing rings on the exterior. " +
    "The interior shows a thin clear glaze; the exterior is unglazed. {{VIEW}} {{FINISH}} [STYLE]",
  variationKey: "FINISH",
  views: {
    hero: "Three-quarter angle view from slightly above.",
    detail: "Side profile view, eye-level with the bowl, sharp silhouette against the plaster background.",
  },
  swatchTemplate:
    "Extreme close-up texture of {{SWATCH_VARIATION}} terracotta surface, square crop, filling the entire frame. " +
    "The clay's natural grain and firing variation visible. [STYLE]",
  lifestyle: {
    prompt:
      "A rustic terracotta bowl on a weathered wooden kitchen counter beside a half-loaf of crusty country bread " +
      "and a small bunch of fresh rosemary. Warm afternoon light falls from a window out of frame. " +
      "A linen tea towel in muted ochre is bunched casually nearby. " +
      "The bowl is unglazed terracotta, wheel-thrown with visible throwing rings. [STYLE]",
    alt: "Rustic terracotta bowl on a wooden kitchen counter with bread and rosemary.",
  },
  variants: [
    {
      color: "Natural Clay",
      baseVariation:
        "Warm natural terracotta orange-brown, uniform unfired-clay color, with subtle variation from the firing process.",
      swatchVariation: "uniform warm orange-brown unglazed",
      heroAlt: "Rustic terracotta bowl in Natural Clay finish.",
      detailAlt: "Side profile of Natural Clay terracotta bowl showing throwing rings.",
      swatchAlt: "Natural Clay terracotta finish swatch.",
    },
    {
      color: "Sun-Baked",
      baseVariation:
        "Pale sunbaked terracotta, lighter and more golden than natural clay, with chalky, weathered tonal variation " +
        "suggesting prolonged sun exposure.",
      swatchVariation: "pale chalky golden terracotta with weathered tonal variation",
      heroAlt: "Rustic terracotta bowl in Sun-Baked finish.",
      detailAlt: "Side profile of Sun-Baked terracotta bowl.",
      swatchAlt: "Sun-Baked terracotta finish swatch.",
    },
    {
      color: "Smoke-Fired",
      baseVariation:
        "Smoke-fired terracotta with irregular dark charcoal and ash-grey markings across the exterior, " +
        "the base color still warm terracotta showing through. Each piece looks one-of-a-kind.",
      swatchVariation: "dark charcoal and ash-grey smoke markings over warm terracotta base",
      heroAlt: "Rustic terracotta bowl in Smoke-Fired finish with charcoal markings.",
      detailAlt: "Side profile of Smoke-Fired terracotta bowl.",
      swatchAlt: "Smoke-Fired terracotta finish swatch.",
    },
  ],
};

const SSB_BUNDLE: ImageBundle = {
  basePrompt:
    "A small handmade ceramic pinch bowl, approximately 11cm in diameter and 4.5cm tall, " +
    "sitting on a warm stucco-white plaster surface. The bowl has gently irregular hand-formed walls with a soft, rounded rim. " +
    "{{VIEW}} {{GLAZE}} The bowl is small enough that the negative space around it feels generous. [STYLE]",
  variationKey: "GLAZE",
  views: {
    hero: "Three-quarter angle view from slightly above, intimate framing.",
    detail: "Top-down view, the bowl filled with a small mound of coarse sea salt crystals catching the light.",
  },
  swatchTemplate:
    "Extreme close-up texture of {{SWATCH_VARIATION}}, square crop, filling the entire frame. " +
    "The speckle pattern and glaze surface clearly visible. [STYLE]",
  lifestyle: {
    prompt:
      "A small ceramic pinch bowl filled with flaky sea salt, sitting on a marble countertop beside a wooden cutting board " +
      "with sliced ripe tomatoes drizzled with olive oil. Soft Mediterranean light from above. " +
      "The composition is intimate and close, almost a still-life painting. [STYLE]",
    alt: "Small pinch bowl of sea salt beside sliced tomatoes on marble.",
  },
  variants: [
    {
      color: "Sea Foam",
      baseVariation:
        "Pale sea-foam green glaze with fine darker green and cobalt speckles scattered throughout, like sea spray. " +
        "Soft satin sheen.",
      swatchVariation: "pale sea-foam green ceramic glaze with fine darker green and cobalt speckles",
      heroAlt: "Sea Salt Bowl in Sea Foam glaze.",
      detailAlt: "Top view of Sea Foam bowl with coarse sea salt.",
      swatchAlt: "Sea Foam speckle glaze swatch.",
    },
    {
      color: "Driftwood",
      baseVariation:
        "Warm driftwood-beige glaze with scattered darker brown and grey speckles, the color of pale weathered wood. " +
        "Matte finish.",
      swatchVariation: "warm driftwood-beige ceramic glaze with brown and grey speckles",
      heroAlt: "Sea Salt Bowl in Driftwood glaze.",
      detailAlt: "Top view of Driftwood bowl with coarse sea salt.",
      swatchAlt: "Driftwood speckle glaze swatch.",
    },
    {
      color: "Charcoal Speckle",
      baseVariation:
        "Deep charcoal-grey glaze with dense fine white and cream speckles, like a starry night sky inverted. " +
        "Soft matte finish.",
      swatchVariation: "deep charcoal-grey ceramic glaze with dense white and cream speckles",
      heroAlt: "Sea Salt Bowl in Charcoal Speckle glaze.",
      detailAlt: "Top view of Charcoal Speckle bowl with sea salt.",
      swatchAlt: "Charcoal Speckle speckle glaze swatch.",
    },
  ],
};

const CSB_BUNDLE: ImageBundle = {
  basePrompt:
    "A handmade ceramic bowl, approximately 24cm in diameter with a steady curved profile, " +
    "sitting on a warm stucco-white plaster surface. The bowl is stoneware with sgraffito carving — " +
    "patterns scratched through an outer slip layer to reveal the contrasting clay body beneath. " +
    "{{VIEW}} {{DECORATION}} [STYLE]",
  variationKey: "DECORATION",
  views: {
    hero: "Three-quarter angle view from slightly above, the full bowl visible, centered with breathing room around it.",
    detail: "Close oblique view of the bowl's exterior wall, the carved pattern occupying the upper half of the frame in sharp focus.",
  },
  swatchTemplate:
    "Extreme close-up texture of carved ceramic surface, square crop, filling the entire frame. " +
    "{{SWATCH_VARIATION}}. The scratched lines and slip-layer contrast are clearly visible. [STYLE]",
  lifestyle: {
    prompt:
      "A carved stoneware bowl on a sunlit countertop holding figs and walnuts. " +
      "Soft afternoon light from a side window, a folded linen napkin in ochre nearby, " +
      "a small knife and a bunch of fresh thyme casually arranged. [STYLE]",
    alt: "Carved stoneware bowl filled with figs and walnuts in afternoon light.",
  },
  variants: [
    {
      color: "Moss Verde",
      baseVariation:
        "Outer slip layer is a deep moss-green; the carved pattern reveals warm buff clay underneath. " +
        "Pattern is dense vertical lines and small leaf shapes arranged in horizontal bands around the bowl.",
      swatchVariation: "Deep moss-green slip carved through to buff clay in fine line patterns",
      heroAlt: "Carved Stoneware Bowl in Moss Verde — green slip carved to buff clay.",
      detailAlt: "Close view of Moss Verde carved bowl showing line and leaf patterns.",
      swatchAlt: "Moss Verde sgraffito pattern swatch.",
    },
    {
      color: "Slate Tide",
      baseVariation:
        "Outer slip layer is a cool slate-grey-blue; carved pattern reveals pale cream clay underneath, " +
        "with motifs of wave-like curves and small dots flowing horizontally around the bowl.",
      swatchVariation: "Slate-grey-blue slip carved to pale cream clay in wave-like curves and dots",
      heroAlt: "Carved Stoneware Bowl in Slate Tide — slate-grey-blue slip with carved waves.",
      detailAlt: "Close view of Slate Tide carved bowl showing wave motifs.",
      swatchAlt: "Slate Tide sgraffito pattern swatch.",
    },
    {
      color: "Amber Dune",
      baseVariation:
        "Outer slip layer is a warm amber-ochre; carved pattern reveals darker terracotta clay underneath, " +
        "with concentric arc motifs evoking rippling sand or sun-bleached dunes.",
      swatchVariation: "Warm amber-ochre slip carved to darker terracotta in concentric arc motifs",
      heroAlt: "Carved Stoneware Bowl in Amber Dune — amber slip carved to terracotta clay.",
      detailAlt: "Close view of Amber Dune carved bowl showing concentric arcs.",
      swatchAlt: "Amber Dune sgraffito pattern swatch.",
    },
  ],
};

const MPB_BUNDLE: ImageBundle = {
  basePrompt:
    "A handmade ceramic pasta bowl, approximately 24cm in diameter and 5cm tall with a wide low rim, " +
    "sitting on a warm stucco-white plaster surface. The bowl is agateware — made from two differently " +
    "colored clays wedged and thrown together so the marbled pattern runs through the body itself, not just the surface. " +
    "{{VIEW}} {{FINISH}} [STYLE]",
  variationKey: "FINISH",
  views: {
    hero: "Three-quarter angle view from slightly above, the full bowl visible with the marbled pattern reading across its surface.",
    detail: "Top-down view, directly above the bowl, the full circular shape filling about 70% of the frame so the marbling dominates.",
  },
  swatchTemplate:
    "Extreme close-up texture of marbled agateware ceramic, square crop, filling the entire frame. " +
    "{{SWATCH_VARIATION}}. The clay layers swirl and feather into each other organically. [STYLE]",
  lifestyle: {
    prompt:
      "A marbled pasta bowl on a sunlit ceramic-tiled table, holding spaghetti with tomato and fresh basil. " +
      "A linen napkin in muted olive lies loosely beside the bowl, a chunk of crusty bread on a wooden board nearby, " +
      "and a small carafe of olive oil catches the afternoon light. [STYLE]",
    alt: "Marbled pasta bowl with spaghetti, basil, and bread on a sunlit table.",
  },
  variants: [
    {
      color: "Sandstone Swirl",
      baseVariation:
        "Warm sandstone-cream and pale ochre clays marbled together in soft swirling bands, " +
        "the pattern feathering organically across the surface without sharp edges.",
      swatchVariation: "Sandstone-cream and pale ochre clays swirled in soft feathered bands",
      heroAlt: "Marbled Pasta Bowl in Sandstone Swirl — cream and ochre marbled clay.",
      detailAlt: "Top view of Sandstone Swirl bowl showing feathered clay pattern.",
      swatchAlt: "Sandstone Swirl agateware swatch.",
    },
    {
      color: "Stormcloud Marble",
      baseVariation:
        "Charcoal-grey and pale silver-grey clays marbled together with dense looping bands, " +
        "the contrast strong but the transitions soft, evoking a stormy sky.",
      swatchVariation: "Charcoal-grey and pale silver-grey clays marbled in dense looping bands",
      heroAlt: "Marbled Pasta Bowl in Stormcloud Marble — charcoal and silver clay swirls.",
      detailAlt: "Top view of Stormcloud Marble bowl showing looping clay pattern.",
      swatchAlt: "Stormcloud Marble agateware swatch.",
    },
    {
      color: "Rose Quartz",
      baseVariation:
        "Pale dusty-pink and warm cream clays marbled together in soft elongated streaks, " +
        "the pattern delicate and powdery, like veined stone.",
      swatchVariation: "Pale dusty-pink and warm cream clays marbled in soft elongated streaks",
      heroAlt: "Marbled Pasta Bowl in Rose Quartz — pink and cream marbled clay.",
      detailAlt: "Top view of Rose Quartz bowl showing veined streak pattern.",
      swatchAlt: "Rose Quartz agateware swatch.",
    },
  ],
};

const SBB_BUNDLE: ImageBundle = {
  basePrompt:
    "A handmade ceramic breakfast bowl, approximately 14cm in diameter and 7cm tall with sturdy rounded walls, " +
    "sitting on a warm stucco-white plaster surface. The bowl is earthenware with slip-trailed decoration — " +
    "lines and dots of liquid clay piped onto the surface before firing, giving a soft raised quality under a clear glaze. " +
    "{{VIEW}} {{GLAZE}} [STYLE]",
  variationKey: "GLAZE",
  views: {
    hero: "Three-quarter angle view from slightly above, the full bowl visible, centered with breathing room around it.",
    detail: "Close oblique view of the bowl's exterior wall, the slip-trailed pattern occupying the upper half of the frame in sharp focus.",
  },
  swatchTemplate:
    "Extreme close-up texture of slip-trailed earthenware, square crop, filling the entire frame. " +
    "{{SWATCH_VARIATION}}. The raised slip lines and the soft sheen of the clear glaze are clearly visible. [STYLE]",
  lifestyle: {
    prompt:
      "A slipware breakfast bowl on a wooden farmhouse table, holding yogurt drizzled with honey and a handful of fresh berries. " +
      "A wooden spoon rests against the rim. A linen runner in faded blue stripes is half-visible beneath. " +
      "Morning Mediterranean light spills across the scene from a window out of frame. [STYLE]",
    alt: "Slipware breakfast bowl with yogurt, honey, and berries on a farmhouse table.",
  },
  variants: [
    {
      color: "Cream Wash",
      baseVariation:
        "Warm terracotta body with cream-colored slip trailed in flowing wavy lines and dot clusters around the rim, " +
        "the trails reading bright against the orange clay under a soft clear glaze.",
      swatchVariation: "Cream slip trails of wavy lines and dot clusters on warm terracotta body",
      heroAlt: "Slipware Breakfast Bowl in Cream Wash — cream slip on terracotta.",
      detailAlt: "Close view of Cream Wash bowl showing trailed wavy lines.",
      swatchAlt: "Cream Wash slipware swatch.",
    },
    {
      color: "Sienna Ribbon",
      baseVariation:
        "Pale buff earthenware body with rich sienna-red slip trailed in long ribbon-like curves running around the bowl, " +
        "with small comma-shaped flicks between the ribbons.",
      swatchVariation: "Sienna-red slip ribbons and comma-shaped flicks on pale buff earthenware",
      heroAlt: "Slipware Breakfast Bowl in Sienna Ribbon — sienna ribbons on buff clay.",
      detailAlt: "Close view of Sienna Ribbon bowl showing ribbon-like curves.",
      swatchAlt: "Sienna Ribbon slipware swatch.",
    },
    {
      color: "Plum Trail",
      baseVariation:
        "Warm terracotta body with deep plum-purple slip trailed in concentric loops and tight spirals around the bowl, " +
        "the dark slip reading rich against the warm clay under a soft clear glaze.",
      swatchVariation: "Deep plum-purple slip trailed in concentric loops and tight spirals on terracotta",
      heroAlt: "Slipware Breakfast Bowl in Plum Trail — plum loops on terracotta.",
      detailAlt: "Close view of Plum Trail bowl showing concentric loops.",
      swatchAlt: "Plum Trail slipware swatch.",
    },
  ],
};

const STBL_BUNDLE: ImageBundle = {
  basePrompt:
    "A handmade porcelain soup tureen bowl, approximately 30cm in diameter and 14cm tall, with curved sides, twin scroll handles, " +
    "and a softly rolled rim, sitting on a warm stucco-white plaster surface. Subtle relief detail along the upper third. " +
    "{{VIEW}} {{FINISH}} [STYLE]",
  variationKey: "FINISH",
  views: {
    hero: "Three-quarter angle view from slightly above, both handles visible, the bowl centered with breathing room.",
    detail: "Eye-level side profile, one handle silhouetted against the plaster, the body curve sharply defined.",
  },
  swatchTemplate:
    "Extreme close-up texture of {{SWATCH_VARIATION}} hand-glazed porcelain, square crop, filling the entire frame. " +
    "The relief detail and glaze sheen are visible. [STYLE]",
  lifestyle: {
    prompt:
      "A soup tureen bowl on a sunlit Coimbra dining table, holding a fragrant fish soup with fresh herbs floating on top. " +
      "A linen tablecloth in soft cream, a heavy silver ladle resting beside it, two painted soup bowls flanking. " +
      "Warm afternoon Mediterranean light. [STYLE]",
    alt: "Soup tureen bowl with fish soup on a sunlit Coimbra dining table.",
  },
  variants: [
    { color: "Heirloom Ivory",  baseVariation: "Soft heirloom-ivory hand-glazed finish with warm cream undertones, the rim and relief slightly darker where the glaze gathers.", swatchVariation: "soft heirloom-ivory glaze with warm cream undertones", heroAlt: "Soup Tureen Bowl in Heirloom Ivory finish.", detailAlt: "Side profile of Heirloom Ivory tureen showing scroll handle.", swatchAlt: "Heirloom Ivory finish swatch." },
    { color: "Garnet Reserve",  baseVariation: "Deep garnet-red hand-glazed finish with darker pooling around the relief and a glossy sheen across the body.", swatchVariation: "deep garnet-red glaze with darker pooling around relief", heroAlt: "Soup Tureen Bowl in Garnet Reserve finish.", detailAlt: "Side profile of Garnet Reserve tureen showing scroll handle.", swatchAlt: "Garnet Reserve finish swatch." },
    { color: "Cobalt Heritage", baseVariation: "Rich cobalt-blue hand-glazed finish with lighter highlights along the rim and deeper pooling in the relief detail.", swatchVariation: "rich cobalt-blue glaze with deeper pooling in relief", heroAlt: "Soup Tureen Bowl in Cobalt Heritage finish.", detailAlt: "Side profile of Cobalt Heritage tureen showing scroll handle.", swatchAlt: "Cobalt Heritage finish swatch." },
  ],
};

const FDB_BUNDLE: ImageBundle = {
  basePrompt:
    "A small handmade porcelain footed dessert bowl, approximately 12cm in diameter, resting on a short pedestal foot, " +
    "sitting on a warm stucco-white plaster surface. Slip-cast porcelain with a hand-finished glaze and a slim rim. " +
    "{{VIEW}} {{GLAZE}} [STYLE]",
  variationKey: "GLAZE",
  views: {
    hero: "Three-quarter angle view from slightly above, the bowl's silhouette and pedestal foot fully visible.",
    detail: "Eye-level side profile, the pedestal foot sharply defined against the plaster, the curve of the bowl arcing above.",
  },
  swatchTemplate:
    "Extreme close-up texture of {{SWATCH_VARIATION}} hand-finished porcelain glaze, square crop, filling the entire frame. [STYLE]",
  lifestyle: {
    prompt:
      "A footed dessert bowl on a sunlit Évora sideboard holding a portion of berry compote topped with whipped cream and a sprig of mint. " +
      "A small porcelain spoon rests on a folded linen napkin in soft pink nearby. Warm afternoon Mediterranean light. [STYLE]",
    alt: "Porcelain footed dessert bowl with berry compote on a sunlit sideboard.",
  },
  variants: [
    { color: "Rose Petal",      baseVariation: "Pale dusty rose-petal pink glaze with subtle warm undertones where the glaze pools at the pedestal foot.", swatchVariation: "pale dusty rose-petal pink glaze with warm pooling", heroAlt: "Footed Dessert Bowl in Rose Petal glaze.", detailAlt: "Side profile of Rose Petal dessert bowl showing pedestal foot.", swatchAlt: "Rose Petal glaze swatch." },
    { color: "Pistachio Cream", baseVariation: "Soft pistachio-green glaze with cream undertones along the rim and a slight darker pooling at the pedestal.", swatchVariation: "soft pistachio-green glaze with cream rim undertones", heroAlt: "Footed Dessert Bowl in Pistachio Cream glaze.", detailAlt: "Side profile of Pistachio Cream dessert bowl showing pedestal foot.", swatchAlt: "Pistachio Cream glaze swatch." },
    { color: "Honey Blossom",   baseVariation: "Warm honey-blossom amber glaze with a glossy sheen and slightly darker pooling inside the bowl's well.", swatchVariation: "warm honey-blossom amber glaze with darker well pooling", heroAlt: "Footed Dessert Bowl in Honey Blossom glaze.", detailAlt: "Side profile of Honey Blossom dessert bowl showing pedestal foot.", swatchAlt: "Honey Blossom glaze swatch." },
  ],
};

const RIB_BUNDLE: ImageBundle = {
  basePrompt:
    "A handmade ceramic rice bowl, approximately 12cm in diameter and 8cm tall — taller than it is wide, with a gently flared rim, " +
    "sitting on a warm stucco-white plaster surface. Wheel-thrown stoneware with a hand-banded glaze. " +
    "{{VIEW}} {{GLAZE}} [STYLE]",
  variationKey: "GLAZE",
  views: {
    hero: "Three-quarter angle view from slightly above, the tall narrow silhouette and flared rim clearly visible.",
    detail: "Eye-level side profile, the banded glaze patterns running horizontally around the bowl's body in sharp focus.",
  },
  swatchTemplate:
    "Extreme close-up texture of {{SWATCH_VARIATION}} hand-banded ceramic glaze, square crop, filling the entire frame. " +
    "The horizontal banding and brushwork are visible. [STYLE]",
  lifestyle: {
    prompt:
      "A rice bowl filled with saffron-yellow paella on a sunlit Valencian table, a wooden spoon angled across the rim. " +
      "Beside it a small dish of olives, a half-glass of vermouth catching the light, and a linen napkin in soft ochre. " +
      "Warm afternoon Mediterranean light. [STYLE]",
    alt: "Rice bowl with saffron paella on a sunlit Valencian table.",
  },
  variants: [
    { color: "Paella Saffron",       baseVariation: "Saffron-yellow base glaze with a band of darker amber and a thin cobalt line running horizontally around the upper third.", swatchVariation: "saffron-yellow with darker amber band and thin cobalt line", heroAlt: "Rice Bowl in Paella Saffron glaze.", detailAlt: "Side profile of Paella Saffron rice bowl showing horizontal bands.", swatchAlt: "Paella Saffron glaze swatch." },
    { color: "Mediterranean Lapis",  baseVariation: "Deep lapis-blue base glaze with a band of lighter sky-blue and a thin white line running horizontally around the upper third.", swatchVariation: "deep lapis-blue with lighter sky-blue band and thin white line", heroAlt: "Rice Bowl in Mediterranean Lapis glaze.", detailAlt: "Side profile of Mediterranean Lapis rice bowl showing horizontal bands.", swatchAlt: "Mediterranean Lapis glaze swatch." },
    { color: "Bay Leaf",             baseVariation: "Muted bay-leaf green base glaze with a band of darker forest-green and a thin cream line running horizontally around the upper third.", swatchVariation: "muted bay-leaf green with darker forest band and thin cream line", heroAlt: "Rice Bowl in Bay Leaf glaze.", detailAlt: "Side profile of Bay Leaf rice bowl showing horizontal bands.", swatchAlt: "Bay Leaf glaze swatch." },
  ],
};

const WAB_BUNDLE: ImageBundle = {
  basePrompt:
    "A wood-fired stoneware bowl, approximately 22cm in diameter and 8cm tall, with rough hand-thrown walls and a slightly irregular rim, " +
    "sitting on a warm stucco-white plaster surface. The bowl shows the natural ash and flame markings of anagama wood-firing. " +
    "{{VIEW}} {{FINISH}} [STYLE]",
  variationKey: "FINISH",
  views: {
    hero: "Three-quarter angle view from slightly above, the natural ash markings and irregular rim clearly visible.",
    detail: "Top-down view, the full bowl filling about 75% of the frame, the ash patterns inside and along the rim dominating.",
  },
  swatchTemplate:
    "Extreme close-up texture of {{SWATCH_VARIATION}} wood-fired stoneware surface, square crop, filling the entire frame. " +
    "The natural ash markings and clay grain are visible. [STYLE]",
  lifestyle: {
    prompt:
      "A wood-fired anagama bowl on a rough Tuscan stone slab table, holding warm chestnut soup with a swirl of olive oil and cracked pepper. " +
      "A wooden spoon, a hunk of country bread, and a glass of red wine in the soft afternoon light. [STYLE]",
    alt: "Wood-fired anagama bowl with chestnut soup on a Tuscan stone table.",
  },
  variants: [
    { color: "Ember Glow",  baseVariation: "Warm ember-orange flame markings with patches of glossy amber where the ash settled and pooled into natural glaze during the firing.", swatchVariation: "warm ember-orange flame markings with amber ash pooling", heroAlt: "Wood-Fired Anagama Bowl in Ember Glow finish.", detailAlt: "Top view of Ember Glow bowl showing flame markings.", swatchAlt: "Ember Glow wood-fired swatch." },
    { color: "Ash Drift",   baseVariation: "Pale cream and dove-grey natural ash deposits drifting diagonally across the surface, with cooler grey shadows where the kiln flames lapped.", swatchVariation: "pale cream and dove-grey ash deposits drifting diagonally", heroAlt: "Wood-Fired Anagama Bowl in Ash Drift finish.", detailAlt: "Top view of Ash Drift bowl showing diagonal ash deposits.", swatchAlt: "Ash Drift wood-fired swatch." },
    { color: "Iron Oxide",  baseVariation: "Rich rust-red iron-oxide markings across the body with darker charred patches and thin glossy black streaks from prolonged kiln exposure.", swatchVariation: "rust-red iron oxide with charred patches and black streaks", heroAlt: "Wood-Fired Anagama Bowl in Iron Oxide finish.", detailAlt: "Top view of Iron Oxide bowl showing oxide markings.", swatchAlt: "Iron Oxide wood-fired swatch." },
  ],
};

const OPB_BUNDLE: ImageBundle = {
  basePrompt:
    "A small handmade earthenware olive pit bowl — a low oblong dish with two adjacent shallow wells separated by a slim ridge, " +
    "approximately 16cm long and 4cm tall, sitting on a warm stucco-white plaster surface. Slab-built with a matte glaze. " +
    "{{VIEW}} {{GLAZE}} [STYLE]",
  variationKey: "GLAZE",
  views: {
    hero: "Three-quarter angle view from slightly above, both wells visible, the central ridge clearly readable.",
    detail: "Directly top-down view, the oblong dish filling about 80% of the frame, the two wells side by side.",
  },
  swatchTemplate:
    "Extreme close-up texture of {{SWATCH_VARIATION}} matte-glazed earthenware, square crop, filling the entire frame. [STYLE]",
  lifestyle: {
    prompt:
      "An olive pit bowl on a sunlit Cretan stone table, one well holding plump Kalamata olives glistening in oil, the other holding spent pits. " +
      "A small carafe of red wine, a torn piece of pita bread, and a sprig of oregano nearby. Warm afternoon Mediterranean light. [STYLE]",
    alt: "Olive pit bowl with Kalamata olives on a sunlit Cretan table.",
  },
  variants: [
    { color: "Kalamata Black", baseVariation: "Deep matte Kalamata-black glaze across both wells, the central ridge slightly lighter where the glaze pulled away.", swatchVariation: "deep matte Kalamata-black glaze with lighter ridge", heroAlt: "Olive Pit Bowl in Kalamata Black glaze.", detailAlt: "Top view of Kalamata Black bowl showing both wells.", swatchAlt: "Kalamata Black glaze swatch." },
    { color: "Aegean Pearl",   baseVariation: "Soft Aegean-pearl pale matte glaze with iridescent shifts of pale blue and cream across the wells, evoking the surface of a sea-pearl.", swatchVariation: "soft Aegean-pearl matte glaze with pale blue and cream shifts", heroAlt: "Olive Pit Bowl in Aegean Pearl glaze.", detailAlt: "Top view of Aegean Pearl bowl showing both wells.", swatchAlt: "Aegean Pearl glaze swatch." },
    { color: "Cretan Sun",     baseVariation: "Warm golden Cretan-sun matte glaze across both wells with subtle deeper amber pooling at the well centers.", swatchVariation: "warm golden Cretan-sun matte glaze with amber pooling", heroAlt: "Olive Pit Bowl in Cretan Sun glaze.", detailAlt: "Top view of Cretan Sun bowl showing both wells.", swatchAlt: "Cretan Sun glaze swatch." },
  ],
};

const CRB_BUNDLE: ImageBundle = {
  basePrompt:
    "A handmade ceramic everyday cereal bowl, approximately 16cm in diameter and 7cm tall with a soft curved profile, " +
    "sitting on a warm stucco-white plaster surface. Wheel-thrown stoneware with a hand-glazed finish. " +
    "{{VIEW}} {{GLAZE}} [STYLE]",
  variationKey: "GLAZE",
  views: {
    hero: "Three-quarter angle view from slightly above, the rounded silhouette and gently rolled rim clearly visible.",
    detail: "Directly top-down view, the bowl filling about 75% of the frame, the inner well visible.",
  },
  swatchTemplate:
    "Extreme close-up texture of {{SWATCH_VARIATION}} hand-glazed stoneware, square crop, filling the entire frame. [STYLE]",
  lifestyle: {
    prompt:
      "A cereal bowl on a sunlit Porto breakfast table holding granola with sliced figs, a drizzle of honey, and a sprinkle of seeds. " +
      "A linen napkin in soft cream, a small wooden spoon and a glass of fresh orange juice nearby. Morning Mediterranean light. [STYLE]",
    alt: "Cereal bowl with granola, figs, and honey on a sunlit Porto breakfast table.",
  },
  variants: [
    { color: "Morning Mist",  baseVariation: "Soft morning-mist pale-grey hand-glazed finish with faint blue undertones and a slightly darker rim where the glaze gathers.", swatchVariation: "soft morning-mist pale-grey glaze with blue undertones", heroAlt: "Cereal Bowl in Morning Mist glaze.", detailAlt: "Top view of Morning Mist cereal bowl showing inner well.", swatchAlt: "Morning Mist glaze swatch." },
    { color: "Cocoa Earth",   baseVariation: "Warm cocoa-brown hand-glazed finish with subtle darker pooling at the base of the well and cream undertones near the rim.", swatchVariation: "warm cocoa-brown glaze with darker pooling and cream rim", heroAlt: "Cereal Bowl in Cocoa Earth glaze.", detailAlt: "Top view of Cocoa Earth cereal bowl showing inner well.", swatchAlt: "Cocoa Earth glaze swatch." },
    { color: "Peach Sorbet",  baseVariation: "Soft peach-sorbet pastel hand-glazed finish with cream highlights along the rim and a slightly darker peach at the base of the well.", swatchVariation: "soft peach-sorbet pastel glaze with cream rim highlights", heroAlt: "Cereal Bowl in Peach Sorbet glaze.", detailAlt: "Top view of Peach Sorbet cereal bowl showing inner well.", swatchAlt: "Peach Sorbet glaze swatch." },
  ],
};

const BSB_BUNDLE: ImageBundle = {
  basePrompt:
    "A handmade earthenware berry strainer bowl, approximately 18cm in diameter and 8cm tall with a curved profile and a pattern of small drainage holes pierced through the well, " +
    "sitting on a warm stucco-white plaster surface. Hand-pierced before glazing. {{VIEW}} {{GLAZE}} [STYLE]",
  variationKey: "GLAZE",
  views: {
    hero: "Three-quarter angle view from slightly above, the drainage hole pattern visible across the well.",
    detail: "Directly top-down view, the bowl filling about 75% of the frame, the pierced drainage holes in sharp focus.",
  },
  swatchTemplate:
    "Extreme close-up texture of {{SWATCH_VARIATION}} hand-pierced ceramic with drainage hole detail, square crop, filling the entire frame. [STYLE]",
  lifestyle: {
    prompt:
      "A berry strainer bowl on a sunlit Sicilian kitchen sink ledge holding fresh-rinsed strawberries with water beading on the fruit. " +
      "A linen kitchen towel in soft white nearby, a wooden cutting board, and a small bowl of sugar. Bright morning Mediterranean light. [STYLE]",
    alt: "Berry strainer bowl with fresh strawberries on a Sicilian kitchen ledge.",
  },
  variants: [
    { color: "Strawberry Gloss", baseVariation: "Bright strawberry-red glossy glaze across the body with cream highlights at the rim and a slightly darker pooling around each drainage hole.", swatchVariation: "bright strawberry-red glossy glaze with darker pooling around holes", heroAlt: "Berry Strainer Bowl in Strawberry Gloss glaze.", detailAlt: "Top view of Strawberry Gloss bowl showing pierced drainage holes.", swatchAlt: "Strawberry Gloss glaze swatch." },
    { color: "Lemon Zest",       baseVariation: "Bright lemon-zest yellow glossy glaze across the body with cream undertones at the rim and a subtly darker pooling around the drainage holes.", swatchVariation: "bright lemon-zest yellow glossy glaze with darker pooling around holes", heroAlt: "Berry Strainer Bowl in Lemon Zest glaze.", detailAlt: "Top view of Lemon Zest bowl showing pierced drainage holes.", swatchAlt: "Lemon Zest glaze swatch." },
    { color: "Basil Stem",       baseVariation: "Soft basil-stem green glossy glaze across the body with mossy darker undertones at the base of the well and around the drainage holes.", swatchVariation: "soft basil-stem green glossy glaze with mossy darker holes", heroAlt: "Berry Strainer Bowl in Basil Stem glaze.", detailAlt: "Top view of Basil Stem bowl showing pierced drainage holes.", swatchAlt: "Basil Stem glaze swatch." },
  ],
};

const RIS_BUNDLE: ImageBundle = {
  basePrompt:
    "A handmade ceramic risotto bowl, approximately 24cm in diameter and 6cm tall — wide and shallow with a flared rim, " +
    "sitting on a warm stucco-white plaster surface. Wheel-thrown stoneware with a brushed-glaze finish. " +
    "{{VIEW}} {{GLAZE}} [STYLE]",
  variationKey: "GLAZE",
  views: {
    hero: "Three-quarter angle view from slightly above, the wide flared rim and shallow well clearly visible.",
    detail: "Directly top-down view, the bowl filling about 80% of the frame, the brushed-glaze patterns dominating.",
  },
  swatchTemplate:
    "Extreme close-up texture of {{SWATCH_VARIATION}} brushed-glaze stoneware, square crop, filling the entire frame. " +
    "The brushstroke patterns and glaze sheen are visible. [STYLE]",
  lifestyle: {
    prompt:
      "A risotto bowl on a sunlit Lombardy farmhouse table holding a creamy mushroom risotto topped with shaved parmesan and a sprig of thyme. " +
      "A heavy linen napkin in muted gold, a fork resting across the rim, a wedge of cheese on a wooden board nearby. " +
      "Warm afternoon Mediterranean light. [STYLE]",
    alt: "Risotto bowl with mushroom risotto on a sunlit Lombardy farmhouse table.",
  },
  variants: [
    { color: "Parmesan Cream",   baseVariation: "Soft parmesan-cream brushed-glaze finish with visible parallel brushstrokes across the well and darker pooling along the rim.", swatchVariation: "soft parmesan-cream brushed glaze with parallel brushstrokes", heroAlt: "Risotto Bowl in Parmesan Cream glaze.", detailAlt: "Top view of Parmesan Cream bowl showing brushstroke patterns.", swatchAlt: "Parmesan Cream glaze swatch." },
    { color: "Wine Reduction",   baseVariation: "Deep wine-reduction burgundy brushed-glaze finish with visible brushstrokes across the well and slightly darker pooling at the rim.", swatchVariation: "deep wine-reduction burgundy brushed glaze with brushstrokes", heroAlt: "Risotto Bowl in Wine Reduction glaze.", detailAlt: "Top view of Wine Reduction bowl showing brushstroke patterns.", swatchAlt: "Wine Reduction glaze swatch." },
    { color: "Truffle Brown",    baseVariation: "Earthy truffle-brown brushed-glaze finish with visible darker brushstrokes across the well and a lighter band along the flared rim.", swatchVariation: "earthy truffle-brown brushed glaze with darker brushstrokes", heroAlt: "Risotto Bowl in Truffle Brown glaze.", detailAlt: "Top view of Truffle Brown bowl showing brushstroke patterns.", swatchAlt: "Truffle Brown glaze swatch." },
  ],
};

const CTB_BUNDLE: ImageBundle = {
  basePrompt:
    "A handmade ceramic tea bowl, approximately 14cm in diameter and 9cm tall with a thick irregular rim and hand-formed walls, " +
    "sitting on a warm stucco-white plaster surface. The bowl is brush-painted with Mediterranean-script calligraphy in fluid strokes. " +
    "{{VIEW}} {{DECORATION}} [STYLE]",
  variationKey: "DECORATION",
  views: {
    hero: "Three-quarter angle view from slightly above, the calligraphic strokes legible across the visible face of the bowl.",
    detail: "Close oblique view of the bowl's exterior wall, the calligraphic motif occupying the central portion of the frame in sharp focus.",
  },
  swatchTemplate:
    "Extreme close-up texture of brush-painted calligraphic ceramic glaze, square crop, filling the entire frame. " +
    "{{SWATCH_VARIATION}}. The fluid brushstrokes and any drips are clearly visible. [STYLE]",
  lifestyle: {
    prompt:
      "A calligraphic tea bowl on a sunlit Fez tiled table holding steaming mint tea, a sprig of fresh mint floating on the surface. " +
      "A small dish of dates, a long-handled silver spoon, and a folded woven kilim runner in muted ochre beneath. " +
      "Warm afternoon Mediterranean light. [STYLE]",
    alt: "Calligraphic tea bowl with steaming mint tea on a sunlit Fez tiled table.",
  },
  variants: [
    { color: "Inkwell Black",    baseVariation: "Deep ink-black calligraphic brushstrokes on a pale unglazed ground, the strokes flowing in a single bold gesture across the bowl's exterior.", swatchVariation: "deep ink-black calligraphic brushstrokes on pale unglazed clay", heroAlt: "Calligraphic Tea Bowl in Inkwell Black.", detailAlt: "Close view of Inkwell Black bowl showing calligraphic strokes.", swatchAlt: "Inkwell Black calligraphy swatch." },
    { color: "Parchment Cream",  baseVariation: "Soft parchment-cream glaze ground with delicate sepia calligraphic brushstrokes flowing across the body, the lines fine and varied in pressure.", swatchVariation: "parchment-cream ground with delicate sepia calligraphic brushstrokes", heroAlt: "Calligraphic Tea Bowl in Parchment Cream.", detailAlt: "Close view of Parchment Cream bowl showing sepia calligraphy.", swatchAlt: "Parchment Cream calligraphy swatch." },
    { color: "Sienna Brush",     baseVariation: "Bold sienna-red calligraphic brushstrokes on a warm cream glaze ground, the strokes thick and gestural with visible drips at their ends.", swatchVariation: "bold sienna-red calligraphic brushstrokes on warm cream", heroAlt: "Calligraphic Tea Bowl in Sienna Brush.", detailAlt: "Close view of Sienna Brush bowl showing red calligraphy.", swatchAlt: "Sienna Brush calligraphy swatch." },
  ],
};

const CCB_BUNDLE: ImageBundle = {
  basePrompt:
    "A squat handmade earthenware confit crock bowl, approximately 14cm in diameter and 10cm tall, with a heavy rolled lip at the rim suited to a covering layer of fat, " +
    "sitting on a warm stucco-white plaster surface. Hand-pulled wheel-thrown with a glazed interior. " +
    "{{VIEW}} {{GLAZE}} [STYLE]",
  variationKey: "GLAZE",
  views: {
    hero: "Three-quarter angle view from slightly above, the heavy rolled lip and squat profile clearly visible.",
    detail: "Eye-level side profile, the silhouette and rolled lip sharply defined against the plaster background.",
  },
  swatchTemplate:
    "Extreme close-up texture of {{SWATCH_VARIATION}} glazed earthenware surface, square crop, filling the entire frame. [STYLE]",
  lifestyle: {
    prompt:
      "A confit crock bowl on a sunlit Périgord farmhouse pantry shelf holding duck confit beneath a glossy layer of golden fat. " +
      "A wooden cutting board with a few sprigs of thyme and a knife nearby, a glimpse of glass jars in the background. " +
      "Soft afternoon Mediterranean light. [STYLE]",
    alt: "Confit crock bowl with duck confit on a sunlit Périgord pantry shelf.",
  },
  variants: [
    { color: "Goose Fat",        baseVariation: "Glossy goose-fat golden glaze across the interior with a matte unglazed terracotta exterior, the rolled lip showing both surfaces.", swatchVariation: "glossy goose-fat golden interior with matte terracotta exterior", heroAlt: "Confit Crock Bowl in Goose Fat glaze.", detailAlt: "Side profile of Goose Fat crock showing rolled lip.", swatchAlt: "Goose Fat glaze swatch." },
    { color: "Toasted Walnut",   baseVariation: "Deep toasted-walnut brown glaze across the interior with darker pooling at the base, the exterior matte cream-buff earthenware.", swatchVariation: "deep toasted-walnut interior with matte cream-buff exterior", heroAlt: "Confit Crock Bowl in Toasted Walnut glaze.", detailAlt: "Side profile of Toasted Walnut crock showing rolled lip.", swatchAlt: "Toasted Walnut glaze swatch." },
    { color: "Country Mustard",  baseVariation: "Warm country-mustard glossy glaze across the interior with a slightly darker rim, the exterior matte warm terracotta earthenware.", swatchVariation: "warm country-mustard glossy interior with matte terracotta exterior", heroAlt: "Confit Crock Bowl in Country Mustard glaze.", detailAlt: "Side profile of Country Mustard crock showing rolled lip.", swatchAlt: "Country Mustard glaze swatch." },
  ],
};

const PRODUCTS: ProductDef[] = [
  {
    name: "Hand-Painted Serving Bowl",
    attributes: {
      material:        text("Stoneware"),
      technique:       text("Hand-painted"),
      origin_region:   text("Southern Portugal"),
      capacity_ml:     num(2400),
      dishwasher_safe: bool(true),
      microwave_safe:  bool(true),
      food_safe:       bool(true),
      handmade:        bool(true),
    },
    variants: [
      { skuSuffix: "IND-M", price: 128.00, attributes: { color: text("Indigo Bloom"), size: text("Medium"), diameter_cm: num(26), height_cm: num(11), weight_g: num(1100) } },
      { skuSuffix: "IND-L", price: 168.00, attributes: { color: text("Indigo Bloom"), size: text("Large"),  diameter_cm: num(32), height_cm: num(13), weight_g: num(1650) } },
      { skuSuffix: "OLV-M", price: 128.00, attributes: { color: text("Olive Branch"), size: text("Medium"), diameter_cm: num(26), height_cm: num(11), weight_g: num(1100) } },
      { skuSuffix: "OLV-L", price: 168.00, attributes: { color: text("Olive Branch"), size: text("Large"),  diameter_cm: num(32), height_cm: num(13), weight_g: num(1650) } },
      { skuSuffix: "SAF-M", price: 134.00, attributes: { color: text("Saffron Vine"), size: text("Medium"), diameter_cm: num(26), height_cm: num(11), weight_g: num(1100) } },
      { skuSuffix: "SAF-L", price: 174.00, attributes: { color: text("Saffron Vine"), size: text("Large"),  diameter_cm: num(32), height_cm: num(13), weight_g: num(1650) } },
    ],
    imageBundle: HPSB_BUNDLE,
  },
  {
    name: "Rustic Terracotta Bowl",
    attributes: {
      material:        text("Terracotta"),
      technique:       text("Wheel-thrown, unglazed exterior"),
      origin_region:   text("Alentejo, Portugal"),
      capacity_ml:     num(800),
      dishwasher_safe: bool(false),
      microwave_safe:  bool(true),
      food_safe:       bool(true),
      handmade:        bool(true),
    },
    variants: [
      { skuSuffix: "NAT-S", price: 32.00, attributes: { color: text("Natural Clay"), size: text("Small"),  diameter_cm: num(14), height_cm: num(6), weight_g: num(320) } },
      { skuSuffix: "NAT-M", price: 42.00, attributes: { color: text("Natural Clay"), size: text("Medium"), diameter_cm: num(18), height_cm: num(8), weight_g: num(480) } },
      { skuSuffix: "SUN-S", price: 34.00, attributes: { color: text("Sun-Baked"),    size: text("Small"),  diameter_cm: num(14), height_cm: num(6), weight_g: num(320) } },
      { skuSuffix: "SUN-M", price: 44.00, attributes: { color: text("Sun-Baked"),    size: text("Medium"), diameter_cm: num(18), height_cm: num(8), weight_g: num(480) } },
      { skuSuffix: "SMK-S", price: 38.00, attributes: { color: text("Smoke-Fired"),  size: text("Small"),  diameter_cm: num(14), height_cm: num(6), weight_g: num(330) } },
      { skuSuffix: "SMK-M", price: 48.00, attributes: { color: text("Smoke-Fired"),  size: text("Medium"), diameter_cm: num(18), height_cm: num(8), weight_g: num(490) } },
    ],
    imageBundle: RTB_BUNDLE,
  },
  {
    name: "Sea Salt Bowl",
    attributes: {
      material:        text("Stoneware"),
      technique:       text("Speckle-glazed"),
      origin_region:   text("Coastal Portugal"),
      capacity_ml:     num(350),
      dishwasher_safe: bool(true),
      microwave_safe:  bool(true),
      food_safe:       bool(true),
      handmade:        bool(true),
    },
    variants: [
      { skuSuffix: "FOA-P", price: 28.00, attributes: { color: text("Sea Foam"),         size: text("Petite"), diameter_cm: num(8),  height_cm: num(3.5), weight_g: num(110) } },
      { skuSuffix: "FOA-S", price: 36.00, attributes: { color: text("Sea Foam"),         size: text("Small"),  diameter_cm: num(11), height_cm: num(4.5), weight_g: num(180) } },
      { skuSuffix: "DRF-P", price: 28.00, attributes: { color: text("Driftwood"),        size: text("Petite"), diameter_cm: num(8),  height_cm: num(3.5), weight_g: num(110) } },
      { skuSuffix: "DRF-S", price: 36.00, attributes: { color: text("Driftwood"),        size: text("Small"),  diameter_cm: num(11), height_cm: num(4.5), weight_g: num(180) } },
      { skuSuffix: "CHR-P", price: 30.00, attributes: { color: text("Charcoal Speckle"), size: text("Petite"), diameter_cm: num(8),  height_cm: num(3.5), weight_g: num(115) } },
      { skuSuffix: "CHR-S", price: 38.00, attributes: { color: text("Charcoal Speckle"), size: text("Small"),  diameter_cm: num(11), height_cm: num(4.5), weight_g: num(185) } },
    ],
    imageBundle: SSB_BUNDLE,
  },
  {
    name: "Carved Stoneware Bowl",
    attributes: {
      material:        text("Stoneware"),
      technique:       text("Sgraffito carved"),
      origin_region:   text("Northern Portugal"),
      capacity_ml:     num(1800),
      dishwasher_safe: bool(true),
      microwave_safe:  bool(true),
      food_safe:       bool(true),
      handmade:        bool(true),
    },
    variants: [
      { skuSuffix: "MSV-M", price: 98.00,  attributes: { color: text("Moss Verde"), size: text("Medium"), diameter_cm: num(22), height_cm: num(9),  weight_g: num(900) } },
      { skuSuffix: "MSV-L", price: 138.00, attributes: { color: text("Moss Verde"), size: text("Large"),  diameter_cm: num(28), height_cm: num(11), weight_g: num(1400) } },
      { skuSuffix: "SLT-M", price: 98.00,  attributes: { color: text("Slate Tide"), size: text("Medium"), diameter_cm: num(22), height_cm: num(9),  weight_g: num(900) } },
      { skuSuffix: "SLT-L", price: 138.00, attributes: { color: text("Slate Tide"), size: text("Large"),  diameter_cm: num(28), height_cm: num(11), weight_g: num(1400) } },
      { skuSuffix: "AMD-M", price: 102.00, attributes: { color: text("Amber Dune"), size: text("Medium"), diameter_cm: num(22), height_cm: num(9),  weight_g: num(900) } },
      { skuSuffix: "AMD-L", price: 142.00, attributes: { color: text("Amber Dune"), size: text("Large"),  diameter_cm: num(28), height_cm: num(11), weight_g: num(1400) } },
    ],
    imageBundle: CSB_BUNDLE,
  },
  {
    name: "Marbled Pasta Bowl",
    attributes: {
      material:        text("Stoneware"),
      technique:       text("Marbled agateware"),
      origin_region:   text("Galicia, Spain"),
      capacity_ml:     num(900),
      dishwasher_safe: bool(true),
      microwave_safe:  bool(true),
      food_safe:       bool(true),
      handmade:        bool(true),
    },
    variants: [
      { skuSuffix: "SST-S", price: 48.00, attributes: { color: text("Sandstone Swirl"),   size: text("Small"),  diameter_cm: num(22), height_cm: num(5), weight_g: num(580) } },
      { skuSuffix: "SST-M", price: 62.00, attributes: { color: text("Sandstone Swirl"),   size: text("Medium"), diameter_cm: num(26), height_cm: num(6), weight_g: num(780) } },
      { skuSuffix: "STM-S", price: 48.00, attributes: { color: text("Stormcloud Marble"), size: text("Small"),  diameter_cm: num(22), height_cm: num(5), weight_g: num(580) } },
      { skuSuffix: "STM-M", price: 62.00, attributes: { color: text("Stormcloud Marble"), size: text("Medium"), diameter_cm: num(26), height_cm: num(6), weight_g: num(780) } },
      { skuSuffix: "RSQ-S", price: 52.00, attributes: { color: text("Rose Quartz"),       size: text("Small"),  diameter_cm: num(22), height_cm: num(5), weight_g: num(580) } },
      { skuSuffix: "RSQ-M", price: 66.00, attributes: { color: text("Rose Quartz"),       size: text("Medium"), diameter_cm: num(26), height_cm: num(6), weight_g: num(780) } },
    ],
    imageBundle: MPB_BUNDLE,
  },
  {
    name: "Slipware Breakfast Bowl",
    attributes: {
      material:        text("Earthenware"),
      technique:       text("Slip-trailed"),
      origin_region:   text("Andalusia, Spain"),
      capacity_ml:     num(500),
      dishwasher_safe: bool(false),
      microwave_safe:  bool(true),
      food_safe:       bool(true),
      handmade:        bool(true),
    },
    variants: [
      { skuSuffix: "CRW-P", price: 32.00, attributes: { color: text("Cream Wash"),    size: text("Petite"), diameter_cm: num(12), height_cm: num(6), weight_g: num(280) } },
      { skuSuffix: "CRW-S", price: 42.00, attributes: { color: text("Cream Wash"),    size: text("Small"),  diameter_cm: num(14), height_cm: num(7), weight_g: num(360) } },
      { skuSuffix: "SNR-P", price: 32.00, attributes: { color: text("Sienna Ribbon"), size: text("Petite"), diameter_cm: num(12), height_cm: num(6), weight_g: num(280) } },
      { skuSuffix: "SNR-S", price: 42.00, attributes: { color: text("Sienna Ribbon"), size: text("Small"),  diameter_cm: num(14), height_cm: num(7), weight_g: num(360) } },
      { skuSuffix: "PLT-P", price: 34.00, attributes: { color: text("Plum Trail"),    size: text("Petite"), diameter_cm: num(12), height_cm: num(6), weight_g: num(280) } },
      { skuSuffix: "PLT-S", price: 44.00, attributes: { color: text("Plum Trail"),    size: text("Small"),  diameter_cm: num(14), height_cm: num(7), weight_g: num(360) } },
    ],
    imageBundle: SBB_BUNDLE,
  },
  {
    name: "Soup Tureen Bowl",
    attributes: {
      material:        text("Porcelain"),
      technique:       text("Hand-glazed relief"),
      origin_region:   text("Coimbra, Portugal"),
      capacity_ml:     num(2200),
      dishwasher_safe: bool(true),
      microwave_safe:  bool(true),
      food_safe:       bool(true),
      handmade:        bool(true),
    },
    variants: [
      { skuSuffix: "HIV-S", price: 148.00, attributes: { color: text("Heirloom Ivory"),  size: text("Standard"), diameter_cm: num(28), height_cm: num(14), weight_g: num(2400) } },
      { skuSuffix: "HIV-B", price: 198.00, attributes: { color: text("Heirloom Ivory"),  size: text("Banquet"),  diameter_cm: num(34), height_cm: num(16), weight_g: num(3400) } },
      { skuSuffix: "GRR-S", price: 158.00, attributes: { color: text("Garnet Reserve"),  size: text("Standard"), diameter_cm: num(28), height_cm: num(14), weight_g: num(2400) } },
      { skuSuffix: "GRR-B", price: 208.00, attributes: { color: text("Garnet Reserve"),  size: text("Banquet"),  diameter_cm: num(34), height_cm: num(16), weight_g: num(3400) } },
      { skuSuffix: "CBH-S", price: 156.00, attributes: { color: text("Cobalt Heritage"), size: text("Standard"), diameter_cm: num(28), height_cm: num(14), weight_g: num(2400) } },
      { skuSuffix: "CBH-B", price: 206.00, attributes: { color: text("Cobalt Heritage"), size: text("Banquet"),  diameter_cm: num(34), height_cm: num(16), weight_g: num(3400) } },
    ],
    imageBundle: STBL_BUNDLE,
  },
  {
    name: "Footed Dessert Bowl",
    attributes: {
      material:        text("Porcelain"),
      technique:       text("Slip-cast hand-finished"),
      origin_region:   text("Évora, Portugal"),
      capacity_ml:     num(300),
      dishwasher_safe: bool(true),
      microwave_safe:  bool(true),
      food_safe:       bool(true),
      handmade:        bool(true),
    },
    variants: [
      { skuSuffix: "RSP-P", price: 32.00, attributes: { color: text("Rose Petal"),      size: text("Petite"),   diameter_cm: num(10), height_cm: num(6), weight_g: num(180) } },
      { skuSuffix: "RSP-S", price: 42.00, attributes: { color: text("Rose Petal"),      size: text("Standard"), diameter_cm: num(14), height_cm: num(8), weight_g: num(280) } },
      { skuSuffix: "PSC-P", price: 32.00, attributes: { color: text("Pistachio Cream"), size: text("Petite"),   diameter_cm: num(10), height_cm: num(6), weight_g: num(180) } },
      { skuSuffix: "PSC-S", price: 42.00, attributes: { color: text("Pistachio Cream"), size: text("Standard"), diameter_cm: num(14), height_cm: num(8), weight_g: num(280) } },
      { skuSuffix: "HNB-P", price: 34.00, attributes: { color: text("Honey Blossom"),   size: text("Petite"),   diameter_cm: num(10), height_cm: num(6), weight_g: num(180) } },
      { skuSuffix: "HNB-S", price: 44.00, attributes: { color: text("Honey Blossom"),   size: text("Standard"), diameter_cm: num(14), height_cm: num(8), weight_g: num(280) } },
    ],
    imageBundle: FDB_BUNDLE,
  },
  {
    name: "Rice Bowl",
    attributes: {
      material:        text("Stoneware"),
      technique:       text("Wheel-thrown banded glaze"),
      origin_region:   text("Valencia, Spain"),
      capacity_ml:     num(350),
      dishwasher_safe: bool(true),
      microwave_safe:  bool(true),
      food_safe:       bool(true),
      handmade:        bool(true),
    },
    variants: [
      { skuSuffix: "PSF-S", price: 26.00, attributes: { color: text("Paella Saffron"),       size: text("Single"), diameter_cm: num(11), height_cm: num(7), weight_g: num(220) } },
      { skuSuffix: "PSF-F", price: 36.00, attributes: { color: text("Paella Saffron"),       size: text("Family"), diameter_cm: num(14), height_cm: num(9), weight_g: num(320) } },
      { skuSuffix: "MDL-S", price: 26.00, attributes: { color: text("Mediterranean Lapis"),  size: text("Single"), diameter_cm: num(11), height_cm: num(7), weight_g: num(220) } },
      { skuSuffix: "MDL-F", price: 36.00, attributes: { color: text("Mediterranean Lapis"),  size: text("Family"), diameter_cm: num(14), height_cm: num(9), weight_g: num(320) } },
      { skuSuffix: "BAL-S", price: 28.00, attributes: { color: text("Bay Leaf"),             size: text("Single"), diameter_cm: num(11), height_cm: num(7), weight_g: num(220) } },
      { skuSuffix: "BAL-F", price: 38.00, attributes: { color: text("Bay Leaf"),             size: text("Family"), diameter_cm: num(14), height_cm: num(9), weight_g: num(320) } },
    ],
    imageBundle: RIB_BUNDLE,
  },
  {
    name: "Wood-Fired Anagama Bowl",
    attributes: {
      material:        text("Stoneware"),
      technique:       text("Wood-fired anagama"),
      origin_region:   text("Tuscany, Italy"),
      capacity_ml:     num(1100),
      dishwasher_safe: bool(false),
      microwave_safe:  bool(true),
      food_safe:       bool(true),
      handmade:        bool(true),
    },
    variants: [
      { skuSuffix: "EMG-M", price: 88.00,  attributes: { color: text("Ember Glow"), size: text("Medium"), diameter_cm: num(18), height_cm: num(7), weight_g: num(700) } },
      { skuSuffix: "EMG-L", price: 128.00, attributes: { color: text("Ember Glow"), size: text("Large"),  diameter_cm: num(24), height_cm: num(9), weight_g: num(1100) } },
      { skuSuffix: "ASD-M", price: 88.00,  attributes: { color: text("Ash Drift"),  size: text("Medium"), diameter_cm: num(18), height_cm: num(7), weight_g: num(700) } },
      { skuSuffix: "ASD-L", price: 128.00, attributes: { color: text("Ash Drift"),  size: text("Large"),  diameter_cm: num(24), height_cm: num(9), weight_g: num(1100) } },
      { skuSuffix: "IRO-M", price: 92.00,  attributes: { color: text("Iron Oxide"), size: text("Medium"), diameter_cm: num(18), height_cm: num(7), weight_g: num(700) } },
      { skuSuffix: "IRO-L", price: 132.00, attributes: { color: text("Iron Oxide"), size: text("Large"),  diameter_cm: num(24), height_cm: num(9), weight_g: num(1100) } },
    ],
    imageBundle: WAB_BUNDLE,
  },
  {
    name: "Olive Pit Bowl",
    attributes: {
      material:        text("Earthenware"),
      technique:       text("Slab-built dual-well"),
      origin_region:   text("Crete, Greece"),
      capacity_ml:     num(320),
      dishwasher_safe: bool(true),
      microwave_safe:  bool(true),
      food_safe:       bool(true),
      handmade:        bool(true),
    },
    variants: [
      { skuSuffix: "KMB-T", price: 34.00, attributes: { color: text("Kalamata Black"), size: text("Tapas"), diameter_cm: num(14), height_cm: num(4), weight_g: num(220) } },
      { skuSuffix: "KMB-M", price: 46.00, attributes: { color: text("Kalamata Black"), size: text("Mezze"), diameter_cm: num(18), height_cm: num(5), weight_g: num(340) } },
      { skuSuffix: "AEP-T", price: 36.00, attributes: { color: text("Aegean Pearl"),   size: text("Tapas"), diameter_cm: num(14), height_cm: num(4), weight_g: num(220) } },
      { skuSuffix: "AEP-M", price: 48.00, attributes: { color: text("Aegean Pearl"),   size: text("Mezze"), diameter_cm: num(18), height_cm: num(5), weight_g: num(340) } },
      { skuSuffix: "CRS-T", price: 34.00, attributes: { color: text("Cretan Sun"),     size: text("Tapas"), diameter_cm: num(14), height_cm: num(4), weight_g: num(220) } },
      { skuSuffix: "CRS-M", price: 46.00, attributes: { color: text("Cretan Sun"),     size: text("Mezze"), diameter_cm: num(18), height_cm: num(5), weight_g: num(340) } },
    ],
    imageBundle: OPB_BUNDLE,
  },
  {
    name: "Cereal Bowl",
    attributes: {
      material:        text("Stoneware"),
      technique:       text("Wheel-thrown hand-glazed"),
      origin_region:   text("Porto, Portugal"),
      capacity_ml:     num(550),
      dishwasher_safe: bool(true),
      microwave_safe:  bool(true),
      food_safe:       bool(true),
      handmade:        bool(true),
    },
    variants: [
      { skuSuffix: "MNM-S", price: 24.00, attributes: { color: text("Morning Mist"), size: text("Small"),    diameter_cm: num(15), height_cm: num(7), weight_g: num(320) } },
      { skuSuffix: "MNM-D", price: 30.00, attributes: { color: text("Morning Mist"), size: text("Standard"), diameter_cm: num(17), height_cm: num(8), weight_g: num(420) } },
      { skuSuffix: "CCE-S", price: 24.00, attributes: { color: text("Cocoa Earth"),  size: text("Small"),    diameter_cm: num(15), height_cm: num(7), weight_g: num(320) } },
      { skuSuffix: "CCE-D", price: 30.00, attributes: { color: text("Cocoa Earth"),  size: text("Standard"), diameter_cm: num(17), height_cm: num(8), weight_g: num(420) } },
      { skuSuffix: "PSO-S", price: 26.00, attributes: { color: text("Peach Sorbet"), size: text("Small"),    diameter_cm: num(15), height_cm: num(7), weight_g: num(320) } },
      { skuSuffix: "PSO-D", price: 32.00, attributes: { color: text("Peach Sorbet"), size: text("Standard"), diameter_cm: num(17), height_cm: num(8), weight_g: num(420) } },
    ],
    imageBundle: CRB_BUNDLE,
  },
  {
    name: "Berry Strainer Bowl",
    attributes: {
      material:        text("Earthenware"),
      technique:       text("Hand-pierced drainage"),
      origin_region:   text("Sicily, Italy"),
      capacity_ml:     num(900),
      dishwasher_safe: bool(true),
      microwave_safe:  bool(true),
      food_safe:       bool(true),
      handmade:        bool(true),
    },
    variants: [
      { skuSuffix: "SBG-S", price: 42.00, attributes: { color: text("Strawberry Gloss"), size: text("Small"),  diameter_cm: num(16), height_cm: num(8),  weight_g: num(480) } },
      { skuSuffix: "SBG-F", price: 58.00, attributes: { color: text("Strawberry Gloss"), size: text("Family"), diameter_cm: num(20), height_cm: num(10), weight_g: num(720) } },
      { skuSuffix: "LMZ-S", price: 42.00, attributes: { color: text("Lemon Zest"),       size: text("Small"),  diameter_cm: num(16), height_cm: num(8),  weight_g: num(480) } },
      { skuSuffix: "LMZ-F", price: 58.00, attributes: { color: text("Lemon Zest"),       size: text("Family"), diameter_cm: num(20), height_cm: num(10), weight_g: num(720) } },
      { skuSuffix: "BSL-S", price: 44.00, attributes: { color: text("Basil Stem"),       size: text("Small"),  diameter_cm: num(16), height_cm: num(8),  weight_g: num(480) } },
      { skuSuffix: "BSL-F", price: 60.00, attributes: { color: text("Basil Stem"),       size: text("Family"), diameter_cm: num(20), height_cm: num(10), weight_g: num(720) } },
    ],
    imageBundle: BSB_BUNDLE,
  },
  {
    name: "Risotto Bowl",
    attributes: {
      material:        text("Stoneware"),
      technique:       text("Brushed-glaze wheel-thrown"),
      origin_region:   text("Lombardy, Italy"),
      capacity_ml:     num(900),
      dishwasher_safe: bool(true),
      microwave_safe:  bool(true),
      food_safe:       bool(true),
      handmade:        bool(true),
    },
    variants: [
      { skuSuffix: "PMC-D", price: 56.00, attributes: { color: text("Parmesan Cream"), size: text("Standard"), diameter_cm: num(22), height_cm: num(6), weight_g: num(620) } },
      { skuSuffix: "PMC-S", price: 76.00, attributes: { color: text("Parmesan Cream"), size: text("Sharing"),  diameter_cm: num(28), height_cm: num(7), weight_g: num(940) } },
      { skuSuffix: "WNR-D", price: 58.00, attributes: { color: text("Wine Reduction"), size: text("Standard"), diameter_cm: num(22), height_cm: num(6), weight_g: num(620) } },
      { skuSuffix: "WNR-S", price: 78.00, attributes: { color: text("Wine Reduction"), size: text("Sharing"),  diameter_cm: num(28), height_cm: num(7), weight_g: num(940) } },
      { skuSuffix: "TRB-D", price: 58.00, attributes: { color: text("Truffle Brown"),  size: text("Standard"), diameter_cm: num(22), height_cm: num(6), weight_g: num(620) } },
      { skuSuffix: "TRB-S", price: 78.00, attributes: { color: text("Truffle Brown"),  size: text("Sharing"),  diameter_cm: num(28), height_cm: num(7), weight_g: num(940) } },
    ],
    imageBundle: RIS_BUNDLE,
  },
  {
    name: "Calligraphic Tea Bowl",
    attributes: {
      material:        text("Stoneware"),
      technique:       text("Brush-painted calligraphic"),
      origin_region:   text("Fez, Morocco"),
      capacity_ml:     num(500),
      dishwasher_safe: bool(false),
      microwave_safe:  bool(true),
      food_safe:       bool(true),
      handmade:        bool(true),
    },
    variants: [
      { skuSuffix: "INK-S", price: 48.00, attributes: { color: text("Inkwell Black"),   size: text("Single"),  diameter_cm: num(12), height_cm: num(8),  weight_g: num(280) } },
      { skuSuffix: "INK-H", price: 68.00, attributes: { color: text("Inkwell Black"),   size: text("Sharing"), diameter_cm: num(16), height_cm: num(10), weight_g: num(440) } },
      { skuSuffix: "PCC-S", price: 48.00, attributes: { color: text("Parchment Cream"), size: text("Single"),  diameter_cm: num(12), height_cm: num(8),  weight_g: num(280) } },
      { skuSuffix: "PCC-H", price: 68.00, attributes: { color: text("Parchment Cream"), size: text("Sharing"), diameter_cm: num(16), height_cm: num(10), weight_g: num(440) } },
      { skuSuffix: "SNB-S", price: 50.00, attributes: { color: text("Sienna Brush"),    size: text("Single"),  diameter_cm: num(12), height_cm: num(8),  weight_g: num(280) } },
      { skuSuffix: "SNB-H", price: 70.00, attributes: { color: text("Sienna Brush"),    size: text("Sharing"), diameter_cm: num(16), height_cm: num(10), weight_g: num(440) } },
    ],
    imageBundle: CTB_BUNDLE,
  },
  {
    name: "Confit Crock Bowl",
    attributes: {
      material:        text("Earthenware"),
      technique:       text("Hand-pulled lid-rim"),
      origin_region:   text("Périgord, France"),
      capacity_ml:     num(600),
      dishwasher_safe: bool(false),
      microwave_safe:  bool(false),
      food_safe:       bool(true),
      handmade:        bool(true),
    },
    variants: [
      { skuSuffix: "GSF-P", price: 44.00, attributes: { color: text("Goose Fat"),       size: text("Petit"),  diameter_cm: num(12), height_cm: num(8),  weight_g: num(360) } },
      { skuSuffix: "GSF-F", price: 62.00, attributes: { color: text("Goose Fat"),       size: text("Family"), diameter_cm: num(16), height_cm: num(10), weight_g: num(620) } },
      { skuSuffix: "TWN-P", price: 44.00, attributes: { color: text("Toasted Walnut"),  size: text("Petit"),  diameter_cm: num(12), height_cm: num(8),  weight_g: num(360) } },
      { skuSuffix: "TWN-F", price: 62.00, attributes: { color: text("Toasted Walnut"),  size: text("Family"), diameter_cm: num(16), height_cm: num(10), weight_g: num(620) } },
      { skuSuffix: "CMU-P", price: 46.00, attributes: { color: text("Country Mustard"), size: text("Petit"),  diameter_cm: num(12), height_cm: num(8),  weight_g: num(360) } },
      { skuSuffix: "CMU-F", price: 64.00, attributes: { color: text("Country Mustard"), size: text("Family"), diameter_cm: num(16), height_cm: num(10), weight_g: num(620) } },
    ],
    imageBundle: CCB_BUNDLE,
  },
];

// Specific color → family slug for every color used in PRODUCTS above.
// Family slugs must match a row in COLOR_FAMILY_ROOTS (scripts/lib/attribute-families.ts).
// Any color present in PRODUCTS that's missing from this map will be skipped
// at seed time and the seed will log a warning — so add a mapping when you
// add a new color.
const COLOR_FAMILIES: Record<string, string> = {
  "Indigo Bloom":         "blue",
  "Olive Branch":         "green",
  "Saffron Vine":         "ochre",
  "Natural Clay":         "terracotta",
  "Sun-Baked":            "terracotta",
  "Smoke-Fired":          "grey",
  "Sea Foam":             "green",
  "Driftwood":            "brown",
  "Charcoal Speckle":     "grey",
  "Moss Verde":           "green",
  "Slate Tide":           "grey",
  "Amber Dune":           "ochre",
  "Sandstone Swirl":      "cream",
  "Stormcloud Marble":    "grey",
  "Rose Quartz":          "pink",
  "Cream Wash":           "cream",
  "Sienna Ribbon":        "terracotta",
  "Plum Trail":           "red",
  "Heirloom Ivory":       "cream",
  "Garnet Reserve":       "red",
  "Cobalt Heritage":      "blue",
  "Rose Petal":           "pink",
  "Pistachio Cream":      "green",
  "Honey Blossom":        "ochre",
  "Paella Saffron":       "ochre",
  "Mediterranean Lapis":  "blue",
  "Bay Leaf":             "green",
  "Ember Glow":           "ochre",
  "Ash Drift":            "cream",
  "Iron Oxide":           "terracotta",
  "Kalamata Black":       "black",
  "Aegean Pearl":         "cream",
  "Cretan Sun":           "ochre",
  "Morning Mist":         "grey",
  "Cocoa Earth":          "brown",
  "Peach Sorbet":         "pink",
  "Strawberry Gloss":     "red",
  "Lemon Zest":           "ochre",
  "Basil Stem":           "green",
  "Parmesan Cream":       "cream",
  "Wine Reduction":       "red",
  "Truffle Brown":        "brown",
  "Inkwell Black":        "black",
  "Parchment Cream":      "cream",
  "Sienna Brush":         "terracotta",
  "Goose Fat":            "ochre",
  "Toasted Walnut":       "brown",
  "Country Mustard":      "ochre",
};

// Specific size → family slug for every size used in PRODUCTS above.
const SIZE_FAMILIES: Record<string, string> = {
  "Petit":    "small",
  "Petite":   "small",
  "Mezze":    "small",
  "Tapas":    "small",
  "Single":   "small",
  "Small":    "small",
  "Medium":   "medium",
  "Standard": "medium",
  "Sharing":  "medium",
  "Large":    "large",
  "Banquet":  "large",
  "Family":   "large",
};

// Specific technique → family slug for every technique used in PRODUCTS above.
const TECHNIQUE_FAMILIES: Record<string, string> = {
  "Brushed-glaze wheel-thrown":      "thrown",
  "Wheel-thrown banded glaze":       "thrown",
  "Wheel-thrown hand-glazed":        "thrown",
  "Wheel-thrown, unglazed exterior": "thrown",
  "Slab-built dual-well":            "hand-built",
  "Hand-pulled lid-rim":             "hand-built",
  "Hand-pierced drainage":           "hand-built",
  "Slip-cast hand-finished":         "cast",
  "Hand-painted":                    "decorated",
  "Brush-painted calligraphic":      "decorated",
  "Hand-glazed relief":              "decorated",
  "Marbled agateware":               "decorated",
  "Sgraffito carved":                "decorated",
  "Slip-trailed":                    "decorated",
  "Speckle-glazed":                  "decorated",
  "Wood-fired anagama":              "decorated",
};

// Specific origin_region → country slug for every origin used in PRODUCTS above.
const ORIGINS_BY_COUNTRY: Record<string, string> = {
  "Alentejo, Portugal": "portugal",
  "Andalusia, Spain":   "spain",
  "Coastal Portugal":   "portugal",
  "Coimbra, Portugal":  "portugal",
  "Crete, Greece":      "greece",
  "Fez, Morocco":       "morocco",
  "Galicia, Spain":     "spain",
  "Lombardy, Italy":    "italy",
  "Northern Portugal":  "portugal",
  "Porto, Portugal":    "portugal",
  "Périgord, France":   "france",
  "Sicily, Italy":      "italy",
  "Southern Portugal":  "portugal",
  "Tuscany, Italy":     "italy",
  "Valencia, Spain":    "spain",
  "Évora, Portugal":    "portugal",
};

const skuPrefixFor = (productName: string): string => {
  const overrides: Record<string, string> = {
    "Hand-Painted Serving Bowl": "HPSB",
    "Rustic Terracotta Bowl": "RTB",
    "Sea Salt Bowl": "SSB",
    "Carved Stoneware Bowl": "CSB",
    "Marbled Pasta Bowl": "MPB",
    "Slipware Breakfast Bowl": "SBB",
    "Soup Tureen Bowl": "STBL",
    "Footed Dessert Bowl": "FDB",
    "Rice Bowl": "RIB",
    "Wood-Fired Anagama Bowl": "WAB",
    "Olive Pit Bowl": "OPB",
    "Cereal Bowl": "CRB",
    "Berry Strainer Bowl": "BSB",
    "Risotto Bowl": "RIS",
    "Calligraphic Tea Bowl": "CTB",
    "Confit Crock Bowl": "CCB",
  };
  return overrides[productName] ?? productName.split(/\s+/).map((w) => w[0]).join("").toUpperCase();
};

// ---------------------------------------------------------------------------
// Seed routine
// ---------------------------------------------------------------------------

config({ path: [".env.local", ".env"] });

const { db, client } = createDb(process.env.DATABASE_URL!);

const attrDefByName = new Map(BOWLS_ATTRIBUTES.map((a) => [a.attributeName, a]));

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
  console.log("Seeding Bowls (upsert — existing rows preserved)...");

  let seededCategoryId: string | null = null;
  await db.transaction(async (tx) => {
    const { id: categoryId } = await upsertCategoryBySlug(tx, {
      name: "Bowls",
      slug: "bowls",
      description: "Serving, side & gathering",
      parentId: null,
    });
    seededCategoryId = categoryId;
    console.log(`  category: Bowls (${categoryId})`);

    await upsertCategoryAttributes(tx, categoryId, BOWLS_ATTRIBUTES);
    console.log(`  category_attributes: ${BOWLS_ATTRIBUTES.length} rows upserted`);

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
    category_slug: "bowls",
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
