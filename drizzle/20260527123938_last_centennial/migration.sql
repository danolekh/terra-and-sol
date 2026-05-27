CREATE TABLE `category_images` (
	`id` text PRIMARY KEY,
	`category_id` text NOT NULL,
	`media_asset_id` text NOT NULL,
	`role` text DEFAULT 'hero' NOT NULL,
	`position` integer DEFAULT 0 NOT NULL,
	`created_at` integer DEFAULT (unixepoch()) NOT NULL,
	CONSTRAINT `fk_category_images_category_id_categories_id_fk` FOREIGN KEY (`category_id`) REFERENCES `categories`(`id`) ON DELETE CASCADE,
	CONSTRAINT `fk_category_images_media_asset_id_media_assets_id_fk` FOREIGN KEY (`media_asset_id`) REFERENCES `media_assets`(`id`) ON DELETE RESTRICT,
	CONSTRAINT `category_images_category_role_unique` UNIQUE(`category_id`,`role`)
);
--> statement-breakpoint
CREATE INDEX `category_images_category_role_idx` ON `category_images` (`category_id`,`role`);