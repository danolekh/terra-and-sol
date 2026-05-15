import { pgTable, varchar, text, uuid } from "drizzle-orm/pg-core";
import { categories } from "./categories";

export const products = pgTable("products", {
  id: uuid("id").primaryKey(),
  name: varchar("name", { length: 255 }).notNull(),
  slug: text("slug").unique().notNull(),
  categoryId: uuid("category_id")
    .references(() => categories.id, {
      onDelete: "cascade",
    })
    .notNull(),
});

export type Product = typeof products.$inferSelect;
export type NewProduct = typeof products.$inferInsert;