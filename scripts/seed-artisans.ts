/**
 * Seed: Artisans
 *
 * Pure upsert: re-running adds new artisans (and updates fields on existing
 * ones) without duplicating anything. Hours and Q&A are upserted by their
 * natural keys (artisan_id + day_of_week / artisan_id + position).
 *
 * Product↔artisan links are owned by this script. Each ARTISAN_DEF declares
 * the product slugs that belong to that artisan; the seed detaches any
 * previously-linked products that aren't in the list and attaches the rest.
 * Slugs that don't match a seeded product yet are logged as warnings.
 *
 * Side effect: writes artisans/manifest.json and creates per-artisan subdirs
 * for the image-generation pipeline.
 *
 * Run: npm run db:seed:artisans
 */

import { config } from "dotenv";
import { createDb } from "./lib/d1-db";
import { slugify } from "./lib/seed-helpers";
import {
  type ArtisanImageSlot,
  type ArtisanManifest,
  writeArtisanManifest,
} from "./lib/seed-artisan-manifest";
import {
  type ArtisanHoursRow,
  type ArtisanQaRow,
  type ArtisanUpsertRow,
  linkProductsToArtisan,
  upsertArtisanBySlug,
  upsertArtisanHours,
  upsertArtisanQa,
} from "./lib/upsert";

// ---------------------------------------------------------------------------
// Image prompt scaffolding
// ---------------------------------------------------------------------------

const STYLE_BLOCK =
  "Editorial documentary photography style. Natural warm Mediterranean afternoon light, " +
  "soft and diffused, falling from a side window. Muted, earthy color palette: warm stucco-white, " +
  "terracotta, ochre, deep cobalt, olive, soft cream. Shallow depth of field, gentle film grain, " +
  "no digital sharpening. Composition is calm and editorial — generous negative space, slightly " +
  "off-center subject, never on-grid. Realism: visible imperfections, dust, fingerprints on clay. " +
  "No text, no watermarks, no logos.";

type ArtisanImageBundle = {
  /** Identity blurb describing the artisan, injected into every prompt. */
  subject: string;
  /** Studio/workspace blurb describing the setting. */
  setting: string;
  portrait: { variation: string; alt: string };
  studio: { variation: string; alt: string };
  /** Exactly 3 process shots (close-ups of different craft steps). */
  process: [
    { variation: string; alt: string },
    { variation: string; alt: string },
    { variation: string; alt: string },
  ];
  /** Exactly 4 gallery shots (editorial overflow — tools, hands, drying racks). */
  gallery: [
    { variation: string; alt: string },
    { variation: string; alt: string },
    { variation: string; alt: string },
    { variation: string; alt: string },
  ];
};

const PROMPT_TEMPLATE =
  "[STYLE] {{ROLE_VARIATION}} Subject: {{SUBJECT}} Setting: {{SETTING}}";

function assemble(template: string, vars: Record<string, string>): string {
  let result = template;
  for (const [k, v] of Object.entries(vars)) {
    result = result.replaceAll(`{{${k}}}`, v);
  }
  return result.replaceAll("[STYLE]", STYLE_BLOCK);
}

function buildArtisanSlots(bundle: ArtisanImageBundle): ArtisanImageSlot[] {
  const make = (
    slotId: string,
    role: ArtisanImageSlot["role"],
    position: number,
    variation: string,
    alt: string,
  ): ArtisanImageSlot => ({
    slot_id: slotId,
    role,
    position,
    alt_text: alt,
    prompt: assemble(PROMPT_TEMPLATE, {
      ROLE_VARIATION: variation,
      SUBJECT: bundle.subject,
      SETTING: bundle.setting,
    }),
  });

  const slots: ArtisanImageSlot[] = [
    make("portrait", "portrait", 0, bundle.portrait.variation, bundle.portrait.alt),
    make("studio", "studio", 0, bundle.studio.variation, bundle.studio.alt),
  ];
  bundle.process.forEach((p, i) => {
    slots.push(make(`process-${i + 1}`, "process", i, p.variation, p.alt));
  });
  bundle.gallery.forEach((g, i) => {
    slots.push(make(`gallery-${i + 1}`, "gallery", i, g.variation, g.alt));
  });
  return slots;
}

// ---------------------------------------------------------------------------
// Artisan definitions
// ---------------------------------------------------------------------------

type ArtisanDef = ArtisanUpsertRow & {
  hours: ArtisanHoursRow[];
  qa: ArtisanQaRow[];
  productSlugs: string[];
  imageBundle: ArtisanImageBundle;
};

// Helper for hours rows. Mon=1, Tue=2, …, Sun=0 (JS Date convention).
const open = (
  dayOfWeek: number,
  opensAt: string,
  closesAt: string,
  note?: string,
): ArtisanHoursRow => ({ dayOfWeek, opensAt, closesAt, note: note ?? null });
const closed = (dayOfWeek: number, note?: string): ArtisanHoursRow => ({
  dayOfWeek,
  opensAt: null,
  closesAt: null,
  note: note ?? null,
});

const MARIA_BUNDLE: ArtisanImageBundle = {
  subject:
    "Maria, a Portuguese ceramicist in her late 50s, silver-streaked dark hair tied loosely back, weathered hands stained with cobalt-blue glaze, wearing a faded indigo linen apron over a soft cream shirt. Quiet, focused expression.",
  setting:
    "Atelier Ferreira, a small Algarvian workshop in Loulé with whitewashed stone walls, low arched windows letting warm afternoon light onto wooden shelves crowded with cobalt-and-white glazed bowls in progress, brushes in jars, and a small electric kiln in the corner.",
  portrait: {
    variation:
      "Medium-close half-body portrait, looking slightly off-camera, hands lifting a freshly-glazed cobalt-pattern bowl toward the window light.",
    alt: "Portrait of Maria Ferreira in her Algarvian atelier, holding a freshly-glazed cobalt-and-white bowl.",
  },
  studio: {
    variation:
      "Wide environmental shot of the workshop at mid-morning, low arched windows glowing warm in the upper left, the workbench dominating the lower frame with brushes and jars of glaze, Maria in soft focus at the back of the frame inspecting a piece.",
    alt: "Wide view of Atelier Ferreira in Loulé, with cobalt-glazed bowls drying on wooden shelves and Maria at work in the background.",
  },
  process: [
    {
      variation:
        "Tight close-up of hands painting a cobalt-blue floral azulejo motif onto an unfired bowl with a fine brush, the brush tip carrying a single drop of glaze, the bowl held steady on a banding wheel.",
      alt: "Maria's hands painting a cobalt floral motif onto an unfired bowl.",
    },
    {
      variation:
        "Three-quarter angle of the artisan loading a row of glazed bowls into a small electric kiln, oven mitts on, soft orange firelight reflecting on her face from the open kiln door.",
      alt: "Maria loading glazed bowls into the kiln at Atelier Ferreira.",
    },
    {
      variation:
        "Top-down view of a workbench, hands kneading a wedge of stoneware clay, dried clay dust visible on the bench surface, a sponge and a small glass of water nearby.",
      alt: "Top-down view of Maria's hands wedging stoneware clay on the workbench.",
    },
  ],
  gallery: [
    {
      variation:
        "Still life of brushes, small jars of cobalt-blue glaze, and a short stack of bisque-fired bowls on a sunlit shelf, no people.",
      alt: "Brushes, cobalt glaze jars, and bisque-fired bowls on a sunlit shelf.",
    },
    {
      variation:
        "Side angle, hands holding a finished bowl up to inspect against the window light, the rim catching a thin halo of sun, the painted motif sharply in focus.",
      alt: "Maria inspecting a finished cobalt-glazed bowl against the window light.",
    },
    {
      variation:
        "A row of six freshly-glazed bowls drying on a wooden rack, each slightly different in its cobalt pattern, the long shadow of the rack falling across the worn tile floor.",
      alt: "Freshly-glazed bowls drying in a row on a wooden rack at Atelier Ferreira.",
    },
    {
      variation:
        "Detail of a sketchbook open on a workbench with pencil drawings of azulejo floral motifs, a half-finished bowl just out of focus in the corner of the frame, an empty espresso cup beside the sketchbook.",
      alt: "Sketchbook with azulejo motif drawings on Maria's workbench, an espresso cup beside it.",
    },
  ],
};

const JOAO_BUNDLE: ArtisanImageBundle = {
  subject:
    "João, a Portuguese stoneware potter in his mid-40s, close-cropped salt-and-pepper hair and a weathered face, broad calloused hands flecked with grey clay, wearing a heavy canvas apron over a charcoal work shirt and rolled sleeves.",
  setting:
    "Forno do Vale, an open-sided rural studio in the Alentejo with rough plaster walls, a large brick wood-fired kiln dominating one end, stacked firewood, a long wooden workbench, and ceiling beams hung with drying racks of wheel-thrown mugs.",
  portrait: {
    variation:
      "Medium-close half-body portrait, looking directly at the camera with a calm half-smile, dust of dry ash on his apron, holding a single wood-fired mug at chest height.",
    alt: "Portrait of João Pessoa at Forno do Vale, holding a wood-fired stoneware mug.",
  },
  studio: {
    variation:
      "Wide environmental shot of the open-sided studio in late afternoon, the brick kiln in the right third still warm and softly glowing, drying racks of mugs along the back wall, João in mid-stride carrying a wooden plank of fresh pieces.",
    alt: "Wide view of Forno do Vale studio in the Alentejo, with the wood-fired kiln glowing warm and drying racks of mugs.",
  },
  process: [
    {
      variation:
        "Tight close-up at the wheel, both hands cradling a tall cylinder of grey stoneware being pulled upward, water droplets visible, the wheel head spinning, clay slip slick on the fingers.",
      alt: "João's hands at the wheel pulling up a tall stoneware cylinder.",
    },
    {
      variation:
        "Three-quarter angle of the artisan stoking the wood-fired kiln through a side port, a long iron poker in hand, bright flames inside the firebox, his face lit warm orange.",
      alt: "João stoking the wood-fired kiln at Forno do Vale.",
    },
    {
      variation:
        "Side profile, the artisan unloading the cooled kiln, lifting a single ash-glazed mug from a shelf still inside the kiln chamber, dust motes catching the afternoon light.",
      alt: "João unloading a freshly-fired ash-glazed mug from the cooled kiln.",
    },
  ],
  gallery: [
    {
      variation:
        "Still life of a stack of three wood-fired mugs of varying ash colorations on a rough wooden ledge, no people, the kiln's brick wall softly out of focus behind.",
      alt: "Stack of three wood-fired ash-glazed mugs on a wooden ledge at Forno do Vale.",
    },
    {
      variation:
        "Detail shot of the kiln's firebox door slightly ajar, glowing coals visible, a single split log resting against the door frame, late-afternoon sun across the brick.",
      alt: "Glowing coals inside the wood-fired kiln's firebox at João's studio.",
    },
    {
      variation:
        "A long workbench scattered with throwing tools — wire cut-offs, calipers, sponges, a metal scraper, and a half-shaped mug on a banding wheel, soft side light.",
      alt: "Workbench at Forno do Vale with throwing tools and a half-shaped mug on a banding wheel.",
    },
    {
      variation:
        "Three-quarter view of stacked firewood beside the kiln, with a single wood-fired bowl sitting on top of the stack as if just set down, the wood grain and the bowl's ash drift both in focus.",
      alt: "Stacked firewood beside the kiln, a wood-fired bowl resting on top.",
    },
  ],
};

const ELENA_BUNDLE: ArtisanImageBundle = {
  subject:
    "Elena, an Italian terracotta painter in her early 50s, dark hair cut in a chin-length bob, paint-flecked hands, wearing a sun-bleached terracotta-colored linen smock over a striped cotton shirt, small silver hoop earrings.",
  setting:
    "Bottega Russo in Vietri sul Mare on the Amalfi coast, a sea-air-touched studio with tall shuttered windows half-open to a glimpse of blue water beyond, wooden tables crowded with terracotta planters and vases in progress, walls hung with hand-painted majolica tiles.",
  portrait: {
    variation:
      "Medium-close half-body portrait, turning toward the viewer with a soft smile, holding a paintbrush in mid-stroke pose, a hand-painted terracotta vase beside her on the workbench.",
    alt: "Portrait of Elena Russo at Bottega Russo in Vietri sul Mare, holding a paintbrush beside a hand-painted vase.",
  },
  studio: {
    variation:
      "Wide environmental shot of the studio mid-afternoon, shuttered windows half-open to a sliver of Mediterranean sea in the upper right, long wooden tables lined with terracotta pieces, Elena in soft focus at one of the tables.",
    alt: "Wide view of Bottega Russo studio with the Mediterranean sea glimpsed through shuttered windows.",
  },
  process: [
    {
      variation:
        "Tight close-up of hands painting a yellow lemon motif onto the side of a terracotta planter with a medium round brush, the planter braced against the artisan's left hand, paint pots arranged just out of focus.",
      alt: "Elena's hands painting a yellow lemon motif onto a terracotta planter.",
    },
    {
      variation:
        "Top-down view of a workbench with three small ceramic palettes loaded with vibrant majolica colors — yellow, cobalt, leaf-green, deep red — and a half-painted vase resting in the corner of the frame.",
      alt: "Top-down view of paint palettes and a half-painted terracotta vase on Elena's workbench.",
    },
    {
      variation:
        "Side angle, the artisan applying a thin tin-glaze wash to a large planter with a wide brush, the planter on a banding wheel, the glaze pooling slightly at the bowl's base, soft window light.",
      alt: "Elena applying a tin-glaze wash to a large terracotta planter on a banding wheel.",
    },
  ],
  gallery: [
    {
      variation:
        "Still life of three finished hand-painted vases of varying heights arranged on a tiled windowsill, the sea blurring softly behind them in the warm afternoon.",
      alt: "Three finished hand-painted vases on a tiled windowsill, Mediterranean sea behind.",
    },
    {
      variation:
        "Close-up detail of a single finished planter painted with a citrus-and-leaf motif on a stucco wall, the brushwork visible and a chip of dried paint resting on its rim.",
      alt: "Close detail of an Elena-painted citrus-and-leaf terracotta planter.",
    },
    {
      variation:
        "Wide angle of an antique wooden shelf hung on a whitewashed wall, lined with majolica display tiles in matching motifs to the vases, no people.",
      alt: "Wall shelf of hand-painted majolica tiles at Bottega Russo.",
    },
    {
      variation:
        "Detail of paintbrushes in a clay jar on a workbench, brush bristles still wet with yellow paint, a small dish of water beside them and the corner of a sketch on a notepad just visible.",
      alt: "Brushes wet with yellow paint in a clay jar on Elena's workbench.",
    },
  ],
};

const ZOE_BUNDLE: ArtisanImageBundle = {
  subject:
    "Zoé, a Greek stoneware artisan in her late 30s, dark curly hair pulled back in a low knot, strong hands with short nails dusty with grey clay, wearing a stone-washed olive smock and a thin silver chain at the neck.",
  setting:
    "Mavridís Stoneware on Sifnos, a stone-walled studio with a flagstone floor, low-arched whitewashed ceiling, a single south-facing window opening toward sea light, a long wooden workbench cluttered with hand-carved wooden stamps and a banding wheel.",
  portrait: {
    variation:
      "Medium-close half-body portrait, gaze slightly downward toward a piece on the workbench, both hands cradling a freshly-stamped mug, the carved pattern still wet.",
    alt: "Portrait of Zoé Mavridís on Sifnos, cradling a freshly-stamped stoneware mug.",
  },
  studio: {
    variation:
      "Wide environmental shot of the studio in late-morning light, the south window throwing a bright trapezoid across the flagstone floor, a wall of wooden stamps in shadow on the left, Zoé at the back workbench shaping a piece.",
    alt: "Wide view of Mavridís Stoneware studio on Sifnos with morning light across the flagstone floor.",
  },
  process: [
    {
      variation:
        "Tight close-up of hands pressing a small carved wooden stamp into the soft clay wall of a mug, the impression of a geometric Aegean motif appearing crisply in the clay, fingers braced on either side.",
      alt: "Zoé's hands pressing a wooden stamp into the side of a stoneware mug.",
    },
    {
      variation:
        "Three-quarter angle of the artisan trimming the foot of an upturned mug on the wheel with a wire loop tool, thin clay curls spiraling away from the cutting edge.",
      alt: "Zoé trimming the foot of an upturned mug on the wheel.",
    },
    {
      variation:
        "Top-down view of a tray of mugs in the leather-hard stage, each waiting to be stamped, with two carved wooden stamps and a damp cloth beside them.",
      alt: "Tray of leather-hard mugs and carved wooden stamps on Zoé's workbench.",
    },
  ],
  gallery: [
    {
      variation:
        "Still life of a wall display of fifteen hand-carved wooden stamps hung on small nails, each one a different Aegean motif — waves, suns, olive branches, geometric borders, no people.",
      alt: "Wall display of hand-carved wooden stamps at Mavridís Stoneware.",
    },
    {
      variation:
        "Detail of two finished mugs on a flagstone windowsill, the Aegean sea visible blurry through the window, the morning sun catching the rim of one mug.",
      alt: "Two finished stamped mugs on a Sifnos windowsill, Aegean sea behind.",
    },
    {
      variation:
        "Wide angle of the south-facing window with sheer linen curtains catching the breeze, a long workbench beneath stacked with mugs at various stages, sea light pouring in.",
      alt: "South-facing window of Mavridís Stoneware studio with linen curtains and a workbench of mugs.",
    },
    {
      variation:
        "Close detail of a single carved wooden stamp resting on the wet rim of a freshly-trimmed mug, the carved motif visible in the wood and impressed faintly on the clay.",
      alt: "Carved wooden stamp resting on the rim of a freshly-trimmed mug at Zoé's studio.",
    },
  ],
};

const ARTISAN_DEFS: ArtisanDef[] = [
  {
    slug: "maria-ferreira",
    name: "Maria Ferreira",
    craft: "Ceramics & Glazing",
    bio: "Cobalt-glazed stoneware in the Portuguese azulejo tradition, hand-painted one bowl at a time in the Algarve.",
    story:
      "Maria has been at the wheel since 1987, working out of a small atelier in Loulé that her father built. " +
      "Her cobalt-blue floral motifs are a direct inheritance from her grandmother's azulejo tile work, adapted " +
      "to the curve of a serving bowl. Every piece is wheel-thrown, bisque-fired, hand-painted with a single " +
      "brush, and glaze-fired in a small electric kiln tucked beside the workbench. " +
      "She fires twice a week, paints in the mornings, and never makes the same bowl twice.",
    countryCode: "PT",
    countryName: "Portugal",
    region: "Algarve",
    city: "Loulé",
    studioName: "Atelier Ferreira",
    studioBlurb:
      "A whitewashed-stone workshop tucked into a Loulé side street, established by Maria's father and tended by her since 1989.",
    studioAddress: "Rua das Oliveiras 14, 8100-251 Loulé",
    studioEstablishedYear: 1989,
    workingSinceYear: 1987,
    withTerraSolSince: "2024-09-12",
    hours: [
      closed(0),
      open(1, "09:00", "17:00"),
      open(2, "09:00", "17:00"),
      open(3, "09:00", "17:00"),
      open(4, "09:00", "17:00"),
      open(5, "09:00", "17:00"),
      open(6, "10:00", "13:00", "Open mornings only"),
    ],
    qa: [
      {
        question: "What is the first thing you do each morning in the studio?",
        answer:
          "I open the window facing the courtyard, put a kettle on, and check whatever bowls were drying overnight. Most of the day's plan comes from looking at them.",
      },
      {
        question: "Where do the cobalt motifs come from?",
        answer:
          "My grandmother painted azulejo tiles for our family's house in Évora. I have a notebook of her sketches that I still draw from — though the bowls demand a different rhythm than a flat tile.",
      },
      {
        question: "How long does one bowl take, from wedging to packing?",
        answer:
          "About two weeks if everything cooperates. A day to throw, four to dry, the bisque firing, a morning to paint, the glaze firing, and a day of inspection. The kiln decides the rest.",
      },
      {
        question: "What would you tell a younger version of yourself?",
        answer:
          "Don't be afraid of the brush mark that wasn't planned. The piece I almost threw away last winter is the one collectors keep asking about.",
      },
    ],
    productSlugs: ["carved-stoneware-bowl", "azulejo-dinner-plate", "hand-painted-serving-bowl"],
    imageBundle: MARIA_BUNDLE,
  },
  {
    slug: "joao-pessoa",
    name: "João Pessoa",
    craft: "Wood Firing & Stoneware",
    bio: "Wood-fired stoneware and ash-glazed mugs from a converted Alentejo barn, fired in a single-chamber anagama kiln.",
    story:
      "João spent twelve years apprenticing in a wood-firing collective in Tuscany before returning to his family's " +
      "land in the Alentejo and building Forno do Vale around a single-chamber anagama kiln. He fires three times " +
      "a year, each firing taking thirty hours of continuous stoking. The ash glazes — drifts of cream, ember, " +
      "iron-oxide — are unrepeatable: every mug carries a unique signature of where it sat in the chamber and how " +
      "the flame moved that night.",
    countryCode: "PT",
    countryName: "Portugal",
    region: "Alentejo",
    city: "Évora",
    studioName: "Forno do Vale",
    studioBlurb:
      "An open-sided rural studio built around a wood-fired anagama kiln on João's family's land outside Évora.",
    studioAddress: "Herdade do Vale, Estrada Nacional 18, 7000 Évora",
    studioEstablishedYear: 2008,
    workingSinceYear: 2002,
    withTerraSolSince: "2024-11-04",
    hours: [
      closed(0),
      open(1, "08:00", "16:00"),
      open(2, "08:00", "16:00"),
      open(3, "08:00", "16:00"),
      open(4, "08:00", "16:00"),
      open(5, "08:00", "12:00", "Firing day — visits by appointment only"),
      closed(6),
    ],
    qa: [
      {
        question: "Why an anagama? It must be brutal to fire.",
        answer:
          "Thirty hours of stoking, yes. But no electric kiln will give you what wood and ash do — and the rhythm of a long firing changes how you make pieces all year.",
      },
      {
        question: "How do you decide where in the kiln a piece goes?",
        answer:
          "You watch the kiln for a few seasons and you start to know which shelves the flame likes. Mugs go in the back where the ash drifts deepest. Bowls catch the front for the cleaner ember.",
      },
      {
        question: "What changed when you came back from Tuscany?",
        answer:
          "I stopped fighting the kiln. In Italy I tried to control every variable. Here I let the kiln make a third of the decisions. Those are the pieces I'm proudest of.",
      },
    ],
    productSlugs: ["wood-fired-anagama-bowl", "hand-thrown-coffee-mug"],
    imageBundle: JOAO_BUNDLE,
  },
  {
    slug: "elena-russo",
    name: "Elena Russo",
    craft: "Terracotta & Hand-Painting",
    bio: "Hand-painted majolica vases and planters from a sea-air studio in Vietri sul Mare on the Amalfi coast.",
    story:
      "Elena learned majolica from her aunt in Vietri, where the tradition of painting bright tin-glazed " +
      "terracotta has been practiced for four centuries. She opened Bottega Russo in 1995 above the family " +
      "shop on Corso Umberto. Her pieces carry the village's signature citrus-and-leaf vocabulary — lemons, " +
      "olives, fig leaves, sun-yellow accents — but with a looser, more contemporary brush. She paints with the " +
      "sea visible from the window and says the light on the water sets the tempo of the day.",
    countryCode: "IT",
    countryName: "Italy",
    region: "Campania",
    city: "Vietri sul Mare",
    studioName: "Bottega Russo",
    studioBlurb:
      "A sun-flooded studio above the family shop on Corso Umberto in Vietri sul Mare, founded by Elena in 1995.",
    studioAddress: "Corso Umberto I 47, 84019 Vietri sul Mare SA",
    studioEstablishedYear: 1995,
    workingSinceYear: 1995,
    withTerraSolSince: "2025-01-21",
    hours: [
      closed(0),
      open(1, "09:30", "17:30"),
      open(2, "09:30", "17:30"),
      open(3, "09:30", "17:30"),
      open(4, "09:30", "17:30"),
      open(5, "09:30", "17:30"),
      open(6, "10:00", "14:00"),
    ],
    qa: [
      {
        question: "What makes a Vietri piece a Vietri piece?",
        answer:
          "The colors, mostly. We use a sun-yellow that doesn't quite exist anywhere else, and we paint loose — never on a grid, never to a stencil. The piece should look like a painter made it, not a printer.",
      },
      {
        question: "What's the longest you've worked on a single piece?",
        answer:
          "A garden urn for a private commission — three weeks of painting in afternoon sessions, then two firings. The slowest pieces are usually the ones that survive a lifetime.",
      },
      {
        question: "Do you ever leave a piece unpainted?",
        answer:
          "Sometimes. A bare terracotta planter beside a hand-painted one makes the painted one sing louder. Restraint matters.",
      },
      {
        question: "What inspires the motifs?",
        answer:
          "Whatever I see on my walk to the studio — a lemon tree heavy with fruit, the trail of an olive branch in the wind, the way the sea looked that morning. Then I translate it through brush.",
      },
    ],
    productSlugs: ["bulbous-hand-painted-vase", "hand-painted-azulejo-planter", "floral-bud-vase"],
    imageBundle: ELENA_BUNDLE,
  },
  {
    slug: "zoe-mavridis",
    name: "Zoé Mavridís",
    craft: "Stoneware & Stamping",
    bio: "Hand-stamped Aegean stoneware mugs and small vessels from a stone-walled studio on Sifnos.",
    story:
      "Zoé returned to her grandmother's house on Sifnos in 2014 and converted the lower floor into a stoneware " +
      "studio. She carves the wooden stamps herself, drawing from the geometric vocabulary of Cycladic pottery " +
      "and the iconography of the island's blue-domed chapels. Each mug is wheel-thrown, stamped at the leather- " +
      "hard stage, and fired in a small electric kiln. The clay is locally-sourced grey stoneware from a quarry " +
      "on the mainland Peloponnese.",
    countryCode: "GR",
    countryName: "Greece",
    region: "South Aegean",
    city: "Sifnos",
    studioName: "Mavridís Stoneware",
    studioBlurb:
      "A stone-walled studio on the lower floor of a family house in Apollonia, Sifnos, opened in 2014.",
    studioAddress: "Apollonia 84003, Sifnos",
    studioEstablishedYear: 2014,
    workingSinceYear: 2010,
    withTerraSolSince: "2025-02-08",
    hours: [
      closed(0, "By appointment for visiting collectors"),
      open(1, "09:00", "18:00"),
      open(2, "13:00", "18:00", "Open afternoons only"),
      open(3, "09:00", "18:00"),
      open(4, "13:00", "18:00", "Open afternoons only"),
      open(5, "09:00", "18:00"),
      closed(6, "By appointment for visiting collectors"),
    ],
    qa: [
      {
        question: "Why stamps?",
        answer:
          "I love the certainty of them — the carved wood doesn't lie. The same stamp leaves the same impression every time, but the clay around it always behaves differently. The mug carries both.",
      },
      {
        question: "Where do the patterns come from?",
        answer:
          "Old Cycladic pottery from the museum on Naxos, mostly. And the windows on the chapels here — the iron grilles have geometries I redraw constantly.",
      },
      {
        question: "What's the hardest part of making a mug?",
        answer:
          "The handle. I throw the body and trim the foot quickly, but a handle that sits well in a hand and looks right on the body — that takes years of practice and I still pull a few that I have to scrap.",
      },
    ],
    productSlugs: ["carved-tea-mug", "ribbed-chai-mug", "olive-pit-bowl"],
    imageBundle: ZOE_BUNDLE,
  },
];

// ---------------------------------------------------------------------------
// Seed routine
// ---------------------------------------------------------------------------

config({ path: [".env.local", ".env"] });

const { db, client } = createDb(process.env.DATABASE_URL!);

async function seed() {
  await client.connect();
  console.log("Seeding Artisans (upsert — existing rows preserved)...");

  const linkSummary: Array<{ slug: string; linked: string[]; missing: string[] }> = [];

  await db.transaction(async (tx) => {
    for (const def of ARTISAN_DEFS) {
      const { hours, qa, productSlugs, imageBundle, ...row } = def;
      void imageBundle; // image bundle is consumed at manifest-write time, not DB-seed time

      const { id: artisanId } = await upsertArtisanBySlug(tx, row);
      await upsertArtisanHours(tx, artisanId, hours);
      await upsertArtisanQa(tx, artisanId, qa);
      const linkResult = await linkProductsToArtisan(tx, artisanId, productSlugs);
      linkSummary.push({ slug: def.slug, ...linkResult });

      console.log(
        `  artisan: ${def.name} (${artisanId}) — ${hours.length} hours, ${qa.length} q&a, ` +
          `${linkResult.linked.length}/${productSlugs.length} products linked`,
      );
    }
  });

  const manifest: ArtisanManifest = {
    subject_type: "artisan",
    ai_model_default: "chatgpt-image",
    ai_seed_default: null,
    artisans: ARTISAN_DEFS.map((d) => ({
      slug: d.slug,
      name: d.name,
      images: buildArtisanSlots(d.imageBundle),
    })),
  };

  // Self-check: every slug should be derivable from the name via slugify
  // (matches how the bowls seed asserts slug↔name parity).
  for (const d of ARTISAN_DEFS) {
    const expected = slugify(d.name.replace(/[^A-Za-z0-9\s-]/g, ""));
    if (expected !== d.slug) {
      console.warn(
        `  · note: slug "${d.slug}" doesn't match slugify("${d.name}") = "${expected}"`,
      );
    }
  }

  const path = writeArtisanManifest(manifest);
  const totalSlots = manifest.artisans.reduce((n, a) => n + a.images.length, 0);
  console.log(`\nManifest: ${path} (${manifest.artisans.length} artisans, ${totalSlots} image slots)`);

  // Warn about any product slugs that didn't match a seeded product. The
  // seed didn't fail — we want the user to know to run the appropriate
  // db:seed:<category> first if they're missing.
  for (const s of linkSummary) {
    if (s.missing.length > 0) {
      console.warn(
        `  · ${s.slug}: ${s.missing.length} unresolved product slug(s) — run db:seed:<category> first:`,
      );
      for (const m of s.missing) console.warn(`      - ${m}`);
    }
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
