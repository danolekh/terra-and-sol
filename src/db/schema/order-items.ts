import { sql } from "drizzle-orm";
import {
  sqliteTable,
  text,
  integer,
  numeric,
  index,
} from "drizzle-orm/sqlite-core";
import { orders } from "./orders";
import { variants } from "./variants";

// One row per line in an order. Snapshots product name / slug / variant
// labels so historical orders stay intact even after the underlying
// product or variant is renamed or deleted.
export const orderItems = sqliteTable(
  "order_items",
  {
    id: text("id").primaryKey(),
    orderId: text("order_id")
      .references(() => orders.id, { onDelete: "cascade" })
      .notNull(),
    // Best-effort pointer back to the live variant. Nulled if the variant
    // is later deleted; the row's own snapshot is authoritative.
    variantId: text("variant_id").references(() => variants.id, {
      onDelete: "set null",
    }),
    productSlug: text("product_slug").notNull(),
    productName: text("product_name").notNull(),
    variantLabels: text("variant_labels", { mode: "json" }).$type<
      Record<string, string>
    >(),
    unitPrice: numeric("unit_price").notNull(),
    quantity: integer("quantity").notNull(),
    lineTotal: numeric("line_total").notNull(),
    createdAt: integer("created_at", { mode: "timestamp" })
      .default(sql`(unixepoch())`)
      .notNull(),
  },
  (t) => [index("order_items_order_idx").on(t.orderId)],
);

export type OrderItem = typeof orderItems.$inferSelect;
export type NewOrderItem = typeof orderItems.$inferInsert;
