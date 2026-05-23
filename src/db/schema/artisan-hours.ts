import {
  sqliteTable,
  integer,
  text,
  unique,
} from "drizzle-orm/sqlite-core";
import { artisans } from "./artisans";

// Weekly schedule, one row per (artisan, day_of_week). Days follow JS
// Date.getDay() conventions: 0 = Sunday … 6 = Saturday.
// opensAt + closesAt both null → closed that day.
// Stored as text ("09:00") rather than `time` so the value is timezone-
// naive — it's the artisan's local clock, which is what the UI shows.
export const artisanHours = sqliteTable(
  "artisan_hours",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    artisanId: text("artisan_id")
      .references(() => artisans.id, { onDelete: "cascade" })
      .notNull(),
    dayOfWeek: integer("day_of_week").notNull(),
    opensAt: text("opens_at"),
    closesAt: text("closes_at"),
    note: text("note"),
  },
  (t) => [unique("artisan_hours_one_per_day").on(t.artisanId, t.dayOfWeek)],
);

export type ArtisanHours = typeof artisanHours.$inferSelect;
export type NewArtisanHours = typeof artisanHours.$inferInsert;
