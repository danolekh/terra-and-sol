import { pgTable, varchar, text, uuid, type AnyPgColumn } from "drizzle-orm/pg-core";

export const categories = pgTable("categories", {
  id: uuid("id").primaryKey(),
  name: varchar("name", { length: 255 }).notNull(),
  slug: text("slug").unique().notNull(),
  // Short editorial blurb shown in the header mega-nav and category landing
  // cards. Nullable so the column can ship before every seeder is updated.
  description: text("description"),
  parentId: uuid("parent_id").references((): AnyPgColumn => categories.id, {
    onDelete: "set null",
  }),
});

export type Category = typeof categories.$inferSelect;
export type NewCategory = typeof categories.$inferInsert;
