import { sql } from "drizzle-orm";
import { sqliteTable, text, integer } from "drizzle-orm/sqlite-core";
import { categories } from "./categories";

export type FacetIndexValue = {
  key: string;
  label: string;
  productMask: string;
  count: number;
};

export type FacetIndexAttribute = {
  name: string;
  label: string;
  scope: "product" | "variant";
  dataType: "text" | "numeric" | "boolean";
  unit: string | null;
  displayOrder: number;
  values: FacetIndexValue[];
};

export type FacetIndexPayload = {
  version: 1;
  totalProducts: number;
  productIds: string[];
  attributes: FacetIndexAttribute[];
};

export const categoryFacetIndexes = sqliteTable("category_facet_indexes", {
  categoryId: text("category_id")
    .primaryKey()
    .references(() => categories.id, { onDelete: "cascade" }),
  payload: text("payload", { mode: "json" })
    .$type<FacetIndexPayload>()
    .notNull(),
  productCount: integer("product_count").notNull().default(0),
  updatedAt: integer("updated_at", { mode: "timestamp" })
    .default(sql`(unixepoch())`)
    .notNull(),
});

export type CategoryFacetIndex = typeof categoryFacetIndexes.$inferSelect;
export type NewCategoryFacetIndex = typeof categoryFacetIndexes.$inferInsert;
