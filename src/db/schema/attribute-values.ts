import {
  pgTable,
  varchar,
  text,
  serial,
  integer,
  unique,
  index,
  type AnyPgColumn,
} from "drizzle-orm/pg-core";

// Vocabulary table for attribute values, with optional generalization via a
// self-FK adjacency list. A "specific" value (attributeName="color",
// valueText="Indigo Bloom") points to its generalized parent
// (attributeName="colorFamily", valueText="blue"). Top-level family rows have
// parentId=null. Same hierarchy shape as categories.parentId.
//
// Joined to productAttributes / variantAttributes by (attributeName,
// valueText) at query time — no FK from the EAV tables, so existing
// free-text values keep working unchanged.
export const attributeValues = pgTable(
  "attribute_values",
  {
    id: serial("id").primaryKey(),
    attributeName: varchar("attribute_name", { length: 100 }).notNull(),
    valueText: text("value_text").notNull(),
    parentId: integer("parent_id").references(
      (): AnyPgColumn => attributeValues.id,
      { onDelete: "set null" },
    ),
    displayLabel: varchar("display_label", { length: 100 }).notNull(),
    // Optional visual metadata. Used by the sidebar swatch picker; null for
    // non-visual axes. Family rows usually set it; specific leaves can override.
    swatchHex: varchar("swatch_hex", { length: 7 }),
    displayOrder: integer("display_order").default(0),
  },
  (t) => [
    unique().on(t.attributeName, t.valueText),
    index().on(t.parentId),
  ],
);

export type AttributeValue = typeof attributeValues.$inferSelect;
export type NewAttributeValue = typeof attributeValues.$inferInsert;
