import { sql } from "drizzle-orm";
import { sqliteTable, text, integer } from "drizzle-orm/sqlite-core";
import { users } from "./users";

// One row per user (PK == userId). Created lazily on first toggle; until
// then the dashboard renders default values without a DB row.
export const emailPreferences = sqliteTable("email_preferences", {
  userId: text("user_id")
    .primaryKey()
    .references(() => users.id, { onDelete: "cascade" }),
  newArrivals: integer("new_arrivals", { mode: "boolean" })
    .default(true)
    .notNull(),
  workshopTours: integer("workshop_tours", { mode: "boolean" })
    .default(false)
    .notNull(),
  salesAndSeconds: integer("sales_and_seconds", { mode: "boolean" })
    .default(false)
    .notNull(),
  updatedAt: integer("updated_at", { mode: "timestamp" })
    .default(sql`(unixepoch())`)
    .notNull(),
});

export type EmailPreferences = typeof emailPreferences.$inferSelect;
export type NewEmailPreferences = typeof emailPreferences.$inferInsert;
