import { sql } from "drizzle-orm";
import {
  sqliteTable,
  text,
  integer,
  unique,
  index,
  check,
} from "drizzle-orm/sqlite-core";
import { products } from "./products";
import { users } from "./users";

// One review per (product, user) — resubmissions update the existing row.
// Rating is constrained to 1–5 in the DB; the Zod schema in
// src/lib/validations/review.ts enforces the same range at the API edge.
export const reviews = sqliteTable(
  "reviews",
  {
    id: text("id").primaryKey(),
    productId: text("product_id")
      .references(() => products.id, { onDelete: "cascade" })
      .notNull(),
    userId: text("user_id")
      .references(() => users.id, { onDelete: "cascade" })
      .notNull(),
    rating: integer("rating").notNull(),
    title: text("title").notNull(),
    body: text("body").notNull(),
    verified: integer("verified", { mode: "boolean" }).default(false).notNull(),
    createdAt: integer("created_at", { mode: "timestamp" })
      .default(sql`(unixepoch())`)
      .notNull(),
    updatedAt: integer("updated_at", { mode: "timestamp" })
      .default(sql`(unixepoch())`)
      .notNull(),
  },
  (t) => [
    unique("reviews_product_user").on(t.productId, t.userId),
    index("reviews_product_idx").on(t.productId),
    index("reviews_product_created_idx").on(t.productId, sql`${t.createdAt} desc`),
    check("reviews_rating_range", sql`${t.rating} >= 1 AND ${t.rating} <= 5`),
  ],
);

export type Review = typeof reviews.$inferSelect;
export type NewReview = typeof reviews.$inferInsert;
