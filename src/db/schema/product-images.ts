import { sql } from "drizzle-orm";
import {
  sqliteTable,
  text,
  integer,
  index,
  unique,
} from "drizzle-orm/sqlite-core";
import { products } from "./products";

/**
 * A pre-generated, smaller copy of a media asset. One entry per (width, format)
 * tuple. Stored as a JSON array on media_assets — see `variants` below.
 *
 * `width` is the actual pixel width of the variant after capping; we never
 * upscale, so a 600 px original gets [240, 480, 600] not the full ladder.
 */
export type AssetVariant = {
  width: number;
  format: "webp";
  key: string;
  bytes: number;
};

// ---------------------------------------------------------------------------
// Enums
// ---------------------------------------------------------------------------

/**
 * Role of an image in the PDP or artisan page. Lets the UI fetch "the hero"
 * or "the lifestyle shots" semantically rather than relying on position alone.
 *
 *   hero      — product main slot, first thing you see
 *   gallery   — thumbnail strip / artisan-page grid of additional photos
 *   lifestyle — product in-context shots (on a table, in a hand, etc.)
 *   detail    — product close-up of pattern, edge, glaze texture
 *   scale     — product held next to something, or with a ruler implied
 *   swatch    — the small color/pattern chip for the option selector
 *   portrait  — artisan portrait (face). Drives the artisan page hero + maker badge.
 *   studio    — artisan studio / workplace wide shot
 *   process   — artisan hands at work / a single craft step
 *
 * SQLite has no native enum type; we constrain at the column with
 * `text(..., { enum: imageRoles })` and the values live as plain strings.
 */
export const imageRoles = [
  "hero",
  "gallery",
  "lifestyle",
  "detail",
  "scale",
  "swatch",
  "portrait",
  "studio",
  "process",
] as const;

export type ImageRole = (typeof imageRoles)[number];

// ---------------------------------------------------------------------------
// media_assets — one canonical record per file, regardless of where it's used.
// ---------------------------------------------------------------------------
//
// Alt text and dominant color live HERE, not on product_images, so that reusing
// the same asset (e.g. an artisan portrait shown on the artisan page AND in a
// product story block) carries the same accessibility metadata everywhere.
//
export const mediaAssets = sqliteTable(
  "media_assets",
  {
    id: text("id").primaryKey(),

    // Where the bytes live. A path/key into S3/R2/Cloudflare Images/etc.
    // We don't store a full URL — the CDN base is environment-dependent.
    storageKey: text("storage_key").notNull().unique(),

    mimeType: text("mime_type").notNull(), // "image/webp", "image/jpeg"
    width: integer("width").notNull(),
    height: integer("height").notNull(),
    bytes: integer("bytes").notNull(),

    // Pre-generated resized copies (240/480/720/...). Empty array = no
    // variants yet (legacy uploads / partial failure) — the storefront falls
    // back to the original. Populated at upload time and by the backfill
    // script when the size ladder grows.
    variants: text("variants", { mode: "json" })
      .$type<AssetVariant[]>()
      .notNull()
      .default([]),

    // For the LQIP/skeleton. Either a blurhash string or a single dominant
    // hex color. Cheap to compute on upload, makes ISR pages feel instant.
    blurhash: text("blurhash"),
    dominantColorHex: text("dominant_color_hex"), // "#2C3E7B"

    // A tiny `data:image/png;base64,...` decoded from the blurhash at upload
    // time. Used as the `<img>` background while bytes load — much nicer than
    // a flat hex. Nullable for legacy rows.
    blurDataUri: text("blur_data_uri"),

    altText: text("alt_text").notNull(),
    caption: text("caption"),

    // AI provenance. Capturing the prompt is what lets you regenerate a
    // consistent set later (e.g. when you swap image models or add a new
    // color variant in the same visual style).
    aiGenerated: integer("ai_generated", { mode: "boolean" })
      .default(false)
      .notNull(),
    aiPrompt: text("ai_prompt"),
    aiModel: text("ai_model"), // "imagen-4", "dall-e-3", etc.
    aiSeed: text("ai_seed"), // string because seeds vary by provider

    createdAt: integer("created_at", { mode: "timestamp" })
      .default(sql`(unixepoch())`)
      .notNull(),
  },
  (t) => [
    // Look up by storage key when reconciling against the bucket.
    index("media_assets_storage_key_idx").on(t.storageKey),
  ],
);

export type MediaAsset = typeof mediaAssets.$inferSelect;
export type NewMediaAsset = typeof mediaAssets.$inferInsert;

// ---------------------------------------------------------------------------
// product_images — attaches a media_asset to a product with PDP semantics.
// ---------------------------------------------------------------------------
//
// Note: no variantId column. Variant-specificity is expressed via
// product_image_filters below. This is deliberate (see prior discussion):
// it lets one image apply to "all Indigo variants" without duplicating rows.
//
export const productImages = sqliteTable(
  "product_images",
  {
    id: text("id").primaryKey(),

    productId: text("product_id")
      .references(() => products.id, { onDelete: "cascade" })
      .notNull(),

    mediaAssetId: text("media_asset_id")
      .references(() => mediaAssets.id, { onDelete: "restrict" })
      .notNull(),

    role: text("role", { enum: imageRoles }).notNull().default("gallery"),

    // Within (product, role), what order. Lower = earlier.
    position: integer("position").notNull().default(0),

    // Convenience flag — exactly one hero per product would be enforced by a
    // partial unique index (SQLite supports `CREATE UNIQUE INDEX ... WHERE`)
    // if we ever add it. Today the seed pass enforces it in app code.
    isPrimary: integer("is_primary", { mode: "boolean" })
      .notNull()
      .default(false),

    createdAt: integer("created_at", { mode: "timestamp" })
      .default(sql`(unixepoch())`)
      .notNull(),
  },
  (t) => [
    // PDP queries: "all images for product X, ordered". This is THE hot path.
    index("product_images_product_position_idx").on(t.productId, t.position),

    // "Give me only the lifestyle shots for product X."
    index("product_images_product_role_idx").on(t.productId, t.role),

    // Same asset shouldn't be attached twice to the same product. If you want
    // an image to appear in two roles, that's still one row — duplicate
    // attachment is almost always a bug.
    unique("product_images_product_asset_unique").on(
      t.productId,
      t.mediaAssetId,
    ),
  ],
);

// ---------------------------------------------------------------------------
// product_image_filters — narrows an image to certain variant attribute values.
// ---------------------------------------------------------------------------
//
// Semantics:
//   - 0 rows for an image → applies to every variant of the product
//   - N rows for an image → applies only to variants whose variant_attributes
//     match ALL of these (attributeName, value) pairs
//
// Example:
//   image A has filter rows [(color, "Indigo Bloom")]
//     → shown for all variants where color = "Indigo Bloom",
//       regardless of size or other axes
//
//   image B has filter rows [(color, "Indigo Bloom"), (size, "Large")]
//     → shown only for the Indigo Bloom + Large variant
//
// We mirror the three-column value pattern from variantAttributes so types
// stay consistent. In practice, image filters will almost always be text
// (color, glaze, material) — but if you ever filter by a numeric axis
// (e.g. diameter_cm = 32 for the "size" photo), the column is here.
//
export const productImageFilters = sqliteTable(
  "product_image_filters",
  {
    id: text("id").primaryKey(),

    productImageId: text("product_image_id")
      .references(() => productImages.id, { onDelete: "cascade" })
      .notNull(),

    attributeName: text("attribute_name").notNull(),

    // Same three-of-which-one-is-set pattern as variantAttributes. Keeps
    // the join clean: filter row matches a variantAttributes row by
    // (attributeName, valueText) or (attributeName, valueNumeric), etc.
    valueText: text("value_text"),
    valueNumeric: text("value_numeric"), // store as text to match decimal serialization
    valueBoolean: integer("value_boolean", { mode: "boolean" }),
  },
  (t) => [
    // An image can't filter on the same attribute twice (e.g. two color rows
    // would be contradictory — would match nothing).
    unique("product_image_filters_unique_axis").on(
      t.productImageId,
      t.attributeName,
    ),

    // Hot path: given a variant's attributes, find images whose filter rows
    // all match. The query joins from variantAttributes ON
    // (attributeName, valueText/Numeric/Boolean) — so we want indexes that
    // mirror variantAttributes' filter indexes.
    index("product_image_filters_text_idx").on(
      t.attributeName,
      t.valueText,
    ),
    index("product_image_filters_numeric_idx").on(
      t.attributeName,
      t.valueNumeric,
    ),

    // Lookup all filters for a given image (used when rendering the admin
    // UI's "this image applies to..." chip).
    index("product_image_filters_image_idx").on(t.productImageId),
  ],
);
