import { sqliteTable, text, type AnySQLiteColumn } from "drizzle-orm/sqlite-core";

export const categories = sqliteTable("categories", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  slug: text("slug").unique().notNull(),
  // Short editorial blurb shown in the header mega-nav and category landing
  // cards. Nullable so the column can ship before every seeder is updated.
  description: text("description"),
  parentId: text("parent_id").references((): AnySQLiteColumn => categories.id, {
    onDelete: "set null",
  }),
});

export type Category = typeof categories.$inferSelect;
export type NewCategory = typeof categories.$inferInsert;
