-- Full wipe of every table in the remote D1, child→parent order (the reverse
-- of the load order in scripts/push-to-prod.ts) so foreign keys never block a
-- delete. Used by `push-to-prod.ts --execute` before reloading each table.
--
--   wrangler d1 execute terra-sol-db --remote --file=scripts/wipe-remote-d1.sql
--
-- Replaces the ENTIRE remote dataset with the local one. Only run when prod is
-- meant to be a pure mirror of local (no independent orders/users to keep).
DELETE FROM "order_items";
DELETE FROM "orders";
DELETE FROM "email_preferences";
DELETE FROM "addresses";
DELETE FROM "favorites";
DELETE FROM "reviews";
DELETE FROM "sessions";
DELETE FROM "cart_items";
DELETE FROM "category_facet_indexes";
DELETE FROM "artisan_qa";
DELETE FROM "artisan_hours";
DELETE FROM "artisan_images";
DELETE FROM "category_images";
DELETE FROM "product_image_filters";
DELETE FROM "product_images";
DELETE FROM "variant_attributes";
DELETE FROM "product_attributes";
DELETE FROM "category_attributes";
DELETE FROM "variants";
DELETE FROM "products";
DELETE FROM "attribute_values";
DELETE FROM "carts";
DELETE FROM "media_assets";
DELETE FROM "users";
DELETE FROM "artisans";
DELETE FROM "categories";
