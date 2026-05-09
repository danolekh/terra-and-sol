import {
  pgTable,
  text,
  uuid,
  decimal,
  doublePrecision,
} from "drizzle-orm/pg-core";
import { products } from "./products";

export const variants = pgTable("variants", {
  id: uuid("id").primaryKey(),
  sku: text("slug").unique(),
  productId: uuid("product_id")
    .references(() => products.id, {
      onDelete: "cascade",
    })
    .notNull(),
  price: decimal("price", {
    precision: 8,
    scale: 2,
  }).notNull(),
  // weight_kg: doublePrecision("weight_kg").notNull(),
  // height_cm: doublePrecision("height_cm").notNull(),
  // width_cm: doublePrecision("width_cm").notNull(),
  // depth_cm: doublePrecision("depth_cm").notNull(),
});
