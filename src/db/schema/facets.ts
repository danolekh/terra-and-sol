import {
  pgTable,
  uuid,
  jsonb,
  integer,
  timestamp,
} from "drizzle-orm/pg-core";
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

export const categoryFacetIndexes = pgTable("category_facet_indexes", {
  categoryId: uuid("category_id")
    .primaryKey()
    .references(() => categories.id, { onDelete: "cascade" }),
  payload: jsonb("payload").$type<FacetIndexPayload>().notNull(),
  productCount: integer("product_count").notNull().default(0),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

export type CategoryFacetIndex = typeof categoryFacetIndexes.$inferSelect;
export type NewCategoryFacetIndex = typeof categoryFacetIndexes.$inferInsert;
