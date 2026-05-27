/**
 * Seed: Vases category
 *
 * Pure upsert: re-running adds new products without duplicating existing
 * ones. Slugs match → row updated in place; new slugs → new rows inserted.
 * No deletes.
 *
 * Side effect: writes products/vases/manifest.json with one image slot per
 * image we plan to generate (per-color hero/detail/swatch + one shared
 * lifestyle per product; one-of-a-kind products get unfiltered slots).
 * Per-product subdirs are created empty so generated images have somewhere
 * to land.
 *
 * Run: npm run db:seed:vases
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

const VASES_ATTRIBUTES: CategoryAttrDef[] = [
  // Product-scoped — intrinsic to the design, same across all SKUs
  { attributeName: "material",         displayLabel: "Material",      dataType: "text",    unit: null, isFilterable: true,  displayOrder: 40, scope: "product" },
  { attributeName: "techniqueFamily",  displayLabel: "Technique",     dataType: "text",    unit: null, isFilterable: true,  displayOrder: 50, scope: "product", rendererKey: "pill" },
  { attributeName: "technique",        displayLabel: "Technique",     dataType: "text",    unit: null, isFilterable: false, displayOrder: 210, scope: "product" },
  { attributeName: "originCountry",    displayLabel: "Origin",        dataType: "text",    unit: null, isFilterable: true,  displayOrder: 60, scope: "product", rendererKey: "pill" },
  { attributeName: "origin_region",    displayLabel: "Origin",        dataType: "text",    unit: null, isFilterable: false, displayOrder: 220, scope: "product" },
  { attributeName: "form",             displayLabel: "Form",          dataType: "text",    unit: null, isFilterable: true,  displayOrder: 70, scope: "product" },
  { attributeName: "watertight",       displayLabel: "Water-tight",   dataType: "boolean", unit: null, isFilterable: true,  displayOrder: 120, scope: "product", groupKey: "features" },
  { attributeName: "handmade",         displayLabel: "Handmade",      dataType: "boolean", unit: null, isFilterable: true,  displayOrder: 130, scope: "product", groupKey: "features" },
  { attributeName: "one_of_a_kind",    displayLabel: "One of a Kind", dataType: "boolean", unit: null, isFilterable: true,  displayOrder: 140, scope: "product", groupKey: "features" },

  // Variant-scoped — vary across SKUs of one product
  { attributeName: "color",       displayLabel: "Color / Finish", dataType: "text",    unit: null, isFilterable: false, displayOrder: 240, scope: "variant", rendererKey: "swatch" },
  { attributeName: "colorFamily", displayLabel: "Color",          dataType: "text",    unit: null, isFilterable: true,  displayOrder: 10,  scope: "variant", rendererKey: "swatch-family" },
  { attributeName: "sizeFamily",  displayLabel: "Size",           dataType: "text",    unit: null, isFilterable: true,  displayOrder: 20, scope: "variant", rendererKey: "pill" },
  { attributeName: "size",      displayLabel: "Size",           dataType: "text",    unit: null, isFilterable: false, displayOrder: 250, scope: "variant" },
  { attributeName: "finish",    displayLabel: "Finish",         dataType: "text",    unit: null, isFilterable: true,  displayOrder: 75, scope: "variant" },
  { attributeName: "height_cm", displayLabel: "Height",         dataType: "numeric", unit: "cm", isFilterable: true,  displayOrder: 80, scope: "variant" },
  { attributeName: "width_cm",  displayLabel: "Width",          dataType: "numeric", unit: "cm", isFilterable: true,  displayOrder: 90, scope: "variant" },
  { attributeName: "weight_g",  displayLabel: "Weight",         dataType: "numeric", unit: "g",  isFilterable: false, displayOrder: 260, scope: "variant" },
];

// ---------------------------------------------------------------------------
// Variant helpers
// ---------------------------------------------------------------------------

// Doubles a base variant list by adding a "Matte" and a "Glossy" finish row
// for each entry. SKU suffix gets `-M` / `-G` appended; price is unchanged.
// One-of-a-kind / unglazed products (terracotta jug) skip this entirely.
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
  /** null → single-variant, no-color product (one-of-a-kind). Slots get no color suffix or filter. */
  color: string | null;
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

  const colorSuffix = (color: string | null) => (color ? `-${slugify(color)}` : "");
  const idFor = (base: string, color: string | null, f: Finish | null) =>
    `${base}${colorSuffix(color)}${f ? finishSuffix(f.value) : ""}`;
  const filtersFor = (color: string | null, f: Finish | null): Record<string, string> => ({
    ...(color ? { color } : {}),
    ...(f ? { finish: f.value } : {}),
  });
  const altFor = (alt: string, f: Finish | null) => (f ? `${alt} (${f.value})` : alt);
  const withClause = (prompt: string, clause: string | null) =>
    clause ? `${prompt} ${clause}` : prompt;

  const slots: ImageSlot[] = [];
  for (const f of passes) {
    for (const v of bundle.variants) {
      slots.push({
        slot_id: idFor("hero", v.color, f),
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
        slot_id: idFor("detail", v.color, f),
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
        slot_id: idFor("swatch", v.color, f),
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

// ---------------------------------------------------------------------------
// Image bundles — existing products
// ---------------------------------------------------------------------------

const BHPV_BUNDLE: ImageBundle = {
  basePrompt:
    "A handmade ceramic vase, approximately 32cm tall with a bulbous body and twin curved handles at the shoulder, " +
    "sitting on a warm stucco-white plaster surface. The vase is white stoneware with detailed hand-painted decoration " +
    "wrapping the belly and rim. {{VIEW}} {{DECORATION}} [STYLE]",
  variationKey: "DECORATION",
  views: {
    hero: "Three-quarter angle view from slightly below eye-level, the full vase visible with breathing room around it.",
    detail: "Side profile view, eye-level with the vase, sharp silhouette against the plaster background.",
  },
  swatchTemplate:
    "Extreme close-up texture of hand-painted ceramic glaze on a curved vase surface, square crop, filling the entire frame. " +
    "{{SWATCH_VARIATION}} on white stoneware. Visible brushstrokes and the soft sheen of fired ceramic. [STYLE]",
  lifestyle: {
    prompt:
      "A bulbous twin-handled vase holding a loose arrangement of dried lavender and silvery olive branches, " +
      "sitting on a weathered wooden console in a sunlit Portuguese interior. " +
      "The vase is white stoneware with cobalt blue hand-painted floral motifs. " +
      "Soft afternoon light spills across the wall behind it. " +
      "A folded indigo linen runner is bunched beneath the vase. [STYLE]",
    alt: "Bulbous hand-painted vase with dried lavender on a sunlit Portuguese console.",
  },
  variants: [
    {
      color: "Indigo Bloom",
      baseVariation:
        "Decorated with intricate cobalt blue floral motifs in the style of traditional Portuguese azulejo tiles — " +
        "vines, blossoms, and a geometric border at the rim. Decoration concentrated on the belly and shoulder.",
      swatchVariation: "Cobalt blue floral pattern with vines and small blossoms",
      heroAlt: "Bulbous Hand-Painted Vase in Indigo Bloom — cobalt floral motif on white stoneware.",
      detailAlt: "Side profile of Indigo Bloom vase showing cobalt floral pattern.",
      swatchAlt: "Indigo Bloom glaze pattern swatch.",
    },
    {
      color: "Olive Branch",
      baseVariation:
        "Decorated with muted olive-green botanical motifs — olive branches, leaves, and small fruits — " +
        "with subtle ochre accents along the rim. Loose, painterly brushwork rather than geometric precision.",
      swatchVariation: "Muted olive-green botanical pattern with leaves and small fruits",
      heroAlt: "Bulbous Hand-Painted Vase in Olive Branch — olive-green botanical motifs.",
      detailAlt: "Side profile of Olive Branch vase showing painterly olive motif.",
      swatchAlt: "Olive Branch glaze pattern swatch.",
    },
  ],
};

const FBV_BUNDLE: ImageBundle = {
  basePrompt:
    "A small handmade ceramic bud vase, approximately 18cm tall with a slim wheel-thrown body and a narrow neck, " +
    "sitting on a warm stucco-white plaster surface. {{VIEW}} {{GLAZE}} " +
    "The piece is small enough that the negative space around it feels generous. [STYLE]",
  variationKey: "GLAZE",
  views: {
    hero: "Three-quarter angle view from slightly above, intimate framing with the full vase visible.",
    detail: "Side profile view, eye-level with the vase, the narrow silhouette crisp against the plaster.",
  },
  swatchTemplate:
    "Extreme close-up texture of {{SWATCH_VARIATION}} on a smooth wheel-thrown surface, square crop, filling the entire frame. " +
    "The glaze surface and any subtle pooling or variation clearly visible. [STYLE]",
  lifestyle: {
    prompt:
      "Three small bud vases clustered on a sun-warmed marble shelf, each holding a single stem — " +
      "a sprig of olive, a wild iris, a stem of dried wheat. " +
      "Soft directional light from a window out of frame. The arrangement is intimate, almost still-life. [STYLE]",
    alt: "Three bud vases with single stems on a sunlit marble shelf.",
  },
  variants: [
    {
      color: "Indigo Bloom",
      baseVariation:
        "Glazed in deep cobalt blue with subtle tonal variation suggesting brushed application, " +
        "a faint glossy sheen catching the light at the shoulder.",
      swatchVariation: "deep cobalt-blue brushed glaze with faint tonal variation",
      heroAlt: "Floral Bud Vase in Indigo Bloom — deep cobalt glaze.",
      detailAlt: "Side profile of Indigo Bloom bud vase.",
      swatchAlt: "Indigo Bloom glaze swatch.",
    },
    {
      color: "Whiteware",
      baseVariation:
        "Glazed in soft creamy white with a satin matte finish, the wheel-throwing rings faintly visible " +
        "through the glaze on the body.",
      swatchVariation: "soft creamy white satin-matte glaze with faint throwing rings",
      heroAlt: "Floral Bud Vase in Whiteware — soft cream satin glaze.",
      detailAlt: "Side profile of Whiteware bud vase.",
      swatchAlt: "Whiteware glaze swatch.",
    },
    {
      color: "Saffron Vine",
      baseVariation:
        "Glazed in warm saffron-yellow with burnt-ochre flecks pooling near the base, " +
        "a soft sheen suggesting a well-fired tin glaze.",
      swatchVariation: "warm saffron-yellow glaze with burnt-ochre flecks",
      heroAlt: "Floral Bud Vase in Saffron Vine — saffron-yellow glaze with ochre flecks.",
      detailAlt: "Side profile of Saffron Vine bud vase.",
      swatchAlt: "Saffron Vine glaze swatch.",
    },
  ],
};

const TWJ_BUNDLE: ImageBundle = {
  basePrompt:
    "A handmade terracotta water jug, approximately 36cm tall with a pitcher form, twin curved handles, " +
    "and a slight pouring spout. Wheel-thrown with visible throwing rings on the exterior. Entirely unglazed. " +
    "Sitting on a warm stucco-white plaster surface. {{VIEW}} {{FINISH}} [STYLE]",
  variationKey: "FINISH",
  views: {
    hero: "Three-quarter angle view from slightly below eye-level, the full jug visible.",
    detail: "Side profile view, eye-level with the jug, sharp silhouette against the plaster.",
  },
  swatchTemplate:
    "Extreme close-up texture of {{SWATCH_VARIATION}} unglazed terracotta surface, square crop, filling the entire frame. " +
    "The clay's natural grain, the throwing rings, and firing variation clearly visible. [STYLE]",
  lifestyle: {
    prompt:
      "A rustic terracotta water jug on a stone garden table beside an enamel basin and a sprig of fresh thyme. " +
      "Warm late-afternoon light rakes across the surface, picking out the throwing rings on the exterior. " +
      "A linen napkin in muted ochre is folded loosely beside the jug. " +
      "Background hints at sun-bleached stone wall and Mediterranean foliage, softly out of focus. [STYLE]",
    alt: "Rustic terracotta water jug on a stone garden table with enamel basin and thyme.",
  },
  variants: [
    {
      color: null,
      baseVariation:
        "Warm natural terracotta orange-brown, with subtle tonal variation from the wood-firing process. " +
        "Each piece is one-of-a-kind, with distinctive scorch marks across the belly suggesting kiln-side contact.",
      swatchVariation: "warm natural terracotta with subtle wood-fired scorch markings",
      heroAlt: "Hand-thrown terracotta water jug, unglazed.",
      detailAlt: "Side profile of terracotta water jug showing throwing rings.",
      swatchAlt: "Natural terracotta finish swatch.",
    },
  ],
};

// ---------------------------------------------------------------------------
// Image bundles — new products
// ---------------------------------------------------------------------------

const CAV_BUNDLE: ImageBundle = {
  basePrompt:
    "A tall handmade ceramic amphora vase with a narrow neck, twin curved handles at the shoulder, and a tapered base. " +
    "The body is hand-carved with relief patterns running vertically from shoulder to belly. " +
    "Sitting on a warm stucco-white plaster surface. {{VIEW}} {{FINISH}} [STYLE]",
  variationKey: "FINISH",
  views: {
    hero: "Three-quarter angle view from slightly below eye-level, the full amphora visible with the carved relief catching the side light.",
    detail: "Close side view focusing on the carved relief pattern across the belly, the texture sharply lit.",
  },
  swatchTemplate:
    "Extreme close-up texture of {{SWATCH_VARIATION}} on a hand-carved ceramic surface, square crop, filling the entire frame. " +
    "The relief carving visibly catches raking light, the glaze pooling subtly in the recesses. [STYLE]",
  lifestyle: {
    prompt:
      "A tall amphora vase standing on a low travertine plinth in the corner of a sun-bleached terrace. " +
      "Bare branches of contorted hazel rise from its mouth, casting long shadows across the wall behind. " +
      "Late afternoon light rakes across the carved relief on the body. " +
      "A linen drape in warm off-white falls across the plinth. Background is softly out of focus, hinting at terracotta floor tiles. [STYLE]",
    alt: "Tall carved amphora vase with contorted hazel branches on a sun-bleached terrace.",
  },
  variants: [
    {
      color: "Sea Glass",
      baseVariation:
        "Glazed in pale watery sea-glass green with a soft satin sheen, the glaze pooling slightly darker in the carved relief, " +
        "giving the pattern a quiet depth. The overall tone reads almost translucent in the light.",
      swatchVariation: "pale watery sea-glass green satin glaze pooling in carved relief",
      heroAlt: "Carved Amphora Vase in Sea Glass — pale green glaze over hand-carved relief.",
      detailAlt: "Close-up of Sea Glass amphora's carved relief showing glaze pooling.",
      swatchAlt: "Sea Glass glaze swatch over carved relief.",
    },
    {
      color: "Volcano Black",
      baseVariation:
        "Glazed in deep matte volcanic black, the carved relief catching just enough raking light to define the pattern. " +
        "A subtle ash-grey rim on the upper edge of each carved line suggests a layered glaze fired hot.",
      swatchVariation: "deep matte volcanic black glaze with ash-grey rim on carved edges",
      heroAlt: "Carved Amphora Vase in Volcano Black — deep matte black glaze over carved relief.",
      detailAlt: "Close-up of Volcano Black amphora's carved relief in raking light.",
      swatchAlt: "Volcano Black glaze swatch over carved relief.",
    },
  ],
};

const MSV_BUNDLE: ImageBundle = {
  basePrompt:
    "A slim handmade porcelain stem vase, approximately 25cm tall with a tall straight cylindrical body, " +
    "narrow mouth, and a finely turned foot. Sitting on a warm stucco-white plaster surface. " +
    "{{VIEW}} {{GLAZE}} The piece is slender enough that the negative space around it feels generous. [STYLE]",
  variationKey: "GLAZE",
  views: {
    hero: "Three-quarter angle view from slightly above, the full vase visible, the slim silhouette centered.",
    detail: "Side profile view, eye-level with the vase, the silhouette crisp against the plaster.",
  },
  swatchTemplate:
    "Extreme close-up texture of {{SWATCH_VARIATION}} on a smooth porcelain surface, square crop, filling the entire frame. " +
    "The fine grain and satin sheen of high-fired porcelain clearly visible. [STYLE]",
  lifestyle: {
    prompt:
      "Three slim porcelain stem vases lined up on a sun-warmed travertine mantel, each holding a single tall stem — " +
      "a sprig of flowering rosemary, a stem of pale-cream ranunculus, a curled fiddlehead fern. " +
      "Soft directional light from a tall window. The composition is restrained and architectural. [STYLE]",
    alt: "Three Mediterranean stem vases with single stems on a travertine mantel.",
  },
  variants: [
    {
      color: "Mistral Blush",
      baseVariation:
        "Glazed in soft warm pink with a fine satin sheen, the color reading almost as a sun-warmed shell. " +
        "A barely-perceptible darker pooling at the foot suggests a gentle dip-glaze application.",
      swatchVariation: "soft warm pink satin porcelain glaze with darker pooling at the foot",
      heroAlt: "Mediterranean Stem Vase in Mistral Blush — soft pink porcelain.",
      detailAlt: "Side profile of Mistral Blush stem vase.",
      swatchAlt: "Mistral Blush porcelain glaze swatch.",
    },
    {
      color: "Cypress Shade",
      baseVariation:
        "Glazed in deep muted cypress-green with a matte finish, the surface a quiet uniform field of color. " +
        "Subtle vertical streaking suggests the brush application of a thin reduction glaze.",
      swatchVariation: "deep muted cypress-green matte glaze with subtle vertical brush streaks",
      heroAlt: "Mediterranean Stem Vase in Cypress Shade — deep matte green porcelain.",
      detailAlt: "Side profile of Cypress Shade stem vase.",
      swatchAlt: "Cypress Shade porcelain glaze swatch.",
    },
    {
      color: "Sandstone Mist",
      baseVariation:
        "Glazed in warm cream-beige with a chalky matte finish, the surface evoking dry coastal sandstone. " +
        "A faint speckle of slightly darker iron flecks scattered across the body.",
      swatchVariation: "warm cream-beige chalky matte glaze with fine darker iron speckles",
      heroAlt: "Mediterranean Stem Vase in Sandstone Mist — warm cream matte porcelain.",
      detailAlt: "Side profile of Sandstone Mist stem vase.",
      swatchAlt: "Sandstone Mist porcelain glaze swatch.",
    },
  ],
};

const HCGU_BUNDLE: ImageBundle = {
  basePrompt:
    "A hand-coiled earthenware garden urn with a wide rounded body, an open mouth, and a low pedestal foot. " +
    "The surface bears sgraffito decoration — patterns carved through a top slip layer to reveal the darker clay beneath. " +
    "Sitting on a warm stucco-white plaster surface. {{VIEW}} {{DECORATION}} [STYLE]",
  variationKey: "DECORATION",
  views: {
    hero: "Three-quarter angle view from slightly above, the full urn visible with the sgraffito pattern clearly readable on the belly.",
    detail: "Close side view focused on the sgraffito decoration, the carved lines sharply defined.",
  },
  swatchTemplate:
    "Extreme close-up texture of {{SWATCH_VARIATION}} on a hand-coiled earthenware surface, square crop, filling the entire frame. " +
    "Sgraffito carving lines clearly visible with the darker clay showing through the lighter top slip. [STYLE]",
  lifestyle: {
    prompt:
      "A wide-bellied garden urn set on a flagstone patio, planted with a single mature rosemary bush spilling over the rim. " +
      "Late-afternoon Mediterranean light catches the sgraffito pattern on the body. " +
      "A scattering of dried bay leaves rests on the flagstones nearby. " +
      "Background hints at sun-bleached stone wall and an olive tree, softly out of focus. [STYLE]",
    alt: "Hand-coiled garden urn with rosemary on a flagstone patio.",
  },
  variants: [
    {
      color: "Aegean Sun",
      baseVariation:
        "Top slip in warm golden ochre, sgraffito-carved with stylized wave patterns and small sunbursts " +
        "revealing the darker earthen-red clay beneath. The decoration wraps the belly in a continuous band.",
      swatchVariation: "warm golden ochre slip carved with wave-pattern sgraffito revealing red earthen clay beneath",
      heroAlt: "Hand-Coiled Garden Urn in Aegean Sun — ochre slip with wave sgraffito.",
      detailAlt: "Close-up of Aegean Sun urn showing carved wave sgraffito decoration.",
      swatchAlt: "Aegean Sun sgraffito decoration swatch.",
    },
    {
      color: "Slate Tide",
      baseVariation:
        "Top slip in deep slate blue-grey, sgraffito-carved with branching botanical motifs " +
        "revealing the warm terracotta clay beneath. Carving is loose and gestural, like brush calligraphy.",
      swatchVariation: "deep slate blue-grey slip carved with botanical sgraffito revealing terracotta clay beneath",
      heroAlt: "Hand-Coiled Garden Urn in Slate Tide — slate slip with botanical sgraffito.",
      detailAlt: "Close-up of Slate Tide urn showing carved botanical sgraffito.",
      swatchAlt: "Slate Tide sgraffito decoration swatch.",
    },
  ],
};

// ---------------------------------------------------------------------------
// Image bundles — additional new products
// ---------------------------------------------------------------------------

const SNBV_BUNDLE: ImageBundle = {
  basePrompt:
    "A slim handmade stoneware bottle vase, approximately 28cm tall, a wheel-thrown narrow body with a slender neck that pinches inward before opening into a small flared lip, " +
    "sitting upright on a warm stucco-white plaster surface. {{VIEW}} {{GLAZE}} [STYLE]",
  variationKey: "GLAZE",
  views: {
    hero: "Three-quarter angle view from slightly above, the slim silhouette and the flared lip both visible.",
    detail: "Side profile view, eye-level with the vase, the silhouette crisp against the plaster, the pinched neck reading clearly.",
  },
  swatchTemplate:
    "Extreme close-up texture of {{SWATCH_VARIATION}} on a smooth wheel-thrown stoneware surface, square crop, filling the entire frame. [STYLE]",
  lifestyle: {
    prompt:
      "A slim bottle vase on a low cedar shelf holding a single stem of dried wheat, the silhouette throwing a long quiet shadow on the wall behind. " +
      "A worn leatherbound book lies flat beside it. Late-afternoon Mediterranean light. [STYLE]",
    alt: "Slim bottle vase with a stem of dried wheat on a cedar shelf.",
  },
  variants: [
    {
      color: "Bottle Green",
      baseVariation: "Glazed in a deep transparent bottle-green with a glossy sheen, slightly darker pooling at the foot.",
      swatchVariation: "deep transparent bottle-green glossy glaze",
      heroAlt: "Slim Neck Bottle Vase in Bottle Green — deep green stoneware bottle vase.",
      detailAlt: "Side profile of Bottle Green bottle vase.",
      swatchAlt: "Bottle Green glaze swatch.",
    },
    {
      color: "Sun-Dried Lavender",
      baseVariation: "Glazed in a soft sun-dried lavender with a chalky matte finish, faint cream undertones showing through.",
      swatchVariation: "soft sun-dried lavender matte glaze with faint cream undertones",
      heroAlt: "Slim Neck Bottle Vase in Sun-Dried Lavender — lavender stoneware bottle vase.",
      detailAlt: "Side profile of Sun-Dried Lavender bottle vase.",
      swatchAlt: "Sun-Dried Lavender glaze swatch.",
    },
    {
      color: "Bisque",
      baseVariation: "Glazed in a warm bisque-cream with a satin matte finish, the wheel-throwing rings faintly visible through the glaze.",
      swatchVariation: "warm bisque-cream satin matte glaze with faint visible throwing rings",
      heroAlt: "Slim Neck Bottle Vase in Bisque — bisque-cream stoneware bottle vase.",
      detailAlt: "Side profile of Bisque bottle vase.",
      swatchAlt: "Bisque glaze swatch.",
    },
  ],
};

const WMPV_BUNDLE: ImageBundle = {
  basePrompt:
    "A wide-mouth pebble-shaped ceramic vase, approximately 22cm tall and 28cm at its widest, with a squat rounded form and a wide low opening, " +
    "sitting on a warm stucco-white plaster surface. The form reads almost like a river-smoothed pebble. {{VIEW}} {{GLAZE}} [STYLE]",
  variationKey: "GLAZE",
  views: {
    hero: "Three-quarter angle view from slightly above, the wide mouth and pebble silhouette both readable.",
    detail: "Side profile view, eye-level with the vase, the squat pebble form sharply outlined against the plaster.",
  },
  swatchTemplate:
    "Extreme close-up texture of {{SWATCH_VARIATION}} on a rounded ceramic surface, square crop, filling the entire frame. [STYLE]",
  lifestyle: {
    prompt:
      "A wide pebble vase set on a flagstone hearth, brimming with a loose arrangement of pampas grass and dried hydrangea. " +
      "Late-afternoon light spills across the stone. A folded charcoal-grey wool throw lies bunched nearby. [STYLE]",
    alt: "Pebble vase with pampas and dried hydrangea on a flagstone hearth.",
  },
  variants: [
    {
      color: "Pebble Grey",
      baseVariation: "Glazed in a layered pebble-grey with subtle darker mottling like a river-smoothed stone, satin finish.",
      swatchVariation: "layered pebble-grey satin glaze with subtle darker mottling",
      heroAlt: "Wide-Mouth Pebble Vase in Pebble Grey — grey stoneware pebble vase.",
      detailAlt: "Side profile of Pebble Grey pebble vase.",
      swatchAlt: "Pebble Grey glaze swatch.",
    },
    {
      color: "Driftglass Blue",
      baseVariation: "Glazed in a soft sea-driftglass blue-green with translucent layering and a barely-perceptible cream rim at the mouth.",
      swatchVariation: "soft sea-driftglass blue-green translucent glaze with cream rim",
      heroAlt: "Wide-Mouth Pebble Vase in Driftglass Blue — blue-green stoneware pebble vase.",
      detailAlt: "Side profile of Driftglass Blue pebble vase.",
      swatchAlt: "Driftglass Blue glaze swatch.",
    },
    {
      color: "Bleached Linen",
      baseVariation: "Glazed in a warm bleached-linen cream with a chalky matte finish and faint vertical brushed application marks.",
      swatchVariation: "warm bleached-linen cream chalky matte glaze with faint vertical brush marks",
      heroAlt: "Wide-Mouth Pebble Vase in Bleached Linen — cream stoneware pebble vase.",
      detailAlt: "Side profile of Bleached Linen pebble vase.",
      swatchAlt: "Bleached Linen glaze swatch.",
    },
  ],
};

const TCLV_BUNDLE: ImageBundle = {
  basePrompt:
    "A tall calla-lily-shaped porcelain vase, approximately 50cm tall, with a long slender stem-like body that flares dramatically into a trumpet at the top, " +
    "sitting on a warm stucco-white plaster surface. {{VIEW}} {{GLAZE}} [STYLE]",
  variationKey: "GLAZE",
  views: {
    hero: "Three-quarter angle view from slightly below eye-level, the full sculptural silhouette and the trumpet flare visible.",
    detail: "Side profile view focused on the upper third, the flared trumpet sharply outlined against the plaster.",
  },
  swatchTemplate:
    "Extreme close-up texture of {{SWATCH_VARIATION}} on a smooth porcelain surface, square crop, filling the entire frame. [STYLE]",
  lifestyle: {
    prompt:
      "A tall calla lily vase set against a textured plaster wall holding three white calla lilies on long stems. " +
      "Soft morning Mediterranean light catches the curve of the trumpet. Polished travertine floor below. [STYLE]",
    alt: "Tall calla lily vase with white calla lilies against a plaster wall.",
  },
  variants: [
    {
      color: "Calla Cream",
      baseVariation: "Glazed in a pure calla-lily cream with a soft satin sheen and subtle deeper pooling along the inner trumpet.",
      swatchVariation: "pure calla-lily cream satin glaze with deeper pooling at trumpet interior",
      heroAlt: "Tall Calla Lily Vase in Calla Cream — calla-cream porcelain vase.",
      detailAlt: "Side profile of Calla Cream vase showing trumpet flare.",
      swatchAlt: "Calla Cream glaze swatch.",
    },
    {
      color: "Stormcloud Indigo",
      baseVariation: "Glazed in a deep stormcloud indigo with subtle lighter brush variation suggesting gathering clouds, the trumpet interior almost black.",
      swatchVariation: "deep stormcloud indigo glaze with lighter brush variation and dark trumpet interior",
      heroAlt: "Tall Calla Lily Vase in Stormcloud Indigo — deep indigo porcelain vase.",
      detailAlt: "Side profile of Stormcloud Indigo vase showing trumpet flare.",
      swatchAlt: "Stormcloud Indigo glaze swatch.",
    },
    {
      color: "Iris Veil",
      baseVariation: "Glazed in a soft translucent iris-violet that deepens along the trumpet edge, the body fading gently to a paler lilac at the foot.",
      swatchVariation: "translucent iris-violet glaze gradient from deeper edge to paler lilac base",
      heroAlt: "Tall Calla Lily Vase in Iris Veil — iris-violet porcelain vase.",
      detailAlt: "Side profile of Iris Veil vase showing trumpet flare.",
      swatchAlt: "Iris Veil glaze swatch.",
    },
  ],
};

const HPBV_BUNDLE: ImageBundle = {
  basePrompt:
    "A small hand-pinched ceramic bud vase, approximately 12cm tall, with an irregular pinched-from-the-thumb silhouette and a tight little opening, " +
    "sitting on a warm stucco-white plaster surface. Faint thumbprint marks visible on the body. {{VIEW}} {{GLAZE}} [STYLE]",
  variationKey: "GLAZE",
  views: {
    hero: "Three-quarter angle view from slightly above, intimate framing, the pinched form's irregular silhouette and thumbprint marks both visible.",
    detail: "Side profile view, eye-level, the silhouette and thumbprints sharply lit against the plaster.",
  },
  swatchTemplate:
    "Extreme close-up texture of {{SWATCH_VARIATION}} on a hand-pinched ceramic surface, square crop, filling the entire frame. Faint thumbprint hollows form gentle ridges. [STYLE]",
  lifestyle: {
    prompt:
      "Three small pinched bud vases huddled on a wide windowsill, each holding a single small wildflower stem — a chamomile bloom, a sprig of borage, a single lavender stalk. " +
      "Soft morning Mediterranean light. The grouping reads intimate and almost ceremonial. [STYLE]",
    alt: "Three hand-pinched bud vases with wildflowers on a sunlit windowsill.",
  },
  variants: [
    {
      color: "Pinch Rose",
      baseVariation: "Glazed in a soft dusty pinch-rose with the thumbprint hollows catching a slightly deeper rose, a satin matte finish.",
      swatchVariation: "soft dusty pinch-rose satin matte glaze with deeper pooling in thumbprint hollows",
      heroAlt: "Hand-Pinched Bud Vase in Pinch Rose — dusty rose pinch-pot ceramic.",
      detailAlt: "Side profile of Pinch Rose bud vase showing thumbprints.",
      swatchAlt: "Pinch Rose glaze swatch.",
    },
    {
      color: "Pinch Stone",
      baseVariation: "Glazed in a warm pinch-stone grey-beige with the thumbprint hollows catching a deeper smoky tone, a chalky matte finish.",
      swatchVariation: "warm pinch-stone grey-beige chalky matte glaze with deeper hollows",
      heroAlt: "Hand-Pinched Bud Vase in Pinch Stone — stone-grey pinch-pot ceramic.",
      detailAlt: "Side profile of Pinch Stone bud vase showing thumbprints.",
      swatchAlt: "Pinch Stone glaze swatch.",
    },
    {
      color: "Pinch Olive",
      baseVariation: "Glazed in a muted pinch-olive green with the thumbprint hollows catching a deeper forest tone, a satin finish.",
      swatchVariation: "muted pinch-olive green satin glaze with deeper forest tone in hollows",
      heroAlt: "Hand-Pinched Bud Vase in Pinch Olive — olive pinch-pot ceramic.",
      detailAlt: "Side profile of Pinch Olive bud vase showing thumbprints.",
      swatchAlt: "Pinch Olive glaze swatch.",
    },
  ],
};

const BOJ_BUNDLE: ImageBundle = {
  basePrompt:
    "A banded earthenware olive jar, approximately 38cm tall, with a rounded amphora-like belly, a short straight neck, and two thick horizontal painted bands wrapping the shoulder and the foot. " +
    "Sitting on a warm stucco-white plaster surface. {{VIEW}} {{DECORATION}} [STYLE]",
  variationKey: "DECORATION",
  views: {
    hero: "Three-quarter angle view from slightly below eye-level, the full jar visible with the painted shoulder and foot bands reading clearly.",
    detail: "Close side view focused on the upper band crossing the shoulder, the brushwork sharply lit.",
  },
  swatchTemplate:
    "Extreme close-up texture of {{SWATCH_VARIATION}} on a curved earthenware surface, square crop, filling the entire frame. Hand-painted band brushwork crosses the lower portion. [STYLE]",
  lifestyle: {
    prompt:
      "A banded olive jar standing on terracotta floor tiles in the corner of a sun-bleached pantry, brimming with long sprigs of bay laurel. " +
      "A wooden olive-oil scoop leans against the jar. Soft midday Mediterranean light. [STYLE]",
    alt: "Banded olive jar with bay laurel sprigs in a sun-bleached pantry.",
  },
  variants: [
    {
      color: "Olive Brine",
      baseVariation: "Pale buff earthenware body with two thick deep olive-green hand-painted bands at the shoulder and foot, the brushstrokes visibly loose.",
      swatchVariation: "deep olive-green hand-painted band on pale buff earthenware",
      heroAlt: "Banded Olive Jar in Olive Brine — deep olive bands on buff earthenware.",
      detailAlt: "Close view of Olive Brine jar showing brushed shoulder band.",
      swatchAlt: "Olive Brine band swatch.",
    },
    {
      color: "Amphora Red",
      baseVariation: "Warm terracotta earthenware body with two thick deep oxblood hand-painted bands at the shoulder and foot, the brushstrokes loose and confident.",
      swatchVariation: "deep oxblood hand-painted band on warm terracotta earthenware",
      heroAlt: "Banded Olive Jar in Amphora Red — oxblood bands on terracotta earthenware.",
      detailAlt: "Close view of Amphora Red jar showing brushed shoulder band.",
      swatchAlt: "Amphora Red band swatch.",
    },
    {
      color: "Sun-Faded Cream",
      baseVariation: "Pale earthenware body with two thick sun-faded cream hand-painted bands at the shoulder and foot, the bands barely a shade lighter than the body so the effect reads as ghostly.",
      swatchVariation: "sun-faded cream hand-painted band on pale earthenware, low contrast",
      heroAlt: "Banded Olive Jar in Sun-Faded Cream — pale ghostly bands on earthenware.",
      detailAlt: "Close view of Sun-Faded Cream jar showing brushed shoulder band.",
      swatchAlt: "Sun-Faded Cream band swatch.",
    },
  ],
};

const BRV_BUNDLE: ImageBundle = {
  basePrompt:
    "A cylindrical brushed-reed ceramic vase, approximately 30cm tall and 12cm in diameter, with hand-painted vertical reed-like brushstrokes running floor to rim. " +
    "Sitting on a warm stucco-white plaster surface. {{VIEW}} {{DECORATION}} [STYLE]",
  variationKey: "DECORATION",
  views: {
    hero: "Three-quarter angle view from slightly above, the full vase visible with the vertical reed brushstrokes reading clearly across the body.",
    detail: "Close side view focused on the painted reeds in the middle of the body, individual brushstrokes sharply lit.",
  },
  swatchTemplate:
    "Extreme close-up texture of {{SWATCH_VARIATION}} on a cylindrical ceramic surface, square crop, filling the entire frame. Vertical reed-like brushstrokes run across the frame. [STYLE]",
  lifestyle: {
    prompt:
      "A brushed-reed cylinder vase on a low travertine shelf, holding a loose vertical bundle of dried lake reeds and one single white anemone bloom near the top. " +
      "Soft late-morning Mediterranean light. A flat woven raffia mat is folded beneath the vase. [STYLE]",
    alt: "Brushed reed cylinder vase with reeds and one anemone on a travertine shelf.",
  },
  variants: [
    {
      color: "Reed Green",
      baseVariation: "Pale ivory body with vertical brushstrokes in muted reed-green running floor to rim, brushstrokes loose and varied in thickness.",
      swatchVariation: "muted reed-green vertical brushstrokes on pale ivory",
      heroAlt: "Brushed Reed Vase in Reed Green — reed-green vertical brushwork on ivory.",
      detailAlt: "Close view of Reed Green vase showing brushed reeds.",
      swatchAlt: "Reed Green brushwork swatch.",
    },
    {
      color: "Bamboo Tan",
      baseVariation: "Pale ivory body with vertical brushstrokes in warm bamboo-tan running floor to rim, occasional darker amber tipping on individual reed strokes.",
      swatchVariation: "warm bamboo-tan vertical brushstrokes on pale ivory with darker amber tips",
      heroAlt: "Brushed Reed Vase in Bamboo Tan — bamboo-tan vertical brushwork on ivory.",
      detailAlt: "Close view of Bamboo Tan vase showing brushed reeds.",
      swatchAlt: "Bamboo Tan brushwork swatch.",
    },
    {
      color: "Slate Reed",
      baseVariation: "Pale ivory body with vertical brushstrokes in cool slate-grey running floor to rim, the strokes uniformly thin and quietly understated.",
      swatchVariation: "cool slate-grey vertical brushstrokes on pale ivory, uniformly thin",
      heroAlt: "Brushed Reed Vase in Slate Reed — slate-grey vertical brushwork on ivory.",
      detailAlt: "Close view of Slate Reed vase showing brushed reeds.",
      swatchAlt: "Slate Reed brushwork swatch.",
    },
  ],
};

const FTV_BUNDLE: ImageBundle = {
  basePrompt:
    "A footed trumpet vase, approximately 35cm tall, with a wide flared trumpet bowl rising from a slender stem and a turned circular foot. " +
    "Wheel-thrown porcelain. Sitting on a warm stucco-white plaster surface. {{VIEW}} {{GLAZE}} [STYLE]",
  variationKey: "GLAZE",
  views: {
    hero: "Three-quarter angle view from slightly below eye-level, the trumpet, stem, and foot all clearly visible.",
    detail: "Side profile view focused on the junction of stem and trumpet, the curve sharply outlined.",
  },
  swatchTemplate:
    "Extreme close-up texture of {{SWATCH_VARIATION}} on a curved porcelain surface, square crop, filling the entire frame. [STYLE]",
  lifestyle: {
    prompt:
      "A footed trumpet vase on a polished mahogany side-table holding a generous spray of soft-pink garden roses and silver eucalyptus. " +
      "Late-afternoon Mediterranean light through linen curtains. A pair of leatherbound books stacked behind. [STYLE]",
    alt: "Footed trumpet vase with garden roses on a mahogany side-table.",
  },
  variants: [
    {
      color: "Trumpet Gold",
      baseVariation: "Glazed in a warm transparent honey-gold with a high gloss, the trumpet interior catching a brighter amber.",
      swatchVariation: "warm transparent honey-gold glossy glaze with brighter amber pooling",
      heroAlt: "Footed Trumpet Vase in Trumpet Gold — honey-gold porcelain trumpet vase.",
      detailAlt: "Side profile of Trumpet Gold vase showing stem-to-trumpet curve.",
      swatchAlt: "Trumpet Gold glaze swatch.",
    },
    {
      color: "Trumpet Cobalt",
      baseVariation: "Glazed in a deep saturated cobalt with a high gloss, the trumpet interior catching a brighter cerulean.",
      swatchVariation: "deep saturated cobalt glossy glaze with brighter cerulean trumpet interior",
      heroAlt: "Footed Trumpet Vase in Trumpet Cobalt — cobalt porcelain trumpet vase.",
      detailAlt: "Side profile of Trumpet Cobalt vase showing stem-to-trumpet curve.",
      swatchAlt: "Trumpet Cobalt glaze swatch.",
    },
    {
      color: "Trumpet Cream",
      baseVariation: "Glazed in a warm trumpet-cream with a satin matte finish, the curve of the trumpet softly highlighted in light cream.",
      swatchVariation: "warm trumpet-cream satin matte glaze with soft highlights along the curve",
      heroAlt: "Footed Trumpet Vase in Trumpet Cream — cream porcelain trumpet vase.",
      detailAlt: "Side profile of Trumpet Cream vase showing stem-to-trumpet curve.",
      swatchAlt: "Trumpet Cream glaze swatch.",
    },
  ],
};

const THLC_BUNDLE: ImageBundle = {
  basePrompt:
    "A twin-handled loving-cup vase, approximately 26cm tall, with a squat goblet form, two large symmetric S-curved handles, and a turned foot. " +
    "Hand-thrown stoneware with hand-applied glaze. Sitting on a warm stucco-white plaster surface. {{VIEW}} {{GLAZE}} [STYLE]",
  variationKey: "GLAZE",
  views: {
    hero: "Three-quarter angle view from slightly below eye-level, both S-curved handles visible in profile, the whole sculptural silhouette readable.",
    detail: "Side profile view focused on one S-handle, the curve sharply outlined against the plaster.",
  },
  swatchTemplate:
    "Extreme close-up texture of {{SWATCH_VARIATION}} on a stoneware surface, square crop, filling the entire frame. [STYLE]",
  lifestyle: {
    prompt:
      "A twin-handled loving-cup vase on a sideboard, holding a low loose arrangement of garden hydrangea and trailing ivy. " +
      "Soft Mediterranean afternoon light filters across the wall. Two heavy framed prints lean against the wall behind. [STYLE]",
    alt: "Twin-handled loving-cup vase with hydrangea and ivy on a sideboard.",
  },
  variants: [
    {
      color: "Heirloom Pewter",
      baseVariation: "Glazed in a soft heirloom-pewter grey with a satin sheen, the handle curves catching slightly brighter silvery highlights.",
      swatchVariation: "soft heirloom-pewter grey satin glaze with brighter highlights on raised curves",
      heroAlt: "Twin-Handled Loving Cup in Heirloom Pewter — pewter-grey stoneware loving cup.",
      detailAlt: "Side profile of Heirloom Pewter loving cup showing S-handle.",
      swatchAlt: "Heirloom Pewter glaze swatch.",
    },
    {
      color: "Heirloom Rose",
      baseVariation: "Glazed in a soft heirloom-rose pink with a satin sheen and faint cream variation, the handle curves catching warmer pink highlights.",
      swatchVariation: "soft heirloom-rose pink satin glaze with warmer highlights on curves",
      heroAlt: "Twin-Handled Loving Cup in Heirloom Rose — rose-pink stoneware loving cup.",
      detailAlt: "Side profile of Heirloom Rose loving cup showing S-handle.",
      swatchAlt: "Heirloom Rose glaze swatch.",
    },
    {
      color: "Heirloom Ivory",
      baseVariation: "Glazed in a warm heirloom-ivory cream with a chalky matte finish and very faint vertical variation, the handles catching slightly brighter ivory.",
      swatchVariation: "warm heirloom-ivory chalky matte glaze with faint vertical variation",
      heroAlt: "Twin-Handled Loving Cup in Heirloom Ivory — ivory-cream stoneware loving cup.",
      detailAlt: "Side profile of Heirloom Ivory loving cup showing S-handle.",
      swatchAlt: "Heirloom Ivory glaze swatch.",
    },
  ],
};

const SCV_BUNDLE: ImageBundle = {
  basePrompt:
    "A sgraffito-carved cylinder vase, approximately 34cm tall and 14cm in diameter, a clean cylindrical form with carved-through-slip decoration wrapping the body. " +
    "Sitting on a warm stucco-white plaster surface. {{VIEW}} {{DECORATION}} [STYLE]",
  variationKey: "DECORATION",
  views: {
    hero: "Three-quarter angle view from slightly above, the full cylinder visible with the carved decoration reading clearly across the body.",
    detail: "Close side view focused on the carved pattern in the central portion of the cylinder, the sgraffito lines sharply defined.",
  },
  swatchTemplate:
    "Extreme close-up texture of {{SWATCH_VARIATION}} on a sgraffito-carved cylindrical ceramic surface, square crop, filling the entire frame. Carved lines reveal contrasting clay beneath. [STYLE]",
  lifestyle: {
    prompt:
      "A sgraffito cylinder vase on a low concrete plinth in a sun-bleached patio corner, holding a tall spray of dried wild grasses. " +
      "Late-afternoon light rakes across the carved decoration on the body. Pale stone wall behind, softly out of focus. [STYLE]",
    alt: "Sgraffito cylinder vase with dried wild grasses on a concrete plinth.",
  },
  variants: [
    {
      color: "Sgraffito Indigo",
      baseVariation: "Top slip in deep indigo, sgraffito-carved with a wrapping band of geometric chevrons revealing the bone-white clay beneath.",
      swatchVariation: "deep indigo slip carved with geometric chevron sgraffito revealing bone-white clay",
      heroAlt: "Sgraffito Cylinder Vase in Sgraffito Indigo — indigo slip carved with chevrons.",
      detailAlt: "Close view of Sgraffito Indigo cylinder showing chevron decoration.",
      swatchAlt: "Sgraffito Indigo decoration swatch.",
    },
    {
      color: "Sgraffito Coral",
      baseVariation: "Top slip in warm coral, sgraffito-carved with a wrapping band of trailing botanical vines revealing the cream clay beneath.",
      swatchVariation: "warm coral slip carved with trailing botanical vine sgraffito revealing cream clay",
      heroAlt: "Sgraffito Cylinder Vase in Sgraffito Coral — coral slip carved with botanical vines.",
      detailAlt: "Close view of Sgraffito Coral cylinder showing botanical decoration.",
      swatchAlt: "Sgraffito Coral decoration swatch.",
    },
    {
      color: "Sgraffito Forest",
      baseVariation: "Top slip in deep forest-green, sgraffito-carved with a wrapping band of leaping deer silhouettes revealing the warm terracotta clay beneath.",
      swatchVariation: "deep forest-green slip carved with leaping deer sgraffito revealing terracotta clay",
      heroAlt: "Sgraffito Cylinder Vase in Sgraffito Forest — forest-green slip carved with deer.",
      detailAlt: "Close view of Sgraffito Forest cylinder showing deer decoration.",
      swatchAlt: "Sgraffito Forest decoration swatch.",
    },
  ],
};

const CSJ_BUNDLE: ImageBundle = {
  basePrompt:
    "A wide-bellied hand-coiled storage jar, approximately 40cm tall with a rounded belly, a short neck, and a wide open mouth. " +
    "The jar shows subtle horizontal ridges from the coil construction. Sitting on a warm stucco-white plaster surface. {{VIEW}} {{FINISH}} [STYLE]",
  variationKey: "FINISH",
  views: {
    hero: "Three-quarter angle view from slightly below eye-level, the full belly and the wide mouth both readable, coil ridges catching the light.",
    detail: "Side profile view focused on the belly, the horizontal coil ridges sharply outlined against the plaster.",
  },
  swatchTemplate:
    "Extreme close-up texture of {{SWATCH_VARIATION}} on a hand-coiled ceramic surface, square crop, filling the entire frame. Horizontal coil ridges run across the frame. [STYLE]",
  lifestyle: {
    prompt:
      "A wide-bellied coiled storage jar on a sun-warmed pantry floor of unglazed terracotta tiles, partly covered by a folded linen cloth weighted with a small smooth river stone. " +
      "Soft afternoon Mediterranean light spills through a high window. [STYLE]",
    alt: "Wide-bellied coiled storage jar on a sun-warmed pantry floor.",
  },
  variants: [
    {
      color: "Olive Oil Amber",
      baseVariation: "Glazed in a transparent olive-oil amber that pools darker into the horizontal coil ridges, the rim catching a deeper amber pool.",
      swatchVariation: "transparent olive-oil amber glaze pooling darker in coil ridges",
      heroAlt: "Coiled Storage Jar in Olive Oil Amber — amber-glazed coiled storage jar.",
      detailAlt: "Side profile of Olive Oil Amber jar showing coil ridges.",
      swatchAlt: "Olive Oil Amber glaze swatch.",
    },
    {
      color: "Wine Stain",
      baseVariation: "Glazed in a deep transparent wine-stain burgundy that pools darker into the coil ridges, the rim with a darker burgundy crown.",
      swatchVariation: "deep transparent wine-burgundy glaze pooling in coil ridges",
      heroAlt: "Coiled Storage Jar in Wine Stain — wine-burgundy coiled storage jar.",
      detailAlt: "Side profile of Wine Stain jar showing coil ridges.",
      swatchAlt: "Wine Stain glaze swatch.",
    },
    {
      color: "Flour Sack",
      baseVariation: "Unglazed warm-cream raw stoneware finish, the horizontal coil ridges and faint fingerprint marks across the body fully visible.",
      swatchVariation: "warm-cream unglazed raw stoneware with visible coil ridges and faint fingerprints",
      heroAlt: "Coiled Storage Jar in Flour Sack — unglazed cream coiled storage jar.",
      detailAlt: "Side profile of Flour Sack jar showing coil ridges and fingerprints.",
      swatchAlt: "Flour Sack finish swatch.",
    },
  ],
};

// ---------------------------------------------------------------------------
// Product definitions (DB + image bundle)
// ---------------------------------------------------------------------------

type ProductDef = {
  name: string;
  attributes: Record<string, AttrValue>;
  variants: { skuSuffix: string; price: number; attributes: Record<string, AttrValue> }[];
  imageBundle: ImageBundle;
};

// A product has a finish axis when its variants carry a `finish` attribute
// (added by withFinishes). Such products get matte + glossy image slots.
const hasFinishAxis = (p: ProductDef) =>
  p.variants.some((v) => v.attributes.finish !== undefined);

const PRODUCTS: ProductDef[] = [
  // -------------------------------------------------------------------------
  // 1. Bulbous Hand-Painted Vase — multi-axis (2 colors x 2 sizes)
  // -------------------------------------------------------------------------
  {
    name: "Bulbous Hand-Painted Vase",
    attributes: {
      material:      text("Stoneware"),
      technique:     text("Hand-painted wheel-thrown"),
      origin_region: text("Southern Portugal"),
      form:          text("Bulbous, twin-handled"),
      watertight:    bool(true),
      handmade:      bool(true),
      one_of_a_kind: bool(false),
    },
    variants: withFinishes([
      { skuSuffix: "IND-M", price: 185.00, attributes: { color: text("Indigo Bloom"), size: text("Medium"), height_cm: num(32), width_cm: num(22), weight_g: num(2400) } },
      { skuSuffix: "IND-L", price: 245.00, attributes: { color: text("Indigo Bloom"), size: text("Large"),  height_cm: num(42), width_cm: num(28), weight_g: num(3800) } },
      { skuSuffix: "OLV-M", price: 185.00, attributes: { color: text("Olive Branch"), size: text("Medium"), height_cm: num(32), width_cm: num(22), weight_g: num(2400) } },
      { skuSuffix: "OLV-L", price: 245.00, attributes: { color: text("Olive Branch"), size: text("Large"),  height_cm: num(42), width_cm: num(28), weight_g: num(3800) } },
    ]),
    imageBundle: BHPV_BUNDLE,
  },

  // -------------------------------------------------------------------------
  // 2. Floral Bud Vase — single-axis (3 colors, no size axis)
  // -------------------------------------------------------------------------
  {
    name: "Floral Bud Vase",
    attributes: {
      material:      text("Stoneware"),
      technique:     text("Wheel-thrown hand-glazed"),
      origin_region: text("Coastal Portugal"),
      form:          text("Bud vase, narrow neck"),
      watertight:    bool(true),
      handmade:      bool(true),
      one_of_a_kind: bool(false),
    },
    variants: withFinishes([
      { skuSuffix: "IND", price: 64.00, attributes: { color: text("Indigo Bloom"), height_cm: num(18), width_cm: num(9), weight_g: num(520) } },
      { skuSuffix: "WHT", price: 58.00, attributes: { color: text("Whiteware"),    height_cm: num(18), width_cm: num(9), weight_g: num(520) } },
      { skuSuffix: "SAF", price: 68.00, attributes: { color: text("Saffron Vine"), height_cm: num(18), width_cm: num(9), weight_g: num(520) } },
    ]),
    imageBundle: FBV_BUNDLE,
  },

  // -------------------------------------------------------------------------
  // 3. Terracotta Water Jug — one-of-a-kind (1 variant, no color/size)
  // -------------------------------------------------------------------------
  {
    name: "Terracotta Water Jug",
    attributes: {
      material:      text("Terracotta"),
      technique:     text("Wheel-thrown unglazed"),
      origin_region: text("Alentejo Portugal"),
      form:          text("Pitcher, twin-handled"),
      watertight:    bool(true),
      handmade:      bool(true),
      one_of_a_kind: bool(true),
    },
    variants: [
      { skuSuffix: "001", price: 55.00, attributes: { height_cm: num(36), width_cm: num(24), weight_g: num(2100) } },
    ],
    imageBundle: TWJ_BUNDLE,
  },

  // -------------------------------------------------------------------------
  // 4. Carved Amphora Vase — multi-axis (2 colors x 2 sizes), hand-carved relief
  // -------------------------------------------------------------------------
  {
    name: "Carved Amphora Vase",
    attributes: {
      material:      text("Stoneware"),
      technique:     text("Hand-carved relief"),
      origin_region: text("Northern Portugal"),
      form:          text("Amphora, narrow neck, twin-handled"),
      watertight:    bool(true),
      handmade:      bool(true),
      one_of_a_kind: bool(false),
    },
    variants: withFinishes([
      { skuSuffix: "SEA-M", price: 220.00, attributes: { color: text("Sea Glass"),    size: text("Medium"), height_cm: num(45), width_cm: num(24), weight_g: num(3400) } },
      { skuSuffix: "SEA-L", price: 310.00, attributes: { color: text("Sea Glass"),    size: text("Large"),  height_cm: num(60), width_cm: num(30), weight_g: num(5200) } },
      { skuSuffix: "VOL-M", price: 230.00, attributes: { color: text("Volcano Black"), size: text("Medium"), height_cm: num(45), width_cm: num(24), weight_g: num(3400) } },
      { skuSuffix: "VOL-L", price: 320.00, attributes: { color: text("Volcano Black"), size: text("Large"),  height_cm: num(60), width_cm: num(30), weight_g: num(5200) } },
    ]),
    imageBundle: CAV_BUNDLE,
  },

  // -------------------------------------------------------------------------
  // 5. Mediterranean Stem Vase — single-axis (3 colors, no size axis), porcelain
  // -------------------------------------------------------------------------
  {
    name: "Mediterranean Stem Vase",
    attributes: {
      material:      text("Porcelain"),
      technique:     text("Slip-cast hand-finished"),
      origin_region: text("Andalusia Spain"),
      form:          text("Cylinder stem vase"),
      watertight:    bool(true),
      handmade:      bool(true),
      one_of_a_kind: bool(false),
    },
    variants: withFinishes([
      { skuSuffix: "MST", price: 84.00, attributes: { color: text("Mistral Blush"),   height_cm: num(25), width_cm: num(8), weight_g: num(640) } },
      { skuSuffix: "CYP", price: 84.00, attributes: { color: text("Cypress Shade"),   height_cm: num(25), width_cm: num(8), weight_g: num(640) } },
      { skuSuffix: "SND", price: 84.00, attributes: { color: text("Sandstone Mist"),  height_cm: num(25), width_cm: num(8), weight_g: num(640) } },
    ]),
    imageBundle: MSV_BUNDLE,
  },

  // -------------------------------------------------------------------------
  // 6. Hand-Coiled Garden Urn — multi-axis (2 colors x 2 sizes), sgraffito earthenware
  // -------------------------------------------------------------------------
  {
    name: "Hand-Coiled Garden Urn",
    attributes: {
      material:      text("Earthenware"),
      technique:     text("Hand-coiled sgraffito"),
      origin_region: text("Crete Greece"),
      form:          text("Wide-mouthed urn, pedestal foot"),
      watertight:    bool(false),
      handmade:      bool(true),
      one_of_a_kind: bool(false),
    },
    variants: withFinishes([
      { skuSuffix: "AEG-M", price: 260.00, attributes: { color: text("Aegean Sun"), size: text("Medium"), height_cm: num(40), width_cm: num(34), weight_g: num(5800) } },
      { skuSuffix: "AEG-L", price: 360.00, attributes: { color: text("Aegean Sun"), size: text("Large"),  height_cm: num(55), width_cm: num(46), weight_g: num(9200) } },
      { skuSuffix: "SLT-M", price: 260.00, attributes: { color: text("Slate Tide"), size: text("Medium"), height_cm: num(40), width_cm: num(34), weight_g: num(5800) } },
      { skuSuffix: "SLT-L", price: 360.00, attributes: { color: text("Slate Tide"), size: text("Large"),  height_cm: num(55), width_cm: num(46), weight_g: num(9200) } },
    ]),
    imageBundle: HCGU_BUNDLE,
  },

  // -------------------------------------------------------------------------
  // 7. Slim Neck Bottle Vase — 3 colors x 2 sizes, glaze axis
  // -------------------------------------------------------------------------
  {
    name: "Slim Neck Bottle Vase",
    attributes: {
      material: text("Stoneware"), technique: text("Wheel-thrown brushed-glaze"), origin_region: text("Évora, Portugal"),
      form: text("Bottle, narrow pinched neck"), watertight: bool(true), handmade: bool(true), one_of_a_kind: bool(false),
    },
    variants: withFinishes([
      { skuSuffix: "BTG-S", price: 88.00,  attributes: { color: text("Bottle Green"),        size: text("Small"),  height_cm: num(22), width_cm: num(10), weight_g: num(680) } },
      { skuSuffix: "BTG-M", price: 124.00, attributes: { color: text("Bottle Green"),        size: text("Medium"), height_cm: num(32), width_cm: num(12), weight_g: num(1080) } },
      { skuSuffix: "SDL-S", price: 88.00,  attributes: { color: text("Sun-Dried Lavender"),  size: text("Small"),  height_cm: num(22), width_cm: num(10), weight_g: num(680) } },
      { skuSuffix: "SDL-M", price: 124.00, attributes: { color: text("Sun-Dried Lavender"),  size: text("Medium"), height_cm: num(32), width_cm: num(12), weight_g: num(1080) } },
      { skuSuffix: "BIS-S", price: 84.00,  attributes: { color: text("Bisque"),              size: text("Small"),  height_cm: num(22), width_cm: num(10), weight_g: num(680) } },
      { skuSuffix: "BIS-M", price: 120.00, attributes: { color: text("Bisque"),              size: text("Medium"), height_cm: num(32), width_cm: num(12), weight_g: num(1080) } },
    ]),
    imageBundle: SNBV_BUNDLE,
  },

  // -------------------------------------------------------------------------
  // 8. Wide-Mouth Pebble Vase — 3 colors x 2 sizes
  // -------------------------------------------------------------------------
  {
    name: "Wide-Mouth Pebble Vase",
    attributes: {
      material: text("Stoneware"), technique: text("Wheel-thrown layered-glaze"), origin_region: text("Galicia, Spain"),
      form: text("Pebble, wide low mouth"), watertight: bool(true), handmade: bool(true), one_of_a_kind: bool(false),
    },
    variants: withFinishes([
      { skuSuffix: "PBG-M", price: 144.00, attributes: { color: text("Pebble Grey"),     size: text("Medium"), height_cm: num(22), width_cm: num(28), weight_g: num(2600) } },
      { skuSuffix: "PBG-L", price: 198.00, attributes: { color: text("Pebble Grey"),     size: text("Large"),  height_cm: num(28), width_cm: num(36), weight_g: num(4200) } },
      { skuSuffix: "DGB-M", price: 144.00, attributes: { color: text("Driftglass Blue"), size: text("Medium"), height_cm: num(22), width_cm: num(28), weight_g: num(2600) } },
      { skuSuffix: "DGB-L", price: 198.00, attributes: { color: text("Driftglass Blue"), size: text("Large"),  height_cm: num(28), width_cm: num(36), weight_g: num(4200) } },
      { skuSuffix: "BCL-M", price: 138.00, attributes: { color: text("Bleached Linen"),  size: text("Medium"), height_cm: num(22), width_cm: num(28), weight_g: num(2600) } },
      { skuSuffix: "BCL-L", price: 192.00, attributes: { color: text("Bleached Linen"),  size: text("Large"),  height_cm: num(28), width_cm: num(36), weight_g: num(4200) } },
    ]),
    imageBundle: WMPV_BUNDLE,
  },

  // -------------------------------------------------------------------------
  // 9. Tall Calla Lily Vase — 3 colors x 2 sizes
  // -------------------------------------------------------------------------
  {
    name: "Tall Calla Lily Vase",
    attributes: {
      material: text("Porcelain"), technique: text("Slip-cast hand-finished"), origin_region: text("Tuscany, Italy"),
      form: text("Sculptural trumpet stem"), watertight: bool(true), handmade: bool(true), one_of_a_kind: bool(false),
    },
    variants: withFinishes([
      { skuSuffix: "CLC-S", price: 210.00, attributes: { color: text("Calla Cream"),       size: text("Standard"), height_cm: num(50), width_cm: num(18), weight_g: num(1900) } },
      { skuSuffix: "CLC-T", price: 290.00, attributes: { color: text("Calla Cream"),       size: text("Tall"),     height_cm: num(72), width_cm: num(22), weight_g: num(3000) } },
      { skuSuffix: "SCI-S", price: 220.00, attributes: { color: text("Stormcloud Indigo"), size: text("Standard"), height_cm: num(50), width_cm: num(18), weight_g: num(1900) } },
      { skuSuffix: "SCI-T", price: 300.00, attributes: { color: text("Stormcloud Indigo"), size: text("Tall"),     height_cm: num(72), width_cm: num(22), weight_g: num(3000) } },
      { skuSuffix: "IRV-S", price: 220.00, attributes: { color: text("Iris Veil"),         size: text("Standard"), height_cm: num(50), width_cm: num(18), weight_g: num(1900) } },
      { skuSuffix: "IRV-T", price: 300.00, attributes: { color: text("Iris Veil"),         size: text("Tall"),     height_cm: num(72), width_cm: num(22), weight_g: num(3000) } },
    ]),
    imageBundle: TCLV_BUNDLE,
  },

  // -------------------------------------------------------------------------
  // 10. Hand-Pinched Bud Vase — single-axis (3 colors, no size axis)
  // -------------------------------------------------------------------------
  {
    name: "Hand-Pinched Bud Vase",
    attributes: {
      material: text("Stoneware"), technique: text("Hand-pinched"), origin_region: text("Algarve, Portugal"),
      form: text("Pinched bud, tight opening"), watertight: bool(true), handmade: bool(true), one_of_a_kind: bool(false),
    },
    variants: withFinishes([
      { skuSuffix: "PNR", price: 42.00, attributes: { color: text("Pinch Rose"),  height_cm: num(12), width_cm: num(7), weight_g: num(280) } },
      { skuSuffix: "PNS", price: 42.00, attributes: { color: text("Pinch Stone"), height_cm: num(12), width_cm: num(7), weight_g: num(280) } },
      { skuSuffix: "PNO", price: 42.00, attributes: { color: text("Pinch Olive"), height_cm: num(12), width_cm: num(7), weight_g: num(280) } },
    ]),
    imageBundle: HPBV_BUNDLE,
  },

  // -------------------------------------------------------------------------
  // 11. Banded Olive Jar — 3 painted decorations x 2 sizes
  // -------------------------------------------------------------------------
  {
    name: "Banded Olive Jar",
    attributes: {
      material: text("Earthenware"), technique: text("Hand-painted banded"), origin_region: text("Apulia, Italy"),
      form: text("Banded amphora, short neck"), watertight: bool(true), handmade: bool(true), one_of_a_kind: bool(false),
    },
    variants: withFinishes([
      { skuSuffix: "OLB-M", price: 168.00, attributes: { color: text("Olive Brine"),      size: text("Medium"), height_cm: num(38), width_cm: num(26), weight_g: num(3400) } },
      { skuSuffix: "OLB-L", price: 234.00, attributes: { color: text("Olive Brine"),      size: text("Large"),  height_cm: num(52), width_cm: num(34), weight_g: num(5400) } },
      { skuSuffix: "AMR-M", price: 168.00, attributes: { color: text("Amphora Red"),      size: text("Medium"), height_cm: num(38), width_cm: num(26), weight_g: num(3400) } },
      { skuSuffix: "AMR-L", price: 234.00, attributes: { color: text("Amphora Red"),      size: text("Large"),  height_cm: num(52), width_cm: num(34), weight_g: num(5400) } },
      { skuSuffix: "SFC-M", price: 158.00, attributes: { color: text("Sun-Faded Cream"),  size: text("Medium"), height_cm: num(38), width_cm: num(26), weight_g: num(3400) } },
      { skuSuffix: "SFC-L", price: 222.00, attributes: { color: text("Sun-Faded Cream"),  size: text("Large"),  height_cm: num(52), width_cm: num(34), weight_g: num(5400) } },
    ]),
    imageBundle: BOJ_BUNDLE,
  },

  // -------------------------------------------------------------------------
  // 12. Brushed Reed Vase — 3 brushed colors x 2 sizes
  // -------------------------------------------------------------------------
  {
    name: "Brushed Reed Vase",
    attributes: {
      material: text("Stoneware"), technique: text("Hand-painted brushwork"), origin_region: text("Sintra, Portugal"),
      form: text("Cylinder"), watertight: bool(true), handmade: bool(true), one_of_a_kind: bool(false),
    },
    variants: withFinishes([
      { skuSuffix: "RDG-S", price: 108.00, attributes: { color: text("Reed Green"),  size: text("Stem"), height_cm: num(26), width_cm: num(11), weight_g: num(1100) } },
      { skuSuffix: "RDG-T", price: 152.00, attributes: { color: text("Reed Green"),  size: text("Tall"), height_cm: num(38), width_cm: num(13), weight_g: num(1700) } },
      { skuSuffix: "BMT-S", price: 108.00, attributes: { color: text("Bamboo Tan"),  size: text("Stem"), height_cm: num(26), width_cm: num(11), weight_g: num(1100) } },
      { skuSuffix: "BMT-T", price: 152.00, attributes: { color: text("Bamboo Tan"),  size: text("Tall"), height_cm: num(38), width_cm: num(13), weight_g: num(1700) } },
      { skuSuffix: "SLR-S", price: 108.00, attributes: { color: text("Slate Reed"),  size: text("Stem"), height_cm: num(26), width_cm: num(11), weight_g: num(1100) } },
      { skuSuffix: "SLR-T", price: 152.00, attributes: { color: text("Slate Reed"),  size: text("Tall"), height_cm: num(38), width_cm: num(13), weight_g: num(1700) } },
    ]),
    imageBundle: BRV_BUNDLE,
  },

  // -------------------------------------------------------------------------
  // 13. Footed Trumpet Vase — 3 colors x 2 sizes
  // -------------------------------------------------------------------------
  {
    name: "Footed Trumpet Vase",
    attributes: {
      material: text("Porcelain"), technique: text("Wheel-thrown"), origin_region: text("Limoges, France"),
      form: text("Footed trumpet"), watertight: bool(true), handmade: bool(true), one_of_a_kind: bool(false),
    },
    variants: withFinishes([
      { skuSuffix: "TRG-M", price: 188.00, attributes: { color: text("Trumpet Gold"),    size: text("Medium"), height_cm: num(30), width_cm: num(20), weight_g: num(1600) } },
      { skuSuffix: "TRG-T", price: 252.00, attributes: { color: text("Trumpet Gold"),    size: text("Tall"),   height_cm: num(42), width_cm: num(26), weight_g: num(2400) } },
      { skuSuffix: "TRC-M", price: 188.00, attributes: { color: text("Trumpet Cobalt"),  size: text("Medium"), height_cm: num(30), width_cm: num(20), weight_g: num(1600) } },
      { skuSuffix: "TRC-T", price: 252.00, attributes: { color: text("Trumpet Cobalt"),  size: text("Tall"),   height_cm: num(42), width_cm: num(26), weight_g: num(2400) } },
      { skuSuffix: "TRM-M", price: 180.00, attributes: { color: text("Trumpet Cream"),   size: text("Medium"), height_cm: num(30), width_cm: num(20), weight_g: num(1600) } },
      { skuSuffix: "TRM-T", price: 252.00, attributes: { color: text("Trumpet Cream"),   size: text("Tall"),   height_cm: num(42), width_cm: num(26), weight_g: num(2400) } },
    ]),
    imageBundle: FTV_BUNDLE,
  },

  // -------------------------------------------------------------------------
  // 14. Twin-Handled Loving Cup — 3 colors x 2 sizes
  // -------------------------------------------------------------------------
  {
    name: "Twin-Handled Loving Cup",
    attributes: {
      material: text("Stoneware"), technique: text("Wheel-thrown twin-handled"), origin_region: text("Stoke-on-Trent, England"),
      form: text("Loving cup, twin S-handles"), watertight: bool(true), handmade: bool(true), one_of_a_kind: bool(false),
    },
    variants: withFinishes([
      { skuSuffix: "HRP-M", price: 168.00, attributes: { color: text("Heirloom Pewter"), size: text("Medium"), height_cm: num(22), width_cm: num(28), weight_g: num(1900) } },
      { skuSuffix: "HRP-L", price: 224.00, attributes: { color: text("Heirloom Pewter"), size: text("Large"),  height_cm: num(28), width_cm: num(34), weight_g: num(2600) } },
      { skuSuffix: "HRR-M", price: 168.00, attributes: { color: text("Heirloom Rose"),   size: text("Medium"), height_cm: num(22), width_cm: num(28), weight_g: num(1900) } },
      { skuSuffix: "HRR-L", price: 224.00, attributes: { color: text("Heirloom Rose"),   size: text("Large"),  height_cm: num(28), width_cm: num(34), weight_g: num(2600) } },
      { skuSuffix: "HRI-M", price: 162.00, attributes: { color: text("Heirloom Ivory"),  size: text("Medium"), height_cm: num(22), width_cm: num(28), weight_g: num(1900) } },
      { skuSuffix: "HRI-L", price: 220.00, attributes: { color: text("Heirloom Ivory"),  size: text("Large"),  height_cm: num(28), width_cm: num(34), weight_g: num(2600) } },
    ]),
    imageBundle: THLC_BUNDLE,
  },

  // -------------------------------------------------------------------------
  // 15. Sgraffito Cylinder Vase — 3 colors x 2 sizes
  // -------------------------------------------------------------------------
  {
    name: "Sgraffito Cylinder Vase",
    attributes: {
      material: text("Stoneware"), technique: text("Sgraffito carved"), origin_region: text("Faenza, Italy"),
      form: text("Cylinder, sgraffito-banded"), watertight: bool(true), handmade: bool(true), one_of_a_kind: bool(false),
    },
    variants: withFinishes([
      { skuSuffix: "SGI-M", price: 156.00, attributes: { color: text("Sgraffito Indigo"), size: text("Medium"), height_cm: num(28), width_cm: num(13), weight_g: num(1500) } },
      { skuSuffix: "SGI-T", price: 214.00, attributes: { color: text("Sgraffito Indigo"), size: text("Tall"),   height_cm: num(40), width_cm: num(15), weight_g: num(2200) } },
      { skuSuffix: "SGC-M", price: 156.00, attributes: { color: text("Sgraffito Coral"),  size: text("Medium"), height_cm: num(28), width_cm: num(13), weight_g: num(1500) } },
      { skuSuffix: "SGC-T", price: 214.00, attributes: { color: text("Sgraffito Coral"),  size: text("Tall"),   height_cm: num(40), width_cm: num(15), weight_g: num(2200) } },
      { skuSuffix: "SGF-M", price: 156.00, attributes: { color: text("Sgraffito Forest"), size: text("Medium"), height_cm: num(28), width_cm: num(13), weight_g: num(1500) } },
      { skuSuffix: "SGF-T", price: 214.00, attributes: { color: text("Sgraffito Forest"), size: text("Tall"),   height_cm: num(40), width_cm: num(15), weight_g: num(2200) } },
    ]),
    imageBundle: SCV_BUNDLE,
  },

  // -------------------------------------------------------------------------
  // 16. Coiled Storage Jar — 3 finishes x 2 sizes
  // -------------------------------------------------------------------------
  {
    name: "Coiled Storage Jar",
    attributes: {
      material: text("Earthenware"), technique: text("Hand-coiled"), origin_region: text("Catalonia, Spain"),
      form: text("Wide belly, short neck, open mouth"), watertight: bool(true), handmade: bool(true), one_of_a_kind: bool(false),
    },
    variants: withFinishes([
      { skuSuffix: "OOA-S", price: 174.00, attributes: { color: text("Olive Oil Amber"), size: text("Standard"), height_cm: num(34), width_cm: num(30), weight_g: num(3800) } },
      { skuSuffix: "OOA-L", price: 240.00, attributes: { color: text("Olive Oil Amber"), size: text("Large"),    height_cm: num(46), width_cm: num(38), weight_g: num(6000) } },
      { skuSuffix: "WSN-S", price: 174.00, attributes: { color: text("Wine Stain"),      size: text("Standard"), height_cm: num(34), width_cm: num(30), weight_g: num(3800) } },
      { skuSuffix: "WSN-L", price: 240.00, attributes: { color: text("Wine Stain"),      size: text("Large"),    height_cm: num(46), width_cm: num(38), weight_g: num(6000) } },
      { skuSuffix: "FLS-S", price: 162.00, attributes: { color: text("Flour Sack"),      size: text("Standard"), height_cm: num(34), width_cm: num(30), weight_g: num(3800) } },
      { skuSuffix: "FLS-L", price: 228.00, attributes: { color: text("Flour Sack"),      size: text("Large"),    height_cm: num(46), width_cm: num(38), weight_g: num(6000) } },
    ]),
    imageBundle: CSJ_BUNDLE,
  },
];

// SKU prefix per product. Centralized so it's easy to override.
// Specific color → family slug. Families are defined globally in
// scripts/lib/attribute-families.ts. Every color used in PRODUCTS must
// appear here or the seed will warn.
const COLOR_FAMILIES: Record<string, string> = {
  "Indigo Bloom":       "blue",
  "Olive Branch":       "green",
  "Whiteware":          "cream",
  "Saffron Vine":       "ochre",
  "Sea Glass":          "green",
  "Volcano Black":      "black",
  "Mistral Blush":      "pink",
  "Cypress Shade":      "green",
  "Sandstone Mist":     "cream",
  "Aegean Sun":         "ochre",
  "Slate Tide":         "grey",
  "Bottle Green":       "green",
  "Sun-Dried Lavender": "pink",
  "Bisque":             "cream",
  "Pebble Grey":        "grey",
  "Driftglass Blue":    "blue",
  "Bleached Linen":     "cream",
  "Calla Cream":        "cream",
  "Stormcloud Indigo":  "blue",
  "Iris Veil":          "pink",
  "Pinch Rose":         "pink",
  "Pinch Stone":        "grey",
  "Pinch Olive":        "green",
  "Olive Brine":        "green",
  "Amphora Red":        "red",
  "Sun-Faded Cream":    "cream",
  "Reed Green":         "green",
  "Bamboo Tan":         "brown",
  "Slate Reed":         "grey",
  "Trumpet Gold":       "ochre",
  "Trumpet Cobalt":     "blue",
  "Trumpet Cream":      "cream",
  "Heirloom Pewter":    "grey",
  "Heirloom Rose":      "pink",
  "Heirloom Ivory":     "cream",
  "Sgraffito Indigo":   "blue",
  "Sgraffito Coral":    "pink",
  "Sgraffito Forest":   "green",
  "Olive Oil Amber":    "ochre",
  "Wine Stain":         "red",
  "Flour Sack":         "cream",
};

const SIZE_FAMILIES: Record<string, string> = {
  "Small":    "small",
  "Stem":     "small",
  "Medium":   "medium",
  "Standard": "medium",
  "Large":    "large",
  "Tall":     "large",
};

const TECHNIQUE_FAMILIES: Record<string, string> = {
  "Hand-painted wheel-thrown":  "thrown",
  "Wheel-thrown":               "thrown",
  "Wheel-thrown brushed-glaze": "thrown",
  "Wheel-thrown hand-glazed":   "thrown",
  "Wheel-thrown layered-glaze": "thrown",
  "Wheel-thrown twin-handled":  "thrown",
  "Wheel-thrown unglazed":      "thrown",
  "Hand-coiled":                "hand-built",
  "Hand-coiled sgraffito":      "hand-built",
  "Hand-pinched":               "hand-built",
  "Slip-cast hand-finished":    "cast",
  "Hand-carved relief":         "decorated",
  "Hand-painted banded":        "decorated",
  "Hand-painted brushwork":     "decorated",
  "Sgraffito carved":           "decorated",
};

const ORIGINS_BY_COUNTRY: Record<string, string> = {
  "Alentejo Portugal":       "portugal",
  "Algarve, Portugal":       "portugal",
  "Andalusia Spain":         "spain",
  "Apulia, Italy":           "italy",
  "Catalonia, Spain":        "spain",
  "Coastal Portugal":        "portugal",
  "Crete Greece":            "greece",
  "Faenza, Italy":           "italy",
  "Galicia, Spain":          "spain",
  "Limoges, France":         "france",
  "Northern Portugal":       "portugal",
  "Sintra, Portugal":        "portugal",
  "Southern Portugal":       "portugal",
  "Stoke-on-Trent, England": "england",
  "Tuscany, Italy":          "italy",
  "Évora, Portugal":         "portugal",
};

const skuPrefixFor = (productName: string): string => {
  const overrides: Record<string, string> = {
    "Bulbous Hand-Painted Vase": "BHPV",
    "Floral Bud Vase": "FBV",
    "Terracotta Water Jug": "TWJ",
    "Carved Amphora Vase": "CAV",
    "Mediterranean Stem Vase": "MSV",
    "Hand-Coiled Garden Urn": "HCGU",
    "Slim Neck Bottle Vase": "SNBV",
    "Wide-Mouth Pebble Vase": "WMPV",
    "Tall Calla Lily Vase": "TCLV",
    "Hand-Pinched Bud Vase": "HPBV",
    "Banded Olive Jar": "BOJ",
    "Brushed Reed Vase": "BRV",
    "Footed Trumpet Vase": "FTV",
    "Twin-Handled Loving Cup": "THLC",
    "Sgraffito Cylinder Vase": "SCV",
    "Coiled Storage Jar": "CSJ",
  };
  return overrides[productName] ?? productName.split(/\s+/).map((w) => w[0]).join("").toUpperCase();
};

// ---------------------------------------------------------------------------
// Seed routine
// ---------------------------------------------------------------------------

config({ path: [".env.local", ".env"] });

const { db, client } = createDb(process.env.DATABASE_URL!);

const attrDefByName = new Map(VASES_ATTRIBUTES.map((a) => [a.attributeName, a]));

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
  console.log("Seeding Vases (upsert — existing rows preserved)...");

  let seededCategoryId: string | null = null;
  await db.transaction(async (tx) => {
    const { id: categoryId } = await upsertCategoryBySlug(tx, {
      name: "Vases",
      slug: "vases",
      description: "Tall, footed & textured",
      parentId: null,
    });
    seededCategoryId = categoryId;
    console.log(`  category: Vases (${categoryId})`);

    await upsertCategoryAttributes(tx, categoryId, VASES_ATTRIBUTES);
    console.log(`  category_attributes: ${VASES_ATTRIBUTES.length} rows upserted`);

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
    category_slug: "vases",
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
