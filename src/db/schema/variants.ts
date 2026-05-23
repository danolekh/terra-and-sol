import {
  sqliteTable,
  text,
  numeric,
  index,
} from "drizzle-orm/sqlite-core";
import { products } from "./products";

export const variants = sqliteTable(
  "variants",
  {
    id: text("id").primaryKey(),
    sku: text("sku").unique().notNull(),
    productId: text("product_id")
      .references(() => products.id, {
        onDelete: "cascade",
      })
      .notNull(),
    price: numeric("price").notNull(),
  },
  (table) => [
    index("variants_product_price_idx").on(table.productId, table.price),
  ],
);

export type Variant = typeof variants.$inferSelect;
export type NewVariant = typeof variants.$inferInsert;
