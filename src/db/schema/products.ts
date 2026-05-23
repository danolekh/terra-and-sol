import { sqliteTable, text } from "drizzle-orm/sqlite-core";
import { categories } from "./categories";
import { artisans } from "./artisans";

export const products = sqliteTable("products", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  slug: text("slug").unique().notNull(),
  categoryId: text("category_id")
    .references(() => categories.id, {
      onDelete: "cascade",
    })
    .notNull(),
  // Nullable so existing seeded products without artisans don't break.
  // After the seed pass attaches artisans, we may flip this to NOT NULL.
  artisanId: text("artisan_id").references(() => artisans.id, {
    onDelete: "set null",
  }),
});

export type Product = typeof products.$inferSelect;
export type NewProduct = typeof products.$inferInsert;
