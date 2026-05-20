import {
  pgTable,
  serial,
  uuid,
  integer,
  varchar,
  text,
  unique,
} from "drizzle-orm/pg-core";
import { artisans } from "./artisans";

// Weekly schedule, one row per (artisan, day_of_week). Days follow JS
// Date.getDay() conventions: 0 = Sunday … 6 = Saturday.
// opensAt + closesAt both null → closed that day.
// Stored as varchar("09:00") rather than `time` so the value is timezone-
// naive — it's the artisan's local clock, which is what the UI shows.
export const artisanHours = pgTable(
  "artisan_hours",
  {
    id: serial("id").primaryKey(),
    artisanId: uuid("artisan_id")
      .references(() => artisans.id, { onDelete: "cascade" })
      .notNull(),
    dayOfWeek: integer("day_of_week").notNull(),
    opensAt: varchar("opens_at", { length: 5 }),
    closesAt: varchar("closes_at", { length: 5 }),
    note: text("note"),
  },
  (t) => [unique("artisan_hours_one_per_day").on(t.artisanId, t.dayOfWeek)],
);

export type ArtisanHours = typeof artisanHours.$inferSelect;
export type NewArtisanHours = typeof artisanHours.$inferInsert;
