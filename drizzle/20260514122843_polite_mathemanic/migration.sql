CREATE TYPE "image_role" AS ENUM('hero', 'gallery', 'lifestyle', 'detail', 'scale', 'swatch');--> statement-breakpoint
CREATE TABLE "media_assets" (
	"id" uuid PRIMARY KEY,
	"storage_key" text NOT NULL UNIQUE,
	"mime_type" varchar(64) NOT NULL,
	"width" integer NOT NULL,
	"height" integer NOT NULL,
	"bytes" integer NOT NULL,
	"blurhash" text,
	"dominant_color_hex" varchar(7),
	"alt_text" text NOT NULL,
	"caption" text,
	"ai_generated" boolean DEFAULT false NOT NULL,
	"ai_prompt" text,
	"ai_model" varchar(64),
	"ai_seed" text,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "product_image_filters" (
	"id" uuid PRIMARY KEY,
	"product_image_id" uuid NOT NULL,
	"attribute_name" varchar(100) NOT NULL,
	"value_text" text,
	"value_numeric" text,
	"value_boolean" boolean,
	CONSTRAINT "product_image_filters_unique_axis" UNIQUE("product_image_id","attribute_name")
);
--> statement-breakpoint
CREATE TABLE "product_images" (
	"id" uuid PRIMARY KEY,
	"product_id" uuid NOT NULL,
	"media_asset_id" uuid NOT NULL,
	"role" "image_role" DEFAULT 'gallery'::"image_role" NOT NULL,
	"position" integer DEFAULT 0 NOT NULL,
	"is_primary" boolean DEFAULT false NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "product_images_product_asset_unique" UNIQUE("product_id","media_asset_id")
);
--> statement-breakpoint
CREATE INDEX "variants_product_price_idx" ON "variants" ("product_id","price");--> statement-breakpoint
CREATE INDEX "media_assets_storage_key_idx" ON "media_assets" ("storage_key");--> statement-breakpoint
CREATE INDEX "product_image_filters_text_idx" ON "product_image_filters" ("attribute_name","value_text");--> statement-breakpoint
CREATE INDEX "product_image_filters_numeric_idx" ON "product_image_filters" ("attribute_name","value_numeric");--> statement-breakpoint
CREATE INDEX "product_image_filters_image_idx" ON "product_image_filters" ("product_image_id");--> statement-breakpoint
CREATE INDEX "product_images_product_position_idx" ON "product_images" ("product_id","position");--> statement-breakpoint
CREATE INDEX "product_images_product_role_idx" ON "product_images" ("product_id","role");--> statement-breakpoint
ALTER TABLE "product_image_filters" ADD CONSTRAINT "product_image_filters_product_image_id_product_images_id_fkey" FOREIGN KEY ("product_image_id") REFERENCES "product_images"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "product_images" ADD CONSTRAINT "product_images_product_id_products_id_fkey" FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "product_images" ADD CONSTRAINT "product_images_media_asset_id_media_assets_id_fkey" FOREIGN KEY ("media_asset_id") REFERENCES "media_assets"("id") ON DELETE RESTRICT;