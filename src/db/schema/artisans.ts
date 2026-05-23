import { sql } from "drizzle-orm";
import {
  sqliteTable,
  text,
  integer,
  index,
} from "drizzle-orm/sqlite-core";

// One row per artisan. Studio fields live on the same row (1:1) — moving
// to a `studios` table is a small migration if an artisan ever needs more
// than one workplace, but the editorial UX assumes one studio per maker.
export const artisans = sqliteTable(
  "artisans",
  {
    id: text("id").primaryKey(),
    slug: text("slug").unique().notNull(),

    // Identity
    name: text("name").notNull(),
    craft: text("craft").notNull(),
    bio: text("bio").notNull(),
    story: text("story"),

    // Geography — text columns now, can normalize into a `countries` table
    // later. `countryCode` is ISO-3166 alpha-2 ("PT", "ES", "GR", "MA", "LB").
    countryCode: text("country_code").notNull(),
    countryName: text("country_name").notNull(),
    region: text("region"),
    city: text("city"),

    // Studio (the artisan's workplace)
    studioName: text("studio_name"),
    studioBlurb: text("studio_blurb"),
    studioAddress: text("studio_address"),
    studioEstablishedYear: integer("studio_established_year"),

    // Timeline
    workingSinceYear: integer("working_since_year").notNull(),
    // ISO-8601 date string (YYYY-MM-DD). SQLite has no date type; we keep
    // a text column for date-only values to avoid the timezone ambiguity
    // that would come with a unix timestamp.
    withTerraSolSince: text("with_terra_sol_since").notNull(),

    createdAt: integer("created_at", { mode: "timestamp" })
      .default(sql`(unixepoch())`)
      .notNull(),
  },
  (t) => [index("artisans_country_idx").on(t.countryCode)],
);

export type Artisan = typeof artisans.$inferSelect;
export type NewArtisan = typeof artisans.$inferInsert;
