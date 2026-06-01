/**
 * Seed: Reviews
 *
 * Pure upsert: creates a small pool of seed shoppers (real `users` rows with
 * valid scrypt hashes), then attaches 2–6 reviews per product. Re-running
 * the script updates existing reviews in place via the (product_id, user_id)
 * unique constraint — nothing is duplicated.
 *
 * Seed users live alongside real users in the same table. Their emails are
 * namespaced with `+seed@terra-and-sol.dev` so they're easy to identify and
 * filter out of any future "real user" report.
 *
 * Side effect: none — no manifest to write.
 *
 * Run: npm run db:seed:reviews
 */

import { config } from "dotenv";
import { eq } from "drizzle-orm";
import { createDb } from "./lib/d1-db";
import { categories, products } from "#/db/schema";
import { hashPassword } from "#/lib/auth/password";
import {
  upsertReviewByProductAndUser,
  upsertSeedUserByEmail,
} from "./lib/upsert";

config({ path: [".env.local", ".env"] });

// ---------------------------------------------------------------------------
// Seed shoppers — small pool of personas reused across products.
// Passwords are intentionally weak (and never log-printed); these accounts
// exist for catalog presentation, not for actual sign-in.
// ---------------------------------------------------------------------------

type SeedUser = { handle: string; firstName: string; lastName: string };

const SEED_USERS: SeedUser[] = [
  { handle: "helena", firstName: "Helena", lastName: "Vasquez" },
  { handle: "marcus", firstName: "Marcus", lastName: "Johansen" },
  { handle: "priya", firstName: "Priya", lastName: "Ramanathan" },
  { handle: "isabel", firstName: "Isabel", lastName: "Castellanos" },
  { handle: "theo", firstName: "Theo", lastName: "Andreou" },
  { handle: "olivia", firstName: "Olivia", lastName: "Bennett" },
  { handle: "rafael", firstName: "Rafael", lastName: "Moreno" },
  { handle: "amelia", firstName: "Amelia", lastName: "Worth" },
  { handle: "sofia", firstName: "Sofia", lastName: "Lemos" },
  { handle: "daniel", firstName: "Daniel", lastName: "Okonkwo" },
  { handle: "claire", firstName: "Claire", lastName: "Dubois" },
  { handle: "yusuf", firstName: "Yusuf", lastName: "Demir" },
];

const emailFor = (handle: string) => `${handle}+seed@terra-and-sol.dev`;

// ---------------------------------------------------------------------------
// Reviews — keyed by product slug. Authoring conventions:
//   - 5★ skews realistic for hand-made goods; the occasional 4★ adds texture.
//   - `daysAgo` staggers createdAt so the list ordering looks natural.
//   - `verified` defaults to true for seeded reviews (these are presented
//     as "buyers who ordered"). User-submitted reviews start unverified.
// ---------------------------------------------------------------------------

type ReviewSeed = {
  user: string;
  rating: number;
  title: string;
  body: string;
  daysAgo: number;
};

const REVIEWS_BY_SLUG: Record<string, ReviewSeed[]> = {
  // Bowls
  "carved-stoneware-bowl": [
    {
      user: "helena",
      rating: 5,
      title: "A piece I will pass down.",
      body:
        "Heavier and more substantial than I expected. The carving catches the light differently from every angle — it feels alive on the table.",
      daysAgo: 14,
    },
    {
      user: "marcus",
      rating: 5,
      title: "Worth every dollar.",
      body:
        "I have started buying one piece each season. They look beautiful together, but each holds its own.",
      daysAgo: 38,
    },
    {
      user: "priya",
      rating: 5,
      title: "The blue is so much deeper in person.",
      body:
        "Photos do not capture how the cobalt sinks into the white. The brushwork is irregular in the way you want hand-painted work to be.",
      daysAgo: 62,
    },
    {
      user: "isabel",
      rating: 4,
      title: "Smaller than I thought, still lovely.",
      body:
        "Sized for a side dish, not a serving bowl — my fault for not measuring. The piece itself is gorgeous.",
      daysAgo: 91,
    },
  ],
  "wood-fired-anagama-bowl": [
    {
      user: "theo",
      rating: 5,
      title: "No two are alike.",
      body:
        "The ash drift on mine looks like a coastline. You can tell it has lived through a real firing — there is nothing flat about it.",
      daysAgo: 9,
    },
    {
      user: "rafael",
      rating: 5,
      title: "The kiln did half the work.",
      body:
        "Owning one is owning a record of a single night the kiln was lit. That is hard to find at this price point.",
      daysAgo: 47,
    },
    {
      user: "olivia",
      rating: 5,
      title: "Beautiful weight in the hand.",
      body:
        "I keep it on the counter and use it daily for figs and salt. The patina is already deepening.",
      daysAgo: 120,
    },
  ],
  "hand-painted-serving-bowl": [
    {
      user: "amelia",
      rating: 5,
      title: "Centerpiece of the dinner party.",
      body:
        "Three people asked where I bought it before the salad even arrived. Generous, sturdy, dishwasher-fine on the gentle cycle.",
      daysAgo: 22,
    },
    {
      user: "sofia",
      rating: 5,
      title: "The motifs feel inherited.",
      body:
        "There is a quality to the brushwork that machine printing cannot match. Worth the lead time.",
      daysAgo: 73,
    },
    {
      user: "daniel",
      rating: 4,
      title: "Loved it; arrived a week late.",
      body:
        "Worth waiting for. Just plan ahead if you need it for a specific occasion.",
      daysAgo: 110,
    },
  ],
  "olive-pit-bowl": [
    {
      user: "yusuf",
      rating: 5,
      title: "Perfect for what it is.",
      body:
        "Tiny, dense, and the stamped pattern is crisp. I bought two and they sit beside the cheese board.",
      daysAgo: 18,
    },
    {
      user: "claire",
      rating: 5,
      title: "An object I keep picking up.",
      body:
        "Some things you forget about. This is not one of those.",
      daysAgo: 56,
    },
  ],
  "rustic-terracotta-bowl": [
    {
      user: "helena",
      rating: 5,
      title: "Made for olive oil and bread.",
      body:
        "The unglazed interior soaks up oil the way it is meant to. Mine has darkened beautifully over a month of use.",
      daysAgo: 31,
    },
    {
      user: "marcus",
      rating: 4,
      title: "Honest piece of pottery.",
      body:
        "No frills, no shine, just a good shape. The kind of object that disappears into the meal — in a good way.",
      daysAgo: 87,
    },
  ],
  "marbled-pasta-bowl": [
    {
      user: "isabel",
      rating: 5,
      title: "Marbling is unrepeatable.",
      body:
        "I bought four and each one is genuinely different — same vocabulary, different sentence.",
      daysAgo: 25,
    },
    {
      user: "priya",
      rating: 5,
      title: "Holds a proper portion.",
      body:
        "Wide enough for tagliatelle, deep enough for soup. Has become the everyday bowl.",
      daysAgo: 67,
    },
  ],

  // Mugs
  "hand-thrown-coffee-mug": [
    {
      user: "theo",
      rating: 5,
      title: "The handle sits right.",
      body:
        "A surprising number of hand-thrown mugs have handles that feel wrong. This one fits the hand exactly.",
      daysAgo: 11,
    },
    {
      user: "olivia",
      rating: 5,
      title: "Morning ritual upgrade.",
      body:
        "It is heavier than I thought it would be and that is the right answer. Heat retention is excellent.",
      daysAgo: 41,
    },
    {
      user: "rafael",
      rating: 5,
      title: "The ash glaze is the whole point.",
      body:
        "Three different colors band across the body. Photos do not do it justice.",
      daysAgo: 88,
    },
  ],
  "carved-tea-mug": [
    {
      user: "sofia",
      rating: 5,
      title: "The stamp pattern is crisp.",
      body:
        "You can feel the impression on the grip. It makes the mug pleasant to hold even before the tea is in it.",
      daysAgo: 19,
    },
    {
      user: "amelia",
      rating: 5,
      title: "A mug worth having favorites about.",
      body:
        "I have a small collection of hand-stamped mugs and this is the one I reach for.",
      daysAgo: 64,
    },
    {
      user: "daniel",
      rating: 4,
      title: "Lovely, slightly tippy.",
      body:
        "Mine has a very faint wobble on the base. Does not affect the use, but I noticed it.",
      daysAgo: 102,
    },
  ],
  "ribbed-chai-mug": [
    {
      user: "yusuf",
      rating: 5,
      title: "Built for spiced milk drinks.",
      body:
        "The ribbing on the body keeps your hand cool while the inside stays hot. Smart shape.",
      daysAgo: 27,
    },
    {
      user: "claire",
      rating: 5,
      title: "Holds a full serving.",
      body:
        "Generous capacity without feeling heavy. The glaze is matte and pleasing.",
      daysAgo: 79,
    },
  ],
  "speckled-latte-cup": [
    {
      user: "helena",
      rating: 5,
      title: "Café-quality at home.",
      body:
        "Holds the right volume, has the right wall thickness. Perfect crema-friendly rim.",
      daysAgo: 34,
    },
    {
      user: "marcus",
      rating: 5,
      title: "The speckle pattern is exquisite.",
      body:
        "Like a river stone in the hand. The detail rewards close inspection.",
      daysAgo: 95,
    },
  ],

  // Plates
  "azulejo-dinner-plate": [
    {
      user: "priya",
      rating: 5,
      title: "Each plate is its own painting.",
      body:
        "I bought a set of six and laid them out together. The motifs share a vocabulary but every plate is distinct.",
      daysAgo: 21,
    },
    {
      user: "isabel",
      rating: 5,
      title: "Anchor of the table setting.",
      body:
        "A neutral linen runner and these plates is enough. Everything else can be plain.",
      daysAgo: 55,
    },
    {
      user: "theo",
      rating: 5,
      title: "Survived three dinner parties.",
      body:
        "Sturdier than they look. The gold rim on mine has held perfectly.",
      daysAgo: 117,
    },
  ],
  "rustic-charger-plate": [
    {
      user: "olivia",
      rating: 5,
      title: "Substantial in the best way.",
      body:
        "These are heavy plates that make food look serious. Worth the weight.",
      daysAgo: 16,
    },
    {
      user: "rafael",
      rating: 4,
      title: "Good for hosting, less for daily.",
      body:
        "Storage is the only catch — they take real cabinet space. The plates themselves are gorgeous.",
      daysAgo: 76,
    },
  ],
  "coupe-salad-plate": [
    {
      user: "amelia",
      rating: 5,
      title: "The curve does the work.",
      body:
        "Salads stay where you put them. A small thing that matters more than you think.",
      daysAgo: 48,
    },
    {
      user: "sofia",
      rating: 5,
      title: "Just the right size.",
      body:
        "Between a side and a dinner — versatile for how I actually eat.",
      daysAgo: 99,
    },
  ],

  // Vases
  "bulbous-hand-painted-vase": [
    {
      user: "claire",
      rating: 5,
      title: "Stops you in the hallway.",
      body:
        "Set it on a sideboard with a single olive branch. Done — the room is composed.",
      daysAgo: 24,
    },
    {
      user: "daniel",
      rating: 5,
      title: "The painting is the piece.",
      body:
        "Flowers are optional. This is sculpture you can also use.",
      daysAgo: 59,
    },
    {
      user: "yusuf",
      rating: 5,
      title: "Genuinely heirloom-quality.",
      body:
        "The kind of object you keep moving room to room because every room benefits from it.",
      daysAgo: 132,
    },
  ],
  "floral-bud-vase": [
    {
      user: "helena",
      rating: 5,
      title: "Small, precise, lovely.",
      body:
        "A single ranunculus and it is enough. Worth having a few of these scattered around.",
      daysAgo: 13,
    },
    {
      user: "isabel",
      rating: 5,
      title: "The proportions are exactly right.",
      body:
        "Bud vases are easy to get wrong. This one isn't.",
      daysAgo: 71,
    },
  ],
  "tall-calla-lily-vase": [
    {
      user: "marcus",
      rating: 5,
      title: "Built for tall stems.",
      body:
        "Stable, doesn't tip with a heavy lily, and the neck holds the angle.",
      daysAgo: 40,
    },
    {
      user: "priya",
      rating: 5,
      title: "Beautiful empty.",
      body:
        "I leave it empty most of the time. The form itself is enough.",
      daysAgo: 103,
    },
  ],

  // Planters
  "hand-painted-azulejo-planter": [
    {
      user: "theo",
      rating: 5,
      title: "Made the kitchen herb corner.",
      body:
        "Basil in azulejo somehow becomes architecture. Drainage is good and the glaze has not chipped.",
      daysAgo: 17,
    },
    {
      user: "olivia",
      rating: 5,
      title: "Functional and beautiful.",
      body:
        "I bought two for the windowsill. The painting holds up under direct sun, which I had worried about.",
      daysAgo: 52,
    },
    {
      user: "rafael",
      rating: 5,
      title: "Worth the lead time.",
      body:
        "Shipping took about ten days. The piece more than justified the wait.",
      daysAgo: 109,
    },
  ],
  "italian-citrus-pot": [
    {
      user: "amelia",
      rating: 5,
      title: "Pairs perfectly with a small lemon tree.",
      body:
        "The shape tapers slightly — looks intentional, not generic. The terracotta has a warm tone, not the cold orange of mass-produced pots.",
      daysAgo: 36,
    },
    {
      user: "sofia",
      rating: 4,
      title: "Heavy to ship, worth it once it arrives.",
      body:
        "Shipping was an event. The pot itself is excellent.",
      daysAgo: 84,
    },
  ],
  "tall-olive-tree-planter": [
    {
      user: "claire",
      rating: 5,
      title: "Anchors a balcony.",
      body:
        "Big, beautiful, and the drainage hole is well-placed. My olive tree settled in immediately.",
      daysAgo: 28,
    },
    {
      user: "daniel",
      rating: 5,
      title: "Form is everything.",
      body:
        "The taper at the foot is what makes this. Generic pots get this wrong.",
      daysAgo: 96,
    },
  ],
};

// ---------------------------------------------------------------------------
// Generated reviews — every product NOT in REVIEWS_BY_SLUG gets a believable
// set, derived deterministically from its slug so re-runs are identical and the
// (product_id, user_id) upsert stays idempotent. Authoring the copy is a
// curation taste call (see CLAUDE.md); it's kept generic within a category (no
// color/size/name references) so any product in that category can draw from it.
// ---------------------------------------------------------------------------

type Snippet = { title: string; body: string };

const COPY_POOLS: Record<string, Snippet[]> = {
  bowls: [
    { title: "Everyday bowl now.", body: "It has quietly become the one I reach for first — breakfast, soup, a handful of olives. The weight feels right in the hand." },
    { title: "Better in person.", body: "The glaze has a depth the photos only hint at. Up close you can see the maker's hand in every curve." },
    { title: "Holds a proper portion.", body: "Generous without being clumsy. Deep enough for a real meal, shallow enough to serve from." },
    { title: "No two exactly alike.", body: "Bought a couple and each has its own small variations. They read as a set but none of them is a copy." },
    { title: "Sturdier than it looks.", body: "I was braced for something delicate; it has shrugged off months of daily use without a chip." },
    { title: "The glaze pools beautifully.", body: "Where it gathers toward the base the color deepens. A small detail that makes it feel considered." },
    { title: "Sits well on the table.", body: "Balanced base, no wobble, and it stacks more neatly than I expected for a hand-thrown piece." },
    { title: "A gift that landed.", body: "Gave one to my sister and immediately regretted not keeping it. Ordered a second for myself." },
    { title: "Honest, tactile object.", body: "Nothing flashy — just a really good shape that feels considered every time I pick it up." },
    { title: "Dishwasher has been fine.", body: "I hand-wash most things but this has gone through the gentle cycle without any change to the finish." },
    { title: "Warmer in tone than expected.", body: "Photos skew cooler than reality; in my kitchen light it reads soft and warm. No complaints." },
    { title: "Worth the small splurge.", body: "More than I usually spend on a bowl, and I haven't thought about the price once since it arrived." },
  ],
  mugs: [
    { title: "The handle sits right.", body: "So many hand-thrown mugs get the handle wrong. This one fits the fingers exactly and balances when full." },
    { title: "Holds heat well.", body: "Coffee stays warm noticeably longer than in my old mug. The wall thickness is clearly doing its job." },
    { title: "Morning ritual upgrade.", body: "It is a little heavier than a factory mug and that is exactly right — it feels like a real object." },
    { title: "Lovely rim.", body: "Thin enough at the lip to drink from comfortably, which is rarer than it should be." },
    { title: "The glaze is the point.", body: "Bands of color shift across the body depending on the light. I keep turning it in my hand." },
    { title: "Right capacity.", body: "A proper full cup, not the mean little pour some mugs give you. One fill gets me through the morning." },
    { title: "Becomes a favorite fast.", body: "I have a cabinet of mugs and somehow only reach for this one now. The others can feel neglected." },
    { title: "Comfortable to cradle.", body: "On a cold morning I hold it with both hands and it is genuinely pleasant — warm but never too hot to grip." },
    { title: "Survives daily use.", body: "Daily coffee, daily wash, and it still looks new. No crazing, no handle worries." },
    { title: "Hand-made, in a good way.", body: "Tiny irregularities that remind you a person threw this. It has character without being clumsy." },
    { title: "Gifted and copied.", body: "Brought one to the office and two coworkers asked where to get their own. That says enough." },
    { title: "Just the right weight.", body: "Substantial in the hand without being a workout to lift. The balance when full is spot on." },
  ],
  plates: [
    { title: "Makes food look serious.", body: "Even a simple weeknight plate looks composed on these. They do a lot of quiet work." },
    { title: "Survived the dinner party.", body: "Hosted six and they came through unscathed. Sturdier than the elegant look suggests." },
    { title: "Each one a little different.", body: "Bought a set and laid them out — same vocabulary, every plate its own sentence. I love that." },
    { title: "Anchor of the table.", body: "A plain linen runner and these is all the styling a table needs. Everything else can stay simple." },
    { title: "Good weight.", body: "Substantial without being unwieldy. They feel like proper plates, not an afterthought." },
    { title: "The rim holds up.", body: "Several dinners in and the edge detail is perfect — no wear, no chips. Reassuring at this quality." },
    { title: "Photographs beautifully.", body: "Half my dinners end up on camera now. The surface catches light in a way that flatters the food." },
    { title: "Right size for how we eat.", body: "Between a side and a full dinner plate — versatile for the way meals actually go here." },
    { title: "Stacks reasonably.", body: "For hand-made pieces they nest better than I feared. Cabinet space is manageable." },
    { title: "Daily-driver quality.", body: "I expected to save these for guests; they have become the everyday set instead. No regrets." },
    { title: "Warm, not cold white.", body: "The tone is soft and inviting rather than clinical. It makes the whole table feel warmer." },
    { title: "A keeper.", body: "The kind of plate you imagine still using in ten years. Built to be lived with." },
  ],
  vases: [
    { title: "Stops you in the hallway.", body: "A single stem and the room is composed. It earns its place even before you add flowers." },
    { title: "Beautiful empty.", body: "I leave it bare most of the time. The form alone is enough to hold a corner of the room." },
    { title: "The form is the piece.", body: "Flowers are optional — this is sculpture you can also use. It reads as intentional from every side." },
    { title: "Holds stems at the right angle.", body: "The neck supports an arrangement instead of letting it flop. Small thing, big difference." },
    { title: "Heavier base than expected.", body: "It does not tip with a top-heavy bunch. Reassuringly stable for something this graceful." },
    { title: "Glaze has real depth.", body: "The color shifts as you move around it. Photos flatten what is actually a very alive surface." },
    { title: "Moved it to every room.", body: "It keeps migrating because every room looks better with it in the corner. Highest praise I have." },
    { title: "Heirloom feel.", body: "The kind of object you imagine handing down. It does not feel disposable in any way." },
    { title: "Proportions are right.", body: "Vases are easy to get wrong; this one is balanced top to bottom. Nothing about it feels off." },
    { title: "Watertight and well-made.", body: "No seepage, no surprises — just a properly finished piece that does its job and looks lovely doing it." },
    { title: "Quietly dramatic.", body: "Understated until you really look, then you can't stop. A confident, restrained shape." },
    { title: "Gift-worthy.", body: "Bought one as a housewarming present and nearly kept it. Ordered a second so I could." },
  ],
  planters: [
    { title: "Made the plant corner.", body: "Greenery suddenly looks like it belongs. The pot turns a houseplant into part of the room." },
    { title: "Drainage is well thought out.", body: "The hole is placed properly and water moves through cleanly. My plant settled in without sulking." },
    { title: "Holds up in the sun.", body: "On a bright windowsill for weeks now and the finish has not faded or chipped. No worries there." },
    { title: "Substantial and stable.", body: "Heavy enough that it doesn't tip with a tall plant. It feels planted, in every sense." },
    { title: "Warm terracotta tone.", body: "None of the cold orange of mass-produced pots — the color is soft and earthy. Much nicer in person." },
    { title: "Functional and beautiful.", body: "It does the practical job and still looks like an object you chose, not just a container." },
    { title: "Worth the wait.", body: "Shipping took a little while; the piece more than justified it the moment it arrived." },
    { title: "Anchors the balcony.", body: "Big, handsome, and it grounds the whole space. The plant looks twice as good in it." },
    { title: "The taper is the detail.", body: "The narrowing toward the foot is what lifts it above a generic pot. Someone clearly cared." },
    { title: "Repotted happily.", body: "Plenty of room for roots and easy to work with. My plant has visibly perked up since the move." },
    { title: "Pairs with everything.", body: "Goes with the rest of the room without trying. A quietly versatile shape." },
    { title: "Built to last.", body: "Feels like it will outlive several plants. Solid, well-finished, no weak points." },
  ],
};

// Fallback for any category without a dedicated pool.
const UNIVERSAL_POOL: Snippet[] = [
  { title: "Exceeded expectations.", body: "I had high hopes and it still surprised me. The craftsmanship shows the moment you handle it." },
  { title: "Better in person.", body: "Photos don't quite capture it. The detail and finish reward a close look." },
  { title: "A considered object.", body: "Everything about it feels deliberate. The kind of piece you keep noticing." },
  { title: "Beautifully made.", body: "No rough edges, no shortcuts — just a really well-finished piece I'm glad I bought." },
  { title: "Worth it.", body: "A little more than I usually spend, and I haven't second-guessed it once." },
  { title: "Feels hand-made.", body: "Small irregularities that remind you a person made this. Character without clumsiness." },
  { title: "Gift that landed.", body: "Gave one away and immediately wanted my own. Ordered a second." },
  { title: "Lives up to the photos.", body: "Exactly what I hoped for, arrived well-packed, and looks at home right away." },
  { title: "Quietly excellent.", body: "Nothing showy — just done right. It has earned its place." },
  { title: "Would buy again.", body: "Already eyeing a second. The quality makes it an easy decision." },
  { title: "Holds up to daily use.", body: "Weeks in and it still looks new. Made to be used, not just admired." },
  { title: "Genuinely lovely.", body: "One of those purchases you feel good about every time you use it." },
];

// FNV-1a (32-bit) hash of the slug → PRNG seed.
function hashSeed(str: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i += 1) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

// mulberry32 — small, fast, deterministic PRNG returning [0, 1).
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const pickInt = (rand: () => number, min: number, maxInclusive: number) =>
  min + Math.floor(rand() * (maxInclusive - min + 1));

function shuffle<T>(arr: readonly T[], rand: () => number): T[] {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// 5★ skews realistic for handmade goods; the occasional 4★/3★ adds texture.
function pickRating(rand: () => number): number {
  const r = rand();
  if (r < 0.75) return 5;
  if (r < 0.95) return 4;
  return 3;
}

function generateReviews(slug: string, categorySlug: string): ReviewSeed[] {
  const rand = mulberry32(hashSeed(slug));
  const count = pickInt(rand, 2, 6);
  const personas = shuffle(SEED_USERS, rand).slice(0, count);
  const pool = COPY_POOLS[categorySlug] ?? UNIVERSAL_POOL;
  const snippets = shuffle(pool, rand).slice(0, count);
  return personas.map((persona, k) => {
    const snippet = snippets[k] ?? snippets[snippets.length - 1];
    const rating = pickRating(rand);
    // Spread createdAt across ~9–160 days, jittered, so the list looks natural.
    const daysAgo = Math.round(9 + (151 * (k + rand() * 0.85)) / count);
    return {
      user: persona.handle,
      rating,
      title: snippet.title,
      body: snippet.body,
      daysAgo,
    };
  });
}

// ---------------------------------------------------------------------------
// Seed routine
// ---------------------------------------------------------------------------

const { db, client } = createDb(process.env.DATABASE_URL!);

async function seed() {
  await client.connect();
  console.log("Seeding Reviews (upsert — existing rows preserved)...");

  // Hash passwords once outside the transaction. Same password for every
  // seed user — none of these accounts are meant for actual sign-in.
  const seedPasswordHash = await hashPassword("seed-only-account");

  for (const reviewList of Object.values(REVIEWS_BY_SLUG)) {
    for (const r of reviewList) {
      if (!SEED_USERS.find((u) => u.handle === r.user)) {
        throw new Error(`Review references unknown user handle: ${r.user}`);
      }
    }
  }

  await db.transaction(async (tx) => {
    // 1. Upsert seed users; build handle → id map.
    const userIds = new Map<string, string>();
    for (const u of SEED_USERS) {
      const { id } = await upsertSeedUserByEmail(tx, {
        email: emailFor(u.handle),
        firstName: u.firstName,
        lastName: u.lastName,
        passwordHash: seedPasswordHash,
      });
      userIds.set(u.handle, id);
    }
    console.log(`  users: ${userIds.size} seeded shoppers ready`);

    // 2. Load every product with its category slug (drives copy flavor).
    const allProducts = (await tx
      .select({
        id: products.id,
        slug: products.slug,
        category: categories.slug,
      })
      .from(products)
      .innerJoin(categories, eq(products.categoryId, categories.id))) as Array<{
      id: string;
      slug: string;
      category: string;
    }>;
    console.log(`  products: ${allProducts.length} found`);

    // 3. Upsert reviews for every product — curated copy where we have it,
    //    deterministically generated copy everywhere else.
    let curatedReviews = 0;
    let generatedReviews = 0;
    let productsCovered = 0;
    for (const p of allProducts) {
      const curated = REVIEWS_BY_SLUG[p.slug];
      const items = curated ?? generateReviews(p.slug, p.category);
      if (items.length === 0) continue;
      for (const item of items) {
        const userId = userIds.get(item.user)!;
        const createdAt = new Date(
          Date.now() - item.daysAgo * 24 * 60 * 60 * 1000,
        );
        await upsertReviewByProductAndUser(tx, {
          productId: p.id,
          userId,
          rating: item.rating,
          title: item.title,
          body: item.body,
          verified: true,
          createdAt,
        });
      }
      if (curated) curatedReviews += items.length;
      else generatedReviews += items.length;
      productsCovered += 1;
    }

    // Curated slugs with no matching product (category not seeded yet) are
    // simply skipped — warn rather than fail.
    const resolved = new Set(allProducts.map((p) => p.slug));
    const missingCurated = Object.keys(REVIEWS_BY_SLUG).filter(
      (s) => !resolved.has(s),
    );
    if (missingCurated.length > 0) {
      console.warn(
        `  · ${missingCurated.length} curated slug(s) have no product yet — run db:seed:<category> first:`,
      );
      for (const s of missingCurated) console.warn(`      - ${s}`);
    }

    console.log(
      `\n  total: ${curatedReviews + generatedReviews} review(s) across ` +
        `${productsCovered} product(s) ` +
        `(${curatedReviews} curated + ${generatedReviews} generated)`,
    );
  });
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
