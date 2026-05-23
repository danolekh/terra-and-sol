import { createServerFn } from "@tanstack/react-start";
import { withDb } from "#/db/with-db.server";
import { readSessionUserId } from "#/lib/auth/server";

export type OrderSummary = {
  id: string;
  status: "pending" | "paid" | "shipped" | "delivered" | "cancelled";
  total: string;
  currency: string;
  placedAt: string | null;
  createdAt: string;
  items: Array<{
    id: string;
    productSlug: string;
    productName: string;
    variantLabels: Record<string, string> | null;
    unitPrice: string;
    quantity: number;
    lineTotal: string;
  }>;
};

// Lists the current user's orders newest-first. Until a checkout flow
// lands this returns [] for everyone — the dashboard renders an empty
// state — but the shape is wired so the future flow only has to insert
// rows.
export const getMyOrders = createServerFn({ method: "GET" }).handler(() =>
  withDb(async (db): Promise<OrderSummary[]> => {
    const userId = await readSessionUserId(db);
    if (!userId) return [];

    const rows = await db.query.orders.findMany({
      where: { userId },
      with: { items: true },
    });

    const sorted = [...rows].sort(
      (a, b) => b.createdAt.getTime() - a.createdAt.getTime(),
    );

    return sorted.map((o) => ({
      id: o.id,
      status: o.status as OrderSummary["status"],
      total: o.total,
      currency: o.currency,
      placedAt: o.placedAt ? o.placedAt.toISOString() : null,
      createdAt: o.createdAt.toISOString(),
      items: o.items.map((i) => ({
        id: i.id,
        productSlug: i.productSlug,
        productName: i.productName,
        variantLabels: i.variantLabels ?? null,
        unitPrice: i.unitPrice,
        quantity: i.quantity,
        lineTotal: i.lineTotal,
      })),
    }));
  }),
);
