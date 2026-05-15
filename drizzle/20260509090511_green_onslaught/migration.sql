CREATE TABLE "category_attributes" (
	"id" serial PRIMARY KEY NOT NULL,
	"category_id" uuid NOT NULL,
	"attribute_name" varchar(100) NOT NULL,
	"display_label" varchar(100) NOT NULL,
	"data_type" varchar(20) NOT NULL,
	"unit" varchar(20),
	"is_filterable" boolean DEFAULT true,
	"display_order" integer DEFAULT 0,
	"scope" varchar(10) DEFAULT 'product' NOT NULL,
	CONSTRAINT "category_attributes_category_id_attribute_name_unique" UNIQUE("category_id","attribute_name")
);
--> statement-breakpoint
CREATE TABLE "product_attributes" (
	"id" serial PRIMARY KEY NOT NULL,
	"product_id" uuid NOT NULL,
	"attribute_name" varchar(100) NOT NULL,
	"value_text" text,
	"value_numeric" numeric(10, 2),
	"value_boolean" boolean,
	CONSTRAINT "product_attributes_product_id_attribute_name_unique" UNIQUE("product_id","attribute_name")
);
--> statement-breakpoint
CREATE TABLE "variant_attributes" (
	"id" serial PRIMARY KEY NOT NULL,
	"variant_id" uuid NOT NULL,
	"attribute_name" varchar(100) NOT NULL,
	"value_text" text,
	"value_numeric" numeric(10, 2),
	"value_boolean" boolean,
	CONSTRAINT "variant_attributes_variant_id_attribute_name_unique" UNIQUE("variant_id","attribute_name")
);
--> statement-breakpoint
CREATE TABLE "products" (
	"id" uuid PRIMARY KEY NOT NULL,
	"name" varchar(255),
	"slug" text,
	"category_id" uuid NOT NULL,
	CONSTRAINT "products_slug_unique" UNIQUE("slug")
);
--> statement-breakpoint
CREATE TABLE "categories" (
	"id" uuid PRIMARY KEY NOT NULL,
	"name" varchar(255),
	"slug" text,
	"parent_id" uuid,
	CONSTRAINT "categories_slug_unique" UNIQUE("slug")
);
--> statement-breakpoint
CREATE TABLE "variants" (
	"id" uuid PRIMARY KEY NOT NULL,
	"sku" text,
	"product_id" uuid NOT NULL,
	"price" numeric(8, 2) NOT NULL,
	CONSTRAINT "variants_sku_unique" UNIQUE("sku")
);
--> statement-breakpoint
ALTER TABLE "category_attributes" ADD CONSTRAINT "category_attributes_category_id_categories_id_fk" FOREIGN KEY ("category_id") REFERENCES "public"."categories"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "product_attributes" ADD CONSTRAINT "product_attributes_product_id_products_id_fk" FOREIGN KEY ("product_id") REFERENCES "public"."products"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "variant_attributes" ADD CONSTRAINT "variant_attributes_variant_id_variants_id_fk" FOREIGN KEY ("variant_id") REFERENCES "public"."variants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "products" ADD CONSTRAINT "products_category_id_categories_id_fk" FOREIGN KEY ("category_id") REFERENCES "public"."categories"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "categories" ADD CONSTRAINT "categories_parent_id_categories_id_fk" FOREIGN KEY ("parent_id") REFERENCES "public"."categories"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "variants" ADD CONSTRAINT "variants_product_id_products_id_fk" FOREIGN KEY ("product_id") REFERENCES "public"."products"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "product_attributes_attribute_name_value_numeric_index" ON "product_attributes" USING btree ("attribute_name","value_numeric");--> statement-breakpoint
CREATE INDEX "product_attributes_attribute_name_value_text_index" ON "product_attributes" USING btree ("attribute_name","value_text");--> statement-breakpoint
CREATE INDEX "variant_attributes_attribute_name_value_numeric_index" ON "variant_attributes" USING btree ("attribute_name","value_numeric");--> statement-breakpoint
CREATE INDEX "variant_attributes_attribute_name_value_text_index" ON "variant_attributes" USING btree ("attribute_name","value_text");