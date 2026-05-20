import {
  pgTable,
  uuid,
  text,
  varchar,
  integer,
  date,
  timestamp,
  index,
} from "drizzle-orm/pg-core";

// One row per artisan. Studio fields live on the same row (1:1) — moving
// to a `studios` table is a small migration if an artisan ever needs more
// than one workplace, but the editorial UX assumes one studio per maker.
export const artisans = pgTable(
  "artisans",
  {
    id: uuid("id").primaryKey(),
    slug: text("slug").unique().notNull(),

    // Identity
    name: varchar("name", { length: 120 }).notNull(),
    craft: varchar("craft", { length: 120 }).notNull(),
    bio: text("bio").notNull(),
    story: text("story"),

    // Geography — text columns now, can normalize into a `countries` table
    // later. `countryCode` is ISO-3166 alpha-2 ("PT", "ES", "GR", "MA", "LB").
    countryCode: varchar("country_code", { length: 2 }).notNull(),
    countryName: varchar("country_name", { length: 80 }).notNull(),
    region: varchar("region", { length: 120 }),
    city: varchar("city", { length: 120 }),

    // Studio (the artisan's workplace)
    studioName: varchar("studio_name", { length: 160 }),
    studioBlurb: text("studio_blurb"),
    studioAddress: text("studio_address"),
    studioEstablishedYear: integer("studio_established_year"),

    // Timeline
    workingSinceYear: integer("working_since_year").notNull(),
    withTerraSolSince: date("with_terra_sol_since").notNull(),

    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (t) => [index("artisans_country_idx").on(t.countryCode)],
);

export type Artisan = typeof artisans.$inferSelect;
export type NewArtisan = typeof artisans.$inferInsert;
