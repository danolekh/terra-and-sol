import {
  pgTable,
  text,
  uuid,
  decimal,
  index,
} from "drizzle-orm/pg-core";
import { products } from "./products";

export const variants = pgTable(
  "variants",
  {
    id: uuid("id").primaryKey(),
    sku: text("sku").unique().notNull(),
    productId: uuid("product_id")
      .references(() => products.id, {
        onDelete: "cascade",
      })
      .notNull(),
    price: decimal("price", {
      precision: 8,
      scale: 2,
    }).notNull(),
  },
  (table) => [
    index("variants_product_price_idx").on(table.productId, table.price),
  ],
);

export type Variant = typeof variants.$inferSelect;
export type NewVariant = typeof variants.$inferInsert;