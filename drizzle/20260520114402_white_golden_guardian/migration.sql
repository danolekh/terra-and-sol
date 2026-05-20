CREATE TABLE "attribute_values" (
	"id" serial PRIMARY KEY,
	"attribute_name" varchar(100) NOT NULL,
	"value_text" text NOT NULL,
	"parent_id" integer,
	"display_label" varchar(100) NOT NULL,
	"swatch_hex" varchar(7),
	"display_order" integer DEFAULT 0,
	CONSTRAINT "attribute_values_attribute_name_value_text_unique" UNIQUE("attribute_name","value_text")
);
--> statement-breakpoint
CREATE INDEX "attribute_values_parent_id_index" ON "attribute_values" ("parent_id");--> statement-breakpoint
ALTER TABLE "attribute_values" ADD CONSTRAINT "attribute_values_parent_id_attribute_values_id_fkey" FOREIGN KEY ("parent_id") REFERENCES "attribute_values"("id") ON DELETE SET NULL;