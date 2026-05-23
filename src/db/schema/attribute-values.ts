import {
  sqliteTable,
  text,
  integer,
  unique,
  index,
  type AnySQLiteColumn,
} from "drizzle-orm/sqlite-core";

// Vocabulary table for attribute values, with optional generalization via a
// self-FK adjacency list. A "specific" value (attributeName="color",
// valueText="Indigo Bloom") points to its generalized parent
// (attributeName="colorFamily", valueText="blue"). Top-level family rows have
// parentId=null. Same hierarchy shape as categories.parentId.
//
// Joined to productAttributes / variantAttributes by (attributeName,
// valueText) at query time — no FK from the EAV tables, so existing
// free-text values keep working unchanged.
export const attributeValues = sqliteTable(
  "attribute_values",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    attributeName: text("attribute_name").notNull(),
    valueText: text("value_text").notNull(),
    parentId: integer("parent_id").references(
      (): AnySQLiteColumn => attributeValues.id,
      { onDelete: "set null" },
    ),
    displayLabel: text("display_label").notNull(),
    // Optional visual metadata. Used by the sidebar swatch picker; null for
    // non-visual axes. Family rows usually set it; specific leaves can override.
    swatchHex: text("swatch_hex"),
    displayOrder: integer("display_order").default(0),
  },
  (t) => [
    unique("attribute_values_name_text_unique").on(t.attributeName, t.valueText),
    index("attribute_values_parent_idx").on(t.parentId),
  ],
);

export type AttributeValue = typeof attributeValues.$inferSelect;
export type NewAttributeValue = typeof attributeValues.$inferInsert;
