CREATE TABLE "category_facet_indexes" (
	"category_id" uuid PRIMARY KEY,
	"payload" jsonb NOT NULL,
	"product_count" integer DEFAULT 0 NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "category_facet_indexes" ADD CONSTRAINT "category_facet_indexes_category_id_categories_id_fkey" FOREIGN KEY ("category_id") REFERENCES "categories"("id") ON DELETE CASCADE;