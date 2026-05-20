import { pgTable, varchar, text, uuid } from "drizzle-orm/pg-core";
import { categories } from "./categories";
import { artisans } from "./artisans";

export const products = pgTable("products", {
  id: uuid("id").primaryKey(),
  name: varchar("name", { length: 255 }).notNull(),
  slug: text("slug").unique().notNull(),
  categoryId: uuid("category_id")
    .references(() => categories.id, {
      onDelete: "cascade",
    })
    .notNull(),
  // Nullable so existing seeded products without artisans don't break.
  // After the seed pass attaches artisans, we may flip this to NOT NULL.
  artisanId: uuid("artisan_id").references(() => artisans.id, {
    onDelete: "set null",
  }),
});

export type Product = typeof products.$inferSelect;
export type NewProduct = typeof products.$inferInsert;