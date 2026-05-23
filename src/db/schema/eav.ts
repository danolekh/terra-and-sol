import {
  sqliteTable,
  text,
  integer,
  numeric,
  unique,
  index,
} from "drizzle-orm/sqlite-core";
import { categories } from "./categories";
import { variants } from "./variants";
import { products } from "./products";

export const productAttributes = sqliteTable(
  "product_attributes",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    productId: text("product_id")
      .references(() => products.id, { onDelete: "cascade" })
      .notNull(),
    attributeName: text("attribute_name").notNull(),

    // only one of these will be non-null per row
    valueText: text("value_text"),
    valueNumeric: numeric("value_numeric"),
    valueBoolean: integer("value_boolean", { mode: "boolean" }),
  },
  (table) => [
    unique("product_attributes_product_name_unique").on(
      table.productId,
      table.attributeName,
    ),
    // index for range filters
    index("product_attributes_name_numeric_idx").on(
      table.attributeName,
      table.valueNumeric,
    ),
    // index for exact matches
    index("product_attributes_name_text_idx").on(
      table.attributeName,
      table.valueText,
    ),
  ],
);

export const variantAttributes = sqliteTable(
  "variant_attributes",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    variantId: text("variant_id")
      .references(() => variants.id, { onDelete: "cascade" })
      .notNull(),
    attributeName: text("attribute_name").notNull(),

    // only one of these will be non-null per row
    valueText: text("value_text"),
    valueNumeric: numeric("value_numeric"),
    valueBoolean: integer("value_boolean", { mode: "boolean" }),
  },
  (table) => [
    unique("variant_attributes_variant_name_unique").on(
      table.variantId,
      table.attributeName,
    ),
    // index for range filters
    index("variant_attributes_name_numeric_idx").on(
      table.attributeName,
      table.valueNumeric,
    ),
    // index for exact matches
    index("variant_attributes_name_text_idx").on(
      table.attributeName,
      table.valueText,
    ),
  ],
);

export type VariantAttribute = typeof variantAttributes.$inferInsert;
export type NewVariantAttribute = typeof productAttributes.$inferSelect;

export const categoryAttributes = sqliteTable(
  "category_attributes",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    categoryId: text("category_id")
      .references(() => categories.id, { onDelete: "cascade" })
      .notNull(),
    attributeName: text("attribute_name").notNull(),
    displayLabel: text("display_label").notNull(), // "Seat height"
    dataType: text("data_type").notNull(), // "numeric" | "text" | "boolean"
    unit: text("unit"), // "cm", "kg", null for booleans
    isFilterable: integer("is_filterable", { mode: "boolean" }).default(true),
    displayOrder: integer("display_order").default(0),
    // product | variant
    scope: text("scope").notNull().default("product"),
    // Which client-side picker component renders this attribute on the PDP.
    // Keys map to entries in src/components/pdp/pickers/registry.ts.
    // Pill is the safe text-button fallback; new keys (e.g. "tile") can be
    // added without a migration — only the renderer registry needs an entry.
    rendererKey: text("renderer_key").notNull().default("pill"),
    // Optional grouping key for the sidebar. Booleans use "care" or
    // "features" to collapse from N accordions into themed groups; null
    // (the default) means each def renders its own accordion section.
    groupKey: text("group_key"),
  },
  (table) => [
    unique("category_attributes_category_name_unique").on(
      table.categoryId,
      table.attributeName,
    ),
  ],
);
