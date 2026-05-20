import {
  pgTable,
  varchar,
  text,
  uuid,
  decimal,
  boolean,
  unique,
  serial,
  index,
  integer,
} from "drizzle-orm/pg-core";
import { categories } from "./categories";
import { variants } from "./variants";
import { products } from "./products";

export const productAttributes = pgTable(
  "product_attributes",
  {
    id: serial("id").primaryKey(),
    productId: uuid("product_id")
      .references(() => products.id, { onDelete: "cascade" })
      .notNull(),
    attributeName: varchar("attribute_name", { length: 100 }).notNull(),

    // only one of these will be non-null per row
    valueText: text("value_text"),
    valueNumeric: decimal("value_numeric", { precision: 10, scale: 2 }),
    valueBoolean: boolean("value_boolean"),
  },
  (table) => [
    unique().on(table.productId, table.attributeName),
    // index for range filters
    index().on(table.attributeName, table.valueNumeric),
    // index for exact matches
    index().on(table.attributeName, table.valueText),
  ],
);

export const variantAttributes = pgTable(
  "variant_attributes",
  {
    id: serial("id").primaryKey(),
    variantId: uuid("variant_id")
      .references(() => variants.id, { onDelete: "cascade" })
      .notNull(),
    attributeName: varchar("attribute_name", { length: 100 }).notNull(),

    // only one of these will be non-null per row
    valueText: text("value_text"),
    valueNumeric: decimal("value_numeric", { precision: 10, scale: 2 }),
    valueBoolean: boolean("value_boolean"),
  },
  (table) => [
    unique().on(table.variantId, table.attributeName),
    // index for range filters
    index().on(table.attributeName, table.valueNumeric),
    // index for exact matches
    index().on(table.attributeName, table.valueText),
  ],
);

export type VariantAttribute = typeof variantAttributes.$inferInsert;
export type NewVariantAttribute = typeof productAttributes.$inferSelect;

export const categoryAttributes = pgTable(
  "category_attributes",
  {
    id: serial("id").primaryKey(),
    categoryId: uuid("category_id")
      .references(() => categories.id, { onDelete: "cascade" })
      .notNull(),
    attributeName: varchar("attribute_name", { length: 100 }).notNull(),
    displayLabel: varchar("display_label", { length: 100 }).notNull(), // "Seat height"
    dataType: varchar("data_type", { length: 20 }).notNull(), // "numeric" | "text" | "boolean"
    unit: varchar("unit", { length: 20 }), // "cm", "kg", null for booleans
    isFilterable: boolean("is_filterable").default(true),
    displayOrder: integer("display_order").default(0),
    // product | variant
    scope: varchar("scope", { length: 10 }).notNull().default("product"),
    // Which client-side picker component renders this attribute on the PDP.
    // Keys map to entries in src/components/pdp/pickers/registry.ts.
    // Pill is the safe text-button fallback; new keys (e.g. "tile") can be
    // added without a migration — only the renderer registry needs an entry.
    rendererKey: varchar("renderer_key", { length: 50 })
      .notNull()
      .default("pill"),
    // Optional grouping key for the sidebar. Booleans use "care" or
    // "features" to collapse from N accordions into themed groups; null
    // (the default) means each def renders its own accordion section.
    groupKey: varchar("group_key", { length: 40 }),
  },
  (table) => [unique().on(table.categoryId, table.attributeName)],
);
