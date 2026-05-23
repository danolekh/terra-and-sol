import { sql } from "drizzle-orm";
import {
  sqliteTable,
  text,
  integer,
  numeric,
  index,
  check,
} from "drizzle-orm/sqlite-core";
import { users } from "./users";

// Placeholder schema for the future checkout flow. The dashboard renders
// against this shape today but always sees zero rows — no flow inserts
// orders yet. Money columns mirror `variants.price`.
export const orders = sqliteTable(
  "orders",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .references(() => users.id, { onDelete: "cascade" })
      .notNull(),
    status: text("status").notNull().default("pending"),

    // Money snapshots — captured at place-order time so subsequent price
    // changes don't rewrite history.
    subtotal: numeric("subtotal").notNull(),
    shippingTotal: numeric("shipping_total").notNull().default("0"),
    total: numeric("total").notNull(),
    currency: text("currency").notNull().default("USD"),

    // Snapshotted contact + shipping address.
    email: text("email").notNull(),
    shippingFirstName: text("shipping_first_name"),
    shippingLastName: text("shipping_last_name"),
    shippingLine1: text("shipping_line1"),
    shippingLine2: text("shipping_line2"),
    shippingCity: text("shipping_city"),
    shippingRegion: text("shipping_region"),
    shippingPostalCode: text("shipping_postal_code"),
    shippingCountryCode: text("shipping_country_code"),

    // Payment session anchor (Polar.sh in real mode, mock-generated UUID in
    // mock mode). Used as the idempotency key when the webhook arrives.
    polarSessionId: text("polar_session_id"),
    // Picked shipping option id — 'standard' | 'careful' | 'express'. The
    // label/ETA are derived in `src/lib/checkout/shipping.ts`; the cost
    // already lives in `shippingTotal`.
    shippingMethod: text("shipping_method"),

    placedAt: integer("placed_at", { mode: "timestamp" }),
    createdAt: integer("created_at", { mode: "timestamp" })
      .default(sql`(unixepoch())`)
      .notNull(),
    updatedAt: integer("updated_at", { mode: "timestamp" })
      .default(sql`(unixepoch())`)
      .notNull(),
  },
  (t) => [
    index("orders_user_created_idx").on(t.userId, sql`${t.createdAt} desc`),
    check(
      "orders_status_check",
      sql`${t.status} IN ('pending','paid','shipped','delivered','cancelled')`,
    ),
  ],
);

export type Order = typeof orders.$inferSelect;
export type NewOrder = typeof orders.$inferInsert;
