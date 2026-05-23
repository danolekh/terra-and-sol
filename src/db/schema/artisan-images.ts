import { sql } from "drizzle-orm";
import {
  sqliteTable,
  text,
  integer,
  index,
  unique,
} from "drizzle-orm/sqlite-core";
import { artisans } from "./artisans";
import { mediaAssets, imageRoles } from "./product-images";

// Mirror of `product_images`: attaches a media_asset to an artisan with a
// role (portrait/studio/process/gallery) and a position. No filters table
// is needed — artisans have no variant axes.
//
// media_assets is reused as-is (see comment in product-images.ts: assets
// can back any subject so alt-text + dominant color carry through).
export const artisanImages = sqliteTable(
  "artisan_images",
  {
    id: text("id").primaryKey(),
    artisanId: text("artisan_id")
      .references(() => artisans.id, { onDelete: "cascade" })
      .notNull(),
    mediaAssetId: text("media_asset_id")
      .references(() => mediaAssets.id, { onDelete: "restrict" })
      .notNull(),
    role: text("role", { enum: imageRoles }).notNull().default("gallery"),
    position: integer("position").notNull().default(0),
    createdAt: integer("created_at", { mode: "timestamp" })
      .default(sql`(unixepoch())`)
      .notNull(),
  },
  (t) => [
    index("artisan_images_artisan_position_idx").on(t.artisanId, t.position),
    index("artisan_images_artisan_role_idx").on(t.artisanId, t.role),
    unique("artisan_images_artisan_asset_unique").on(
      t.artisanId,
      t.mediaAssetId,
    ),
  ],
);

export type ArtisanImage = typeof artisanImages.$inferSelect;
export type NewArtisanImage = typeof artisanImages.$inferInsert;
