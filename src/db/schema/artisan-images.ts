import {
  pgTable,
  uuid,
  integer,
  timestamp,
  index,
  unique,
} from "drizzle-orm/pg-core";
import { artisans } from "./artisans";
import { mediaAssets, imageRoleEnum } from "./product-images";

// Mirror of `product_images`: attaches a media_asset to an artisan with a
// role (portrait/studio/process/gallery) and a position. No filters table
// is needed — artisans have no variant axes.
//
// media_assets is reused as-is (see comment in product-images.ts: assets
// can back any subject so alt-text + dominant color carry through).
export const artisanImages = pgTable(
  "artisan_images",
  {
    id: uuid("id").primaryKey(),
    artisanId: uuid("artisan_id")
      .references(() => artisans.id, { onDelete: "cascade" })
      .notNull(),
    mediaAssetId: uuid("media_asset_id")
      .references(() => mediaAssets.id, { onDelete: "restrict" })
      .notNull(),
    role: imageRoleEnum("role").notNull().default("gallery"),
    position: integer("position").notNull().default(0),
    createdAt: timestamp("created_at").defaultNow().notNull(),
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
