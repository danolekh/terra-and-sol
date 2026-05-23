CREATE VIRTUAL TABLE `products_fts` USING fts5(
	product_id UNINDEXED,
	name,
	tokenize = 'unicode61 remove_diacritics 2'
);
--> statement-breakpoint
CREATE TRIGGER `products_ai_fts` AFTER INSERT ON `products` BEGIN
	INSERT INTO `products_fts`(product_id, name) VALUES (new.id, new.name);
END;
--> statement-breakpoint
CREATE TRIGGER `products_ad_fts` AFTER DELETE ON `products` BEGIN
	DELETE FROM `products_fts` WHERE product_id = old.id;
END;
--> statement-breakpoint
CREATE TRIGGER `products_au_fts` AFTER UPDATE OF name ON `products` BEGIN
	DELETE FROM `products_fts` WHERE product_id = old.id;
	INSERT INTO `products_fts`(product_id, name) VALUES (new.id, new.name);
END;
--> statement-breakpoint
INSERT INTO `products_fts`(product_id, name) SELECT id, name FROM `products`;
