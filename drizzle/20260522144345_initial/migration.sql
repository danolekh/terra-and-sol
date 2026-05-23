CREATE TABLE `category_attributes` (
	`id` integer PRIMARY KEY AUTOINCREMENT,
	`category_id` text NOT NULL,
	`attribute_name` text NOT NULL,
	`display_label` text NOT NULL,
	`data_type` text NOT NULL,
	`unit` text,
	`is_filterable` integer DEFAULT true,
	`display_order` integer DEFAULT 0,
	`scope` text DEFAULT 'product' NOT NULL,
	`renderer_key` text DEFAULT 'pill' NOT NULL,
	`group_key` text,
	CONSTRAINT `fk_category_attributes_category_id_categories_id_fk` FOREIGN KEY (`category_id`) REFERENCES `categories`(`id`) ON DELETE CASCADE,
	CONSTRAINT `category_attributes_category_name_unique` UNIQUE(`category_id`,`attribute_name`)
);
--> statement-breakpoint
CREATE TABLE `product_attributes` (
	`id` integer PRIMARY KEY AUTOINCREMENT,
	`product_id` text NOT NULL,
	`attribute_name` text NOT NULL,
	`value_text` text,
	`value_numeric` numeric,
	`value_boolean` integer,
	CONSTRAINT `fk_product_attributes_product_id_products_id_fk` FOREIGN KEY (`product_id`) REFERENCES `products`(`id`) ON DELETE CASCADE,
	CONSTRAINT `product_attributes_product_name_unique` UNIQUE(`product_id`,`attribute_name`)
);
--> statement-breakpoint
CREATE TABLE `variant_attributes` (
	`id` integer PRIMARY KEY AUTOINCREMENT,
	`variant_id` text NOT NULL,
	`attribute_name` text NOT NULL,
	`value_text` text,
	`value_numeric` numeric,
	`value_boolean` integer,
	CONSTRAINT `fk_variant_attributes_variant_id_variants_id_fk` FOREIGN KEY (`variant_id`) REFERENCES `variants`(`id`) ON DELETE CASCADE,
	CONSTRAINT `variant_attributes_variant_name_unique` UNIQUE(`variant_id`,`attribute_name`)
);
--> statement-breakpoint
CREATE TABLE `attribute_values` (
	`id` integer PRIMARY KEY AUTOINCREMENT,
	`attribute_name` text NOT NULL,
	`value_text` text NOT NULL,
	`parent_id` integer,
	`display_label` text NOT NULL,
	`swatch_hex` text,
	`display_order` integer DEFAULT 0,
	CONSTRAINT `fk_attribute_values_parent_id_attribute_values_id_fk` FOREIGN KEY (`parent_id`) REFERENCES `attribute_values`(`id`) ON DELETE SET NULL,
	CONSTRAINT `attribute_values_name_text_unique` UNIQUE(`attribute_name`,`value_text`)
);
--> statement-breakpoint
CREATE TABLE `products` (
	`id` text PRIMARY KEY,
	`name` text NOT NULL,
	`slug` text NOT NULL UNIQUE,
	`category_id` text NOT NULL,
	`artisan_id` text,
	CONSTRAINT `fk_products_category_id_categories_id_fk` FOREIGN KEY (`category_id`) REFERENCES `categories`(`id`) ON DELETE CASCADE,
	CONSTRAINT `fk_products_artisan_id_artisans_id_fk` FOREIGN KEY (`artisan_id`) REFERENCES `artisans`(`id`) ON DELETE SET NULL
);
--> statement-breakpoint
CREATE TABLE `categories` (
	`id` text PRIMARY KEY,
	`name` text NOT NULL,
	`slug` text NOT NULL UNIQUE,
	`description` text,
	`parent_id` text,
	CONSTRAINT `fk_categories_parent_id_categories_id_fk` FOREIGN KEY (`parent_id`) REFERENCES `categories`(`id`) ON DELETE SET NULL
);
--> statement-breakpoint
CREATE TABLE `variants` (
	`id` text PRIMARY KEY,
	`sku` text NOT NULL UNIQUE,
	`product_id` text NOT NULL,
	`price` numeric NOT NULL,
	CONSTRAINT `fk_variants_product_id_products_id_fk` FOREIGN KEY (`product_id`) REFERENCES `products`(`id`) ON DELETE CASCADE
);
--> statement-breakpoint
CREATE TABLE `media_assets` (
	`id` text PRIMARY KEY,
	`storage_key` text NOT NULL,
	`mime_type` text NOT NULL,
	`width` integer NOT NULL,
	`height` integer NOT NULL,
	`bytes` integer NOT NULL,
	`variants` text DEFAULT '[]' NOT NULL,
	`blurhash` text,
	`dominant_color_hex` text,
	`blur_data_uri` text,
	`alt_text` text NOT NULL,
	`caption` text,
	`ai_generated` integer DEFAULT false NOT NULL,
	`ai_prompt` text,
	`ai_model` text,
	`ai_seed` text,
	`created_at` integer DEFAULT (unixepoch()) NOT NULL
);
--> statement-breakpoint
CREATE TABLE `product_image_filters` (
	`id` text PRIMARY KEY,
	`product_image_id` text NOT NULL,
	`attribute_name` text NOT NULL,
	`value_text` text,
	`value_numeric` text,
	`value_boolean` integer,
	CONSTRAINT `fk_product_image_filters_product_image_id_product_images_id_fk` FOREIGN KEY (`product_image_id`) REFERENCES `product_images`(`id`) ON DELETE CASCADE,
	CONSTRAINT `product_image_filters_unique_axis` UNIQUE(`product_image_id`,`attribute_name`)
);
--> statement-breakpoint
CREATE TABLE `product_images` (
	`id` text PRIMARY KEY,
	`product_id` text NOT NULL,
	`media_asset_id` text NOT NULL,
	`role` text DEFAULT 'gallery' NOT NULL,
	`position` integer DEFAULT 0 NOT NULL,
	`is_primary` integer DEFAULT false NOT NULL,
	`created_at` integer DEFAULT (unixepoch()) NOT NULL,
	CONSTRAINT `fk_product_images_product_id_products_id_fk` FOREIGN KEY (`product_id`) REFERENCES `products`(`id`) ON DELETE CASCADE,
	CONSTRAINT `fk_product_images_media_asset_id_media_assets_id_fk` FOREIGN KEY (`media_asset_id`) REFERENCES `media_assets`(`id`) ON DELETE RESTRICT,
	CONSTRAINT `product_images_product_asset_unique` UNIQUE(`product_id`,`media_asset_id`)
);
--> statement-breakpoint
CREATE TABLE `artisans` (
	`id` text PRIMARY KEY,
	`slug` text NOT NULL UNIQUE,
	`name` text NOT NULL,
	`craft` text NOT NULL,
	`bio` text NOT NULL,
	`story` text,
	`country_code` text NOT NULL,
	`country_name` text NOT NULL,
	`region` text,
	`city` text,
	`studio_name` text,
	`studio_blurb` text,
	`studio_address` text,
	`studio_established_year` integer,
	`working_since_year` integer NOT NULL,
	`with_terra_sol_since` text NOT NULL,
	`created_at` integer DEFAULT (unixepoch()) NOT NULL
);
--> statement-breakpoint
CREATE TABLE `artisan_hours` (
	`id` integer PRIMARY KEY AUTOINCREMENT,
	`artisan_id` text NOT NULL,
	`day_of_week` integer NOT NULL,
	`opens_at` text,
	`closes_at` text,
	`note` text,
	CONSTRAINT `fk_artisan_hours_artisan_id_artisans_id_fk` FOREIGN KEY (`artisan_id`) REFERENCES `artisans`(`id`) ON DELETE CASCADE,
	CONSTRAINT `artisan_hours_one_per_day` UNIQUE(`artisan_id`,`day_of_week`)
);
--> statement-breakpoint
CREATE TABLE `artisan_qa` (
	`id` integer PRIMARY KEY AUTOINCREMENT,
	`artisan_id` text NOT NULL,
	`position` integer NOT NULL,
	`question` text NOT NULL,
	`answer` text NOT NULL,
	CONSTRAINT `fk_artisan_qa_artisan_id_artisans_id_fk` FOREIGN KEY (`artisan_id`) REFERENCES `artisans`(`id`) ON DELETE CASCADE,
	CONSTRAINT `artisan_qa_position` UNIQUE(`artisan_id`,`position`)
);
--> statement-breakpoint
CREATE TABLE `artisan_images` (
	`id` text PRIMARY KEY,
	`artisan_id` text NOT NULL,
	`media_asset_id` text NOT NULL,
	`role` text DEFAULT 'gallery' NOT NULL,
	`position` integer DEFAULT 0 NOT NULL,
	`created_at` integer DEFAULT (unixepoch()) NOT NULL,
	CONSTRAINT `fk_artisan_images_artisan_id_artisans_id_fk` FOREIGN KEY (`artisan_id`) REFERENCES `artisans`(`id`) ON DELETE CASCADE,
	CONSTRAINT `fk_artisan_images_media_asset_id_media_assets_id_fk` FOREIGN KEY (`media_asset_id`) REFERENCES `media_assets`(`id`) ON DELETE RESTRICT,
	CONSTRAINT `artisan_images_artisan_asset_unique` UNIQUE(`artisan_id`,`media_asset_id`)
);
--> statement-breakpoint
CREATE TABLE `category_facet_indexes` (
	`category_id` text PRIMARY KEY,
	`payload` text NOT NULL,
	`product_count` integer DEFAULT 0 NOT NULL,
	`updated_at` integer DEFAULT (unixepoch()) NOT NULL,
	CONSTRAINT `fk_category_facet_indexes_category_id_categories_id_fk` FOREIGN KEY (`category_id`) REFERENCES `categories`(`id`) ON DELETE CASCADE
);
--> statement-breakpoint
CREATE TABLE `carts` (
	`id` text PRIMARY KEY,
	`created_at` integer DEFAULT (unixepoch()) NOT NULL,
	`updated_at` integer DEFAULT (unixepoch()) NOT NULL,
	`expires_at` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `cart_items` (
	`id` text PRIMARY KEY,
	`cart_id` text NOT NULL,
	`variant_id` text NOT NULL,
	`quantity` integer NOT NULL,
	`created_at` integer DEFAULT (unixepoch()) NOT NULL,
	`updated_at` integer DEFAULT (unixepoch()) NOT NULL,
	CONSTRAINT `fk_cart_items_cart_id_carts_id_fk` FOREIGN KEY (`cart_id`) REFERENCES `carts`(`id`) ON DELETE CASCADE,
	CONSTRAINT `fk_cart_items_variant_id_variants_id_fk` FOREIGN KEY (`variant_id`) REFERENCES `variants`(`id`) ON DELETE CASCADE,
	CONSTRAINT `cart_items_cart_variant_unique` UNIQUE(`cart_id`,`variant_id`),
	CONSTRAINT "cart_items_quantity_positive" CHECK("quantity" > 0)
);
--> statement-breakpoint
CREATE TABLE `users` (
	`id` text PRIMARY KEY,
	`email` text NOT NULL UNIQUE,
	`password_hash` text NOT NULL,
	`first_name` text NOT NULL,
	`last_name` text NOT NULL,
	`phone` text,
	`created_at` integer DEFAULT (unixepoch()) NOT NULL,
	`updated_at` integer DEFAULT (unixepoch()) NOT NULL
);
--> statement-breakpoint
CREATE TABLE `sessions` (
	`id` text PRIMARY KEY,
	`user_id` text NOT NULL,
	`expires_at` integer NOT NULL,
	`created_at` integer DEFAULT (unixepoch()) NOT NULL,
	CONSTRAINT `fk_sessions_user_id_users_id_fk` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE CASCADE
);
--> statement-breakpoint
CREATE TABLE `reviews` (
	`id` text PRIMARY KEY,
	`product_id` text NOT NULL,
	`user_id` text NOT NULL,
	`rating` integer NOT NULL,
	`title` text NOT NULL,
	`body` text NOT NULL,
	`verified` integer DEFAULT false NOT NULL,
	`created_at` integer DEFAULT (unixepoch()) NOT NULL,
	`updated_at` integer DEFAULT (unixepoch()) NOT NULL,
	CONSTRAINT `fk_reviews_product_id_products_id_fk` FOREIGN KEY (`product_id`) REFERENCES `products`(`id`) ON DELETE CASCADE,
	CONSTRAINT `fk_reviews_user_id_users_id_fk` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE CASCADE,
	CONSTRAINT `reviews_product_user` UNIQUE(`product_id`,`user_id`),
	CONSTRAINT "reviews_rating_range" CHECK("rating" >= 1 AND "rating" <= 5)
);
--> statement-breakpoint
CREATE TABLE `favorites` (
	`id` text PRIMARY KEY,
	`user_id` text NOT NULL,
	`product_id` text NOT NULL,
	`created_at` integer DEFAULT (unixepoch()) NOT NULL,
	CONSTRAINT `fk_favorites_user_id_users_id_fk` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE CASCADE,
	CONSTRAINT `fk_favorites_product_id_products_id_fk` FOREIGN KEY (`product_id`) REFERENCES `products`(`id`) ON DELETE CASCADE,
	CONSTRAINT `favorites_user_product_unique` UNIQUE(`user_id`,`product_id`)
);
--> statement-breakpoint
CREATE TABLE `orders` (
	`id` text PRIMARY KEY,
	`user_id` text NOT NULL,
	`status` text DEFAULT 'pending' NOT NULL,
	`subtotal` numeric NOT NULL,
	`shipping_total` numeric DEFAULT '0' NOT NULL,
	`total` numeric NOT NULL,
	`currency` text DEFAULT 'USD' NOT NULL,
	`email` text NOT NULL,
	`shipping_first_name` text,
	`shipping_last_name` text,
	`shipping_line1` text,
	`shipping_line2` text,
	`shipping_city` text,
	`shipping_region` text,
	`shipping_postal_code` text,
	`shipping_country_code` text,
	`polar_session_id` text,
	`shipping_method` text,
	`placed_at` integer,
	`created_at` integer DEFAULT (unixepoch()) NOT NULL,
	`updated_at` integer DEFAULT (unixepoch()) NOT NULL,
	CONSTRAINT `fk_orders_user_id_users_id_fk` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE CASCADE,
	CONSTRAINT "orders_status_check" CHECK("status" IN ('pending','paid','shipped','delivered','cancelled'))
);
--> statement-breakpoint
CREATE TABLE `order_items` (
	`id` text PRIMARY KEY,
	`order_id` text NOT NULL,
	`variant_id` text,
	`product_slug` text NOT NULL,
	`product_name` text NOT NULL,
	`variant_labels` text,
	`unit_price` numeric NOT NULL,
	`quantity` integer NOT NULL,
	`line_total` numeric NOT NULL,
	`created_at` integer DEFAULT (unixepoch()) NOT NULL,
	CONSTRAINT `fk_order_items_order_id_orders_id_fk` FOREIGN KEY (`order_id`) REFERENCES `orders`(`id`) ON DELETE CASCADE,
	CONSTRAINT `fk_order_items_variant_id_variants_id_fk` FOREIGN KEY (`variant_id`) REFERENCES `variants`(`id`) ON DELETE SET NULL
);
--> statement-breakpoint
CREATE TABLE `addresses` (
	`id` text PRIMARY KEY,
	`user_id` text NOT NULL,
	`label` text NOT NULL,
	`name` text NOT NULL,
	`line1` text NOT NULL,
	`line2` text,
	`city` text NOT NULL,
	`region` text,
	`postal_code` text NOT NULL,
	`country_code` text NOT NULL,
	`phone` text,
	`is_default` integer DEFAULT false NOT NULL,
	`created_at` integer DEFAULT (unixepoch()) NOT NULL,
	`updated_at` integer DEFAULT (unixepoch()) NOT NULL,
	CONSTRAINT `fk_addresses_user_id_users_id_fk` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE CASCADE
);
--> statement-breakpoint
CREATE TABLE `email_preferences` (
	`user_id` text PRIMARY KEY,
	`new_arrivals` integer DEFAULT true NOT NULL,
	`workshop_tours` integer DEFAULT false NOT NULL,
	`sales_and_seconds` integer DEFAULT false NOT NULL,
	`updated_at` integer DEFAULT (unixepoch()) NOT NULL,
	CONSTRAINT `fk_email_preferences_user_id_users_id_fk` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE CASCADE
);
--> statement-breakpoint
CREATE INDEX `product_attributes_name_numeric_idx` ON `product_attributes` (`attribute_name`,`value_numeric`);--> statement-breakpoint
CREATE INDEX `product_attributes_name_text_idx` ON `product_attributes` (`attribute_name`,`value_text`);--> statement-breakpoint
CREATE INDEX `variant_attributes_name_numeric_idx` ON `variant_attributes` (`attribute_name`,`value_numeric`);--> statement-breakpoint
CREATE INDEX `variant_attributes_name_text_idx` ON `variant_attributes` (`attribute_name`,`value_text`);--> statement-breakpoint
CREATE INDEX `attribute_values_parent_idx` ON `attribute_values` (`parent_id`);--> statement-breakpoint
CREATE INDEX `variants_product_price_idx` ON `variants` (`product_id`,`price`);--> statement-breakpoint
CREATE INDEX `media_assets_storage_key_idx` ON `media_assets` (`storage_key`);--> statement-breakpoint
CREATE INDEX `product_image_filters_text_idx` ON `product_image_filters` (`attribute_name`,`value_text`);--> statement-breakpoint
CREATE INDEX `product_image_filters_numeric_idx` ON `product_image_filters` (`attribute_name`,`value_numeric`);--> statement-breakpoint
CREATE INDEX `product_image_filters_image_idx` ON `product_image_filters` (`product_image_id`);--> statement-breakpoint
CREATE INDEX `product_images_product_position_idx` ON `product_images` (`product_id`,`position`);--> statement-breakpoint
CREATE INDEX `product_images_product_role_idx` ON `product_images` (`product_id`,`role`);--> statement-breakpoint
CREATE INDEX `artisans_country_idx` ON `artisans` (`country_code`);--> statement-breakpoint
CREATE INDEX `artisan_qa_artisan_idx` ON `artisan_qa` (`artisan_id`);--> statement-breakpoint
CREATE INDEX `artisan_images_artisan_position_idx` ON `artisan_images` (`artisan_id`,`position`);--> statement-breakpoint
CREATE INDEX `artisan_images_artisan_role_idx` ON `artisan_images` (`artisan_id`,`role`);--> statement-breakpoint
CREATE INDEX `cart_items_cart_idx` ON `cart_items` (`cart_id`);--> statement-breakpoint
CREATE INDEX `sessions_user_idx` ON `sessions` (`user_id`);--> statement-breakpoint
CREATE INDEX `reviews_product_idx` ON `reviews` (`product_id`);--> statement-breakpoint
CREATE INDEX `reviews_product_created_idx` ON `reviews` (`product_id`,"created_at" desc);--> statement-breakpoint
CREATE INDEX `favorites_user_idx` ON `favorites` (`user_id`);--> statement-breakpoint
CREATE INDEX `orders_user_created_idx` ON `orders` (`user_id`,"created_at" desc);--> statement-breakpoint
CREATE INDEX `order_items_order_idx` ON `order_items` (`order_id`);--> statement-breakpoint
CREATE INDEX `addresses_user_idx` ON `addresses` (`user_id`);