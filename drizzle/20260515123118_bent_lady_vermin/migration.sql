ALTER TABLE "media_assets" ADD COLUMN "variants" jsonb DEFAULT '[]' NOT NULL;--> statement-breakpoint
ALTER TABLE "media_assets" ADD COLUMN "blur_data_uri" text;