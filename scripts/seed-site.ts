/**
 * Seed: Site imagery (non-product, non-artisan).
 *
 * Writes `site/manifest.json` with self-contained editorial prompts for:
 *   - Fixed page chrome (store: "public" → public/site/<slot>.webp)
 *   - Per-category collection heroes (store: "r2" → R2 + category_images)
 *
 * Pure manifest write (no DB). After this, generate each image from its
 * prompt, drop it at `site/<slot>.<ext>`, then run `npm run ingest:site`.
 *
 * Run: npm run db:seed:site
 */
import {
  type SiteImageSlot,
  type SiteManifest,
  writeSiteManifest,
} from "./lib/seed-site-manifest";

// One editorial style block, applied to every prompt via the [STYLE] token.
const STYLE_BLOCK =
  "Editorial commercial photography. Natural warm Mediterranean light, soft and golden, " +
  "late afternoon. Muted, earthy palette: warm stucco-white, terracotta, ochre, deep cobalt, " +
  "olive, soft cream. Shallow depth of field, gentle film grain, no digital over-sharpening. " +
  "Calm, unhurried composition with generous negative space, never on-grid. Authentic and " +
  "tactile — visible texture in clay, stone and linen, with small natural imperfections. " +
  "No text, no watermarks, no logos, no people unless specified.";

const PROMPT_TEMPLATE = "[STYLE] {{SCENE}}";

function assemble(scene: string): string {
  return PROMPT_TEMPLATE.replaceAll("{{SCENE}}", scene).replaceAll(
    "[STYLE]",
    STYLE_BLOCK,
  );
}

type SlotDef = {
  slot_id: string;
  store: "public" | "r2";
  categorySlug?: string;
  width?: number;
  alt: string;
  scene: string;
};

// --- Fixed page chrome (static → public/site/) -----------------------------
const STATIC: SlotDef[] = [
  {
    slot_id: "home-hero",
    store: "public",
    width: 1920,
    alt: "A single cobalt-glazed ceramic bowl on a sunlit limestone ledge.",
    scene:
      "Wide hero still life: a single cobalt-and-white glazed ceramic bowl resting on a sun-warmed limestone ledge against a whitewashed wall, a long soft afternoon shadow, a sprig of olive beside it. Generous empty space on the left third for overlaid headline text. Landscape orientation.",
  },
  {
    slot_id: "home-story",
    store: "public",
    width: 1440,
    alt: "A quiet Mediterranean courtyard at golden hour with handmade ceramics on a wooden table.",
    scene:
      "A quiet Mediterranean courtyard at golden hour — terracotta floor tiles, a weathered wooden table holding a few handmade ceramic pieces, climbing bougainvillea, dappled light through a pergola. Warm and lived-in, no people. Roughly 5:4.",
  },
  {
    slot_id: "our-story-hero",
    store: "public",
    width: 1920,
    alt: "An artisan's hands shaping a freshly thrown clay vessel on the wheel.",
    scene:
      "Wide editorial banner: an artisan's hands cradling a freshly thrown grey-stoneware vessel on a spinning wheel, water and slip glistening, warm window light, the working pottery studio soft behind. Open space for an overlaid headline. Landscape.",
  },
  {
    slot_id: "sustainability-hero",
    store: "public",
    width: 1920,
    alt: "Raw natural materials of the ceramic craft arranged on a linen cloth.",
    scene:
      "Wide editorial banner of the craft's raw materials on a sunlit stone surface: a mound of unfired clay, small dishes of mineral glaze powders in earth tones, an olive branch, a coil of natural twine, on a pale linen cloth. Calm and documentary. Landscape.",
  },
  {
    slot_id: "auth-cover",
    store: "public",
    width: 1200,
    alt: "Stacked handmade ceramic bowls and a cobalt jug on a whitewashed shelf.",
    scene:
      "Tall vertical (portrait) still life for a sign-in side panel: stacked handmade ceramic bowls and a cobalt-glazed jug on a whitewashed shelf, soft side window light and deep gentle shadows, calm negative space toward the top. Portrait orientation.",
  },
  {
    slot_id: "not-found",
    store: "public",
    width: 1440,
    alt: "A single empty terracotta bowl tipped on its side on a bare stone floor.",
    scene:
      "Quiet, slightly wistful still life: a single empty terracotta bowl tipped on its side on a bare stone floor, one soft long shadow, lots of negative space, muted tones. Landscape.",
  },
  {
    // "all" is a pseudo-collection (no categories row), so it's a static image
    // rather than an R2/DB-backed category hero.
    slot_id: "all",
    store: "public",
    width: 1920,
    alt: "An abundant calm arrangement of mixed Mediterranean ceramics on a long table.",
    scene:
      "Collection hero: an abundant yet calm arrangement of mixed Mediterranean ceramics — bowls, mugs, vases and plates — grouped along a long whitewashed table in warm afternoon light, low three-quarter angle, the left third in soft shadow for white overlay text.",
  },
];

// --- Collection heroes (dynamic → R2 + category_images) --------------------
// CollectionHero overlays white headline text on the LEFT, so each scene
// leaves a darker / calmer left margin.
const CATEGORY_HEROES: SlotDef[] = [
  {
    slot_id: "bowls",
    store: "r2",
    categorySlug: "bowls",
    alt: "A row of hand-thrown ceramic bowls along a sunlit stone shelf.",
    scene:
      "Collection hero for bowls: a row of hand-thrown ceramic bowls in cobalt, cream and terracotta glazes nested and lined along a sunlit stone shelf, shallow depth of field, the left margin darker for white overlay text.",
  },
  {
    slot_id: "mugs",
    store: "r2",
    categorySlug: "mugs",
    alt: "Wood-fired ash-glazed stoneware mugs clustered on a wooden plank by a window.",
    scene:
      "Collection hero for mugs: wood-fired ash-glazed stoneware mugs clustered on a rough wooden plank beside a window, warm morning light, the left side calmer and shadowed for white overlay text.",
  },
  {
    slot_id: "planters",
    store: "r2",
    categorySlug: "planters",
    alt: "Hand-painted terracotta planters with trailing herbs on a sun-bleached ledge.",
    scene:
      "Collection hero for planters: hand-painted terracotta planters with trailing green herbs on a sun-bleached patio ledge among Mediterranean foliage, warm light, calm shadowed left margin for white overlay text.",
  },
  {
    slot_id: "plates",
    store: "r2",
    categorySlug: "plates",
    alt: "Hand-painted azulejo-pattern plates fanned on a linen-draped table.",
    scene:
      "Collection hero for plates: a stack and a fan of hand-painted azulejo-pattern ceramic plates in cobalt and white on a linen-draped table, soft overhead light, the left margin calmer for white overlay text.",
  },
  {
    slot_id: "vases",
    store: "r2",
    categorySlug: "vases",
    alt: "Tall hand-painted majolica vases on a windowsill with the sea behind.",
    scene:
      "Collection hero for vases: tall hand-painted majolica and bud vases on a windowsill with a sliver of Mediterranean sea behind, golden-hour light, the lower-left in soft shadow for white overlay text.",
  },
];

function toSlot(d: SlotDef): SiteImageSlot {
  return {
    slot_id: d.slot_id,
    store: d.store,
    categorySlug: d.categorySlug,
    width: d.width ?? 1920,
    alt_text: d.alt,
    prompt: assemble(d.scene),
  };
}

const manifest: SiteManifest = {
  subject_type: "site",
  ai_model_default: "chatgpt-image",
  ai_seed_default: null,
  images: [...STATIC, ...CATEGORY_HEROES].map(toSlot),
};

const path = writeSiteManifest(manifest);
const pub = manifest.images.filter((i) => i.store === "public").length;
const r2 = manifest.images.length - pub;
console.log(
  `Site manifest: ${path} (${manifest.images.length} slots — ${pub} public, ${r2} category heroes)`,
);
console.log(
  "Next: generate each image from its prompt, drop it at site/<slot>.<ext>, then `npm run ingest:site`.",
);
