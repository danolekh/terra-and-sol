import { sql } from "drizzle-orm";
import {
  sqliteTable,
  text,
  integer,
  unique,
  check,
  index,
} from "drizzle-orm/sqlite-core";
import { carts } from "./carts";
import { variants } from "./variants";

// One row per (cart, variant). Adding the same variant twice updates
// quantity via the (cartId, variantId) unique constraint rather than
// inserting a duplicate row.
export const cartItems = sqliteTable(
  "cart_items",
  {
    id: text("id").primaryKey(),
    cartId: text("cart_id")
      .references(() => carts.id, { onDelete: "cascade" })
      .notNull(),
    variantId: text("variant_id")
      .references(() => variants.id, { onDelete: "cascade" })
      .notNull(),
    quantity: integer("quantity").notNull(),
    createdAt: integer("created_at", { mode: "timestamp" })
      .default(sql`(unixepoch())`)
      .notNull(),
    updatedAt: integer("updated_at", { mode: "timestamp" })
      .default(sql`(unixepoch())`)
      .notNull(),
  },
  (table) => [
    unique("cart_items_cart_variant_unique").on(table.cartId, table.variantId),
    check("cart_items_quantity_positive", sql`${table.quantity} > 0`),
    index("cart_items_cart_idx").on(table.cartId),
  ],
);

export type CartItem = typeof cartItems.$inferSelect;
export type NewCartItem = typeof cartItems.$inferInsert;
