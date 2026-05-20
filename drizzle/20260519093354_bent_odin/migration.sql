ALTER TYPE "image_role" ADD VALUE 'portrait';--> statement-breakpoint
ALTER TYPE "image_role" ADD VALUE 'studio';--> statement-breakpoint
ALTER TYPE "image_role" ADD VALUE 'process';--> statement-breakpoint
CREATE TABLE "artisans" (
	"id" uuid PRIMARY KEY,
	"slug" text NOT NULL UNIQUE,
	"name" varchar(120) NOT NULL,
	"craft" varchar(120) NOT NULL,
	"bio" text NOT NULL,
	"story" text,
	"country_code" varchar(2) NOT NULL,
	"country_name" varchar(80) NOT NULL,
	"region" varchar(120),
	"city" varchar(120),
	"studio_name" varchar(160),
	"studio_blurb" text,
	"studio_address" text,
	"studio_established_year" integer,
	"working_since_year" integer NOT NULL,
	"with_terra_sol_since" date NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "artisan_hours" (
	"id" serial PRIMARY KEY,
	"artisan_id" uuid NOT NULL,
	"day_of_week" integer NOT NULL,
	"opens_at" varchar(5),
	"closes_at" varchar(5),
	"note" text,
	CONSTRAINT "artisan_hours_one_per_day" UNIQUE("artisan_id","day_of_week")
);
--> statement-breakpoint
CREATE TABLE "artisan_qa" (
	"id" serial PRIMARY KEY,
	"artisan_id" uuid NOT NULL,
	"position" integer NOT NULL,
	"question" text NOT NULL,
	"answer" text NOT NULL,
	CONSTRAINT "artisan_qa_position" UNIQUE("artisan_id","position")
);
--> statement-breakpoint
CREATE TABLE "artisan_images" (
	"id" uuid PRIMARY KEY,
	"artisan_id" uuid NOT NULL,
	"media_asset_id" uuid NOT NULL,
	"role" "image_role" DEFAULT 'gallery'::"image_role" NOT NULL,
	"position" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "artisan_images_artisan_asset_unique" UNIQUE("artisan_id","media_asset_id")
);
--> statement-breakpoint
ALTER TABLE "products" ADD COLUMN "artisan_id" uuid;--> statement-breakpoint
CREATE INDEX "artisans_country_idx" ON "artisans" ("country_code");--> statement-breakpoint
CREATE INDEX "artisan_qa_artisan_idx" ON "artisan_qa" ("artisan_id");--> statement-breakpoint
CREATE INDEX "artisan_images_artisan_position_idx" ON "artisan_images" ("artisan_id","position");--> statement-breakpoint
CREATE INDEX "artisan_images_artisan_role_idx" ON "artisan_images" ("artisan_id","role");--> statement-breakpoint
ALTER TABLE "products" ADD CONSTRAINT "products_artisan_id_artisans_id_fkey" FOREIGN KEY ("artisan_id") REFERENCES "artisans"("id") ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE "artisan_hours" ADD CONSTRAINT "artisan_hours_artisan_id_artisans_id_fkey" FOREIGN KEY ("artisan_id") REFERENCES "artisans"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "artisan_qa" ADD CONSTRAINT "artisan_qa_artisan_id_artisans_id_fkey" FOREIGN KEY ("artisan_id") REFERENCES "artisans"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "artisan_images" ADD CONSTRAINT "artisan_images_artisan_id_artisans_id_fkey" FOREIGN KEY ("artisan_id") REFERENCES "artisans"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "artisan_images" ADD CONSTRAINT "artisan_images_media_asset_id_media_assets_id_fkey" FOREIGN KEY ("media_asset_id") REFERENCES "media_assets"("id") ON DELETE RESTRICT;