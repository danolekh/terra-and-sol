/**
 * Populate-only — does NOT re-assert products, variants, or any image
 * manifest. Touches:
 *
 *   - category_attributes: inserts new family rows (colorFamily,
 *     sizeFamily, techniqueFamily, originCountry) per category; flips the
 *     existing specific rows (color, size, technique, origin_region) to
 *     isFilterable=false so the sidebar shows the family axis only;
 *     backfills the group_key column on boolean rows ("care" vs
 *     "features") so the panel can group them.
 *   - attribute_values: upserts each family's roots and per-specific
 *     parent links from the per-category maps below.
 *
 * Existing rows in products / variants / product_attributes /
 * variant_attributes / product_images are NOT touched.
 *
 * Run: npx tsx scripts/populate-attribute-values.ts
 *
 * Re-runnable: every write uses ON CONFLICT DO UPDATE keyed on the table's
 * unique constraint, so re-running converges to the same state without
 * duplicating rows.
 */

import { config } from "dotenv";
import { and, eq, inArray, sql } from "drizzle-orm";
import { createDb } from "./lib/d1-db";
import {
  categories,
  categoryAttributes,
} from "#/db/schema";
import {
  seedColorFamilies,
  seedSizeFamilies,
  seedTechniqueFamilies,
  seedOriginCountries,
} from "./lib/attribute-families";

// ---------------------------------------------------------------------------
// Per-category color → family mappings.
// ---------------------------------------------------------------------------

const BOWLS_COLOR_FAMILIES: Record<string, string> = {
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

const PLATES_COLOR_FAMILIES: Record<string, string> = {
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

const VASES_COLOR_FAMILIES: Record<string, string> = {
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

const MUGS_COLOR_FAMILIES: Record<string, string> = {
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

const PLANTERS_COLOR_FAMILIES: Record<string, string> = {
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

// ---------------------------------------------------------------------------
// Per-category size → family mappings.
// ---------------------------------------------------------------------------

const BOWLS_SIZE_FAMILIES: Record<string, string> = {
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

const PLATES_SIZE_FAMILIES: Record<string, string> = {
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

const MUGS_SIZE_FAMILIES: Record<string, string> = {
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

const VASES_SIZE_FAMILIES: Record<string, string> = {
  "Small":    "small",
  "Stem":     "small",
  "Medium":   "medium",
  "Standard": "medium",
  "Large":    "large",
  "Tall":     "large",
};

const PLANTERS_SIZE_FAMILIES: Record<string, string> = {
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
  "Long":        "large",
  "XL":           "large",
};

// ---------------------------------------------------------------------------
// Per-category technique → family mappings.
// ---------------------------------------------------------------------------

const BOWLS_TECHNIQUE_FAMILIES: Record<string, string> = {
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

const PLATES_TECHNIQUE_FAMILIES: Record<string, string> = {
  "Wheel-thrown":           "thrown",
  "Hand-painted azulejo":   "decorated",
  "Hand-stamped impression":"decorated",
  "Mosaic-inlay painted":   "decorated",
  "Reactive glaze":         "decorated",
  "Wax-resist":             "decorated",
};

const MUGS_TECHNIQUE_FAMILIES: Record<string, string> = {
  "Hand-thrown":                     "thrown",
  "Wheel-thrown":                    "thrown",
  "Wheel-thrown banded glaze":       "thrown",
  "Wheel-thrown unglazed exterior":  "thrown",
  "Hand-pinched":                    "hand-built",
  "Hand-faceted":                    "hand-built",
  "Hand-ribbed":                     "hand-built",
  "Hand-hammered texture":           "hand-built",
  "Slip-cast hand-glazed":           "cast",
  "Slip-cast hand-painted":          "cast",
  "Hand-painted folk motif":         "decorated",
  "Marbled agateware":               "decorated",
  "Sgraffito carved":                "decorated",
  "Speckle-glazed":                  "decorated",
};

const VASES_TECHNIQUE_FAMILIES: Record<string, string> = {
  "Hand-painted wheel-thrown": "thrown",
  "Wheel-thrown":              "thrown",
  "Wheel-thrown brushed-glaze":"thrown",
  "Wheel-thrown hand-glazed":  "thrown",
  "Wheel-thrown layered-glaze":"thrown",
  "Wheel-thrown twin-handled": "thrown",
  "Wheel-thrown unglazed":     "thrown",
  "Hand-coiled":               "hand-built",
  "Hand-coiled sgraffito":     "hand-built",
  "Hand-pinched":              "hand-built",
  "Slip-cast hand-finished":   "cast",
  "Hand-carved relief":        "decorated",
  "Hand-painted banded":       "decorated",
  "Hand-painted brushwork":    "decorated",
  "Sgraffito carved":          "decorated",
};

const PLANTERS_TECHNIQUE_FAMILIES: Record<string, string> = {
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

// ---------------------------------------------------------------------------
// Per-category origin → country mappings.
// ---------------------------------------------------------------------------

const BOWLS_ORIGINS_BY_COUNTRY: Record<string, string> = {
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

const PLATES_ORIGINS_BY_COUNTRY: Record<string, string> = {
  "Andalusia, Spain":      "spain",
  "Coastal Galicia, Spain":"spain",
  "Provence, France":      "france",
  "Sicily, Italy":         "italy",
  "Sintra, Portugal":      "portugal",
  "Tuscany, Italy":        "italy",
};

const MUGS_ORIGINS_BY_COUNTRY: Record<string, string> = {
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

const VASES_ORIGINS_BY_COUNTRY: Record<string, string> = {
  "Alentejo Portugal":          "portugal",
  "Algarve, Portugal":          "portugal",
  "Andalusia Spain":            "spain",
  "Apulia, Italy":              "italy",
  "Catalonia, Spain":           "spain",
  "Coastal Portugal":           "portugal",
  "Crete Greece":               "greece",
  "Faenza, Italy":              "italy",
  "Galicia, Spain":             "spain",
  "Limoges, France":            "france",
  "Northern Portugal":          "portugal",
  "Sintra, Portugal":           "portugal",
  "Southern Portugal":          "portugal",
  "Stoke-on-Trent, England":    "england",
  "Tuscany, Italy":             "italy",
  "Évora, Portugal":            "portugal",
};

const PLANTERS_ORIGINS_BY_COUNTRY: Record<string, string> = {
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

// ---------------------------------------------------------------------------
// Boolean → group_key mapping. "Care" = safety/dishwasher-style;
// "Features" = everything else. Unlisted boolean attributes stay null
// (each renders its own accordion section, current behavior).
// ---------------------------------------------------------------------------

const BOOLEAN_GROUP_KEYS: Record<string, "care" | "features"> = {
  dishwasher_safe:  "care",
  microwave_safe:   "care",
  oven_safe:        "care",
  food_safe:        "care",
  handmade:         "features",
  frost_resistant:  "features",
  drainage_hole:    "features",
  watertight:       "features",
  includes_saucer:  "features",
  one_of_a_kind:    "features",
};

// ---------------------------------------------------------------------------
// Per-category bundle.
// ---------------------------------------------------------------------------

type CategoryBundle = {
  slug: string;
  colorFamilies: Record<string, string>;
  sizeFamilies: Record<string, string>;
  techniqueFamilies: Record<string, string>;
  originsByCountry: Record<string, string>;
};

const CATEGORY_BUNDLES: CategoryBundle[] = [
  {
    slug: "bowls",
    colorFamilies: BOWLS_COLOR_FAMILIES,
    sizeFamilies: BOWLS_SIZE_FAMILIES,
    techniqueFamilies: BOWLS_TECHNIQUE_FAMILIES,
    originsByCountry: BOWLS_ORIGINS_BY_COUNTRY,
  },
  {
    slug: "plates",
    colorFamilies: PLATES_COLOR_FAMILIES,
    sizeFamilies: PLATES_SIZE_FAMILIES,
    techniqueFamilies: PLATES_TECHNIQUE_FAMILIES,
    originsByCountry: PLATES_ORIGINS_BY_COUNTRY,
  },
  {
    slug: "vases",
    colorFamilies: VASES_COLOR_FAMILIES,
    sizeFamilies: VASES_SIZE_FAMILIES,
    techniqueFamilies: VASES_TECHNIQUE_FAMILIES,
    originsByCountry: VASES_ORIGINS_BY_COUNTRY,
  },
  {
    slug: "mugs",
    colorFamilies: MUGS_COLOR_FAMILIES,
    sizeFamilies: MUGS_SIZE_FAMILIES,
    techniqueFamilies: MUGS_TECHNIQUE_FAMILIES,
    originsByCountry: MUGS_ORIGINS_BY_COUNTRY,
  },
  {
    slug: "planters",
    colorFamilies: PLANTERS_COLOR_FAMILIES,
    sizeFamilies: PLANTERS_SIZE_FAMILIES,
    techniqueFamilies: PLANTERS_TECHNIQUE_FAMILIES,
    originsByCountry: PLANTERS_ORIGINS_BY_COUNTRY,
  },
];

// ---------------------------------------------------------------------------
// category_attributes upserts: family rows + flip specifics to
// !isFilterable.
// ---------------------------------------------------------------------------

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Tx = any;

type FamilyDef = {
  attributeName: string;
  displayLabel: string;
  rendererKey: string;
  displayOrder: number;
};

const FAMILY_DEFS: FamilyDef[] = [
  { attributeName: "colorFamily",     displayLabel: "Color",     rendererKey: "swatch-family", displayOrder: 95  },
  { attributeName: "sizeFamily",      displayLabel: "Size",      rendererKey: "pill",          displayOrder: 105 },
  { attributeName: "techniqueFamily", displayLabel: "Technique", rendererKey: "pill",          displayOrder: 15  },
  { attributeName: "originCountry",   displayLabel: "Origin",    rendererKey: "pill",          displayOrder: 25  },
];

async function upsertFamilyRow(
  tx: Tx,
  categoryId: string,
  def: FamilyDef,
): Promise<void> {
  const scope = def.attributeName === "colorFamily" || def.attributeName === "sizeFamily"
    ? "variant"
    : "product";
  await tx
    .insert(categoryAttributes)
    .values({
      categoryId,
      attributeName: def.attributeName,
      displayLabel: def.displayLabel,
      dataType: "text",
      unit: null,
      isFilterable: true,
      displayOrder: def.displayOrder,
      scope,
      rendererKey: def.rendererKey,
      groupKey: null,
    })
    .onConflictDoUpdate({
      target: [categoryAttributes.categoryId, categoryAttributes.attributeName],
      set: {
        displayLabel: sql`excluded."display_label"`,
        dataType: sql`excluded."data_type"`,
        unit: sql`excluded."unit"`,
        isFilterable: sql`excluded."is_filterable"`,
        displayOrder: sql`excluded."display_order"`,
        scope: sql`excluded."scope"`,
        rendererKey: sql`excluded."renderer_key"`,
      },
    });
}

const SPECIFIC_ATTRS_TO_FLIP = ["color", "size", "technique", "origin_region"] as const;

async function flipSpecificUnfilterable(
  tx: Tx,
  categoryId: string,
  attributeName: string,
): Promise<void> {
  await tx
    .update(categoryAttributes)
    .set({ isFilterable: false })
    .where(
      and(
        eq(categoryAttributes.categoryId, categoryId),
        eq(categoryAttributes.attributeName, attributeName),
      ),
    );
}

async function backfillBooleanGroupKeys(
  tx: Tx,
  categoryId: string,
): Promise<void> {
  // For each known boolean attr → group key pair, UPDATE the row when it
  // exists in this category. Unknown booleans keep null group_key.
  for (const [attrName, groupKey] of Object.entries(BOOLEAN_GROUP_KEYS)) {
    await tx
      .update(categoryAttributes)
      .set({ groupKey })
      .where(
        and(
          eq(categoryAttributes.categoryId, categoryId),
          eq(categoryAttributes.attributeName, attrName),
        ),
      );
  }
}

// ---------------------------------------------------------------------------
// Main
// ---------------------------------------------------------------------------

config({ path: [".env.local", ".env"] });

const { db, client } = createDb(process.env.DATABASE_URL!);

async function main() {
  await client.connect();
  console.log("Populating attribute_values (no products/variants touched)...");

  for (const cat of CATEGORY_BUNDLES) {
    const found = (await db
      .select({ id: categories.id, name: categories.name })
      .from(categories)
      .where(eq(categories.slug, cat.slug))
      .limit(1)) as Array<{ id: string; name: string }>;
    const category = found[0];
    if (!category) {
      console.warn(`  ${cat.slug}: category not found in DB; skipping.`);
      continue;
    }
    console.log(`\n${category.name} (${cat.slug})`);

    await db.transaction(async (tx) => {
      // 1. Family rows on category_attributes.
      for (const def of FAMILY_DEFS) {
        await upsertFamilyRow(tx, category.id, def);
      }
      console.log(`  category_attributes: ${FAMILY_DEFS.length} family rows upserted`);

      // 2. Flip specifics to !isFilterable.
      for (const attr of SPECIFIC_ATTRS_TO_FLIP) {
        await flipSpecificUnfilterable(tx, category.id, attr);
      }
      console.log(`  category_attributes: ${SPECIFIC_ATTRS_TO_FLIP.join("/")} -> !isFilterable`);

      // 3. Backfill boolean group_keys.
      await backfillBooleanGroupKeys(tx, category.id);
      console.log(`  category_attributes: boolean group_key backfilled`);

      // 4. attribute_values: roots + child links.
      await seedColorFamilies(tx, {
        colorFamilies: cat.colorFamilies,
        usedColors: Object.keys(cat.colorFamilies),
      });
      await seedSizeFamilies(tx, {
        sizeFamilies: cat.sizeFamilies,
        usedSizes: Object.keys(cat.sizeFamilies),
      });
      await seedTechniqueFamilies(tx, {
        techniqueFamilies: cat.techniqueFamilies,
        usedTechniques: Object.keys(cat.techniqueFamilies),
      });
      await seedOriginCountries(tx, {
        originsByCountry: cat.originsByCountry,
        usedOrigins: Object.keys(cat.originsByCountry),
      });
    });
  }

  console.log("\nDone.");
}

main()
  .catch((err) => {
    console.error("Populate failed:", err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await client.end();
    process.exit(process.exitCode ?? 0);
  });

// Re-exports kept for backwards compatibility if anything else imports
// from this module (currently nothing does — but cheap insurance).
export { inArray };
