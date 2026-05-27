import { sql } from "drizzle-orm";
import {
  sqliteTable,
  text,
  integer,
  index,
  unique,
} from "drizzle-orm/sqlite-core";
import { categories } from "./categories";
import { mediaAssets, imageRoles } from "./product-images";

// Mirror of `artisan_images`, but keyed to a category: attaches a media_asset
// to a category with a role (default "hero") for the collection-page hero
// banner. One image per (category, role) — re-ingest replaces rather than
// duplicates. media_assets is reused as-is (alt-text + blurhash carry through).
export const categoryImages = sqliteTable(
  "category_images",
  {
    id: text("id").primaryKey(),
    categoryId: text("category_id")
      .references(() => categories.id, { onDelete: "cascade" })
      .notNull(),
    mediaAssetId: text("media_asset_id")
      .references(() => mediaAssets.id, { onDelete: "restrict" })
      .notNull(),
    role: text("role", { enum: imageRoles }).notNull().default("hero"),
    position: integer("position").notNull().default(0),
    createdAt: integer("created_at", { mode: "timestamp" })
      .default(sql`(unixepoch())`)
      .notNull(),
  },
  (t) => [
    index("category_images_category_role_idx").on(t.categoryId, t.role),
    unique("category_images_category_role_unique").on(t.categoryId, t.role),
  ],
);

export type CategoryImage = typeof categoryImages.$inferSelect;
export type NewCategoryImage = typeof categoryImages.$inferInsert;
