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
import { inArray } from "drizzle-orm";
import { createDb } from "./lib/d1-db";
import { products } from "#/db/schema";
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

    // 2. Resolve all referenced product slugs → ids in one query.
    const slugs = Object.keys(REVIEWS_BY_SLUG);
    const productRows = (await tx
      .select({ id: products.id, slug: products.slug })
      .from(products)
      .where(inArray(products.slug, slugs))) as Array<{
      id: string;
      slug: string;
    }>;
    const productIds = new Map<string, string>();
    for (const r of productRows) productIds.set(r.slug, r.id);

    const missing = slugs.filter((s) => !productIds.has(s));
    if (missing.length > 0) {
      console.warn(
        `  · skipping ${missing.length} unresolved product slug(s) — run db:seed:<category> first:`,
      );
      for (const s of missing) console.warn(`      - ${s}`);
    }

    // 3. Upsert reviews per resolved product.
    let totalReviews = 0;
    for (const [slug, items] of Object.entries(REVIEWS_BY_SLUG)) {
      const productId = productIds.get(slug);
      if (!productId) continue;
      for (const item of items) {
        const userId = userIds.get(item.user)!;
        const createdAt = new Date(
          Date.now() - item.daysAgo * 24 * 60 * 60 * 1000,
        );
        await upsertReviewByProductAndUser(tx, {
          productId,
          userId,
          rating: item.rating,
          title: item.title,
          body: item.body,
          verified: true,
          createdAt,
        });
        totalReviews += 1;
      }
      console.log(`  reviews: ${slug} — ${items.length} upserted`);
    }

    console.log(
      `\n  total: ${totalReviews} review(s) across ${productIds.size}/${slugs.length} resolved product(s)`,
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
