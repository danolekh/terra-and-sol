import { sql } from "drizzle-orm";
import { sqliteTable, text, integer } from "drizzle-orm/sqlite-core";

// Anonymous shopping cart. One row per cookie-tracked session; the row id
// is what we store in the `cart_id` cookie. Cart lines live in
// `cart_items` and reference variants directly — prices are read live
// from `variants.price` rather than snapshotted here.
export const carts = sqliteTable("carts", {
  id: text("id").primaryKey(),
  createdAt: integer("created_at", { mode: "timestamp" })
    .default(sql`(unixepoch())`)
    .notNull(),
  updatedAt: integer("updated_at", { mode: "timestamp" })
    .default(sql`(unixepoch())`)
    .notNull(),
  // Rolled forward on every successful write. Reserved for a future
  // cleanup job — nothing in the app reads it yet.
  expiresAt: integer("expires_at", { mode: "timestamp" }).notNull(),
});

export type Cart = typeof carts.$inferSelect;
export type NewCart = typeof carts.$inferInsert;
