import * as React from "react";
import type { OrderSummary } from "#/lib/orders/server";
import { SectionHeading } from "./section-heading";
import { OrdersTable } from "./orders-table";
import { cn } from "#/lib/utils";
import { parsePrice } from "#/lib/format";

type Filter = "all" | "open" | "delivered";

export function OrdersView({ orders }: { orders: readonly OrderSummary[] }) {
  const [filter, setFilter] = React.useState<Filter>("all");

  const counts = {
    all: orders.length,
    open: orders.filter((o) => o.status !== "delivered" && o.status !== "cancelled").length,
    delivered: orders.filter((o) => o.status === "delivered").length,
  };

  const filtered = orders.filter((o) => {
    if (filter === "all") return true;
    if (filter === "open")
      return o.status !== "delivered" && o.status !== "cancelled";
    return o.status === "delivered";
  });

  const lifetimeTotal = orders.reduce((s, o) => s + parsePrice(o.total), 0);
  const firstMonth = orders.length
    ? new Date(orders[orders.length - 1].createdAt).toLocaleDateString(
        undefined,
        { month: "short", year: "numeric" },
      )
    : null;

  const eyebrow =
    orders.length === 0
      ? "Nothing yet"
      : `${orders.length} ${orders.length === 1 ? "order" : "orders"}${firstMonth ? ` since ${firstMonth}` : ""} · €${lifetimeTotal.toFixed(0)} lifetime`;

  return (
    <div className="flex flex-col gap-8">
      <SectionHeading eyebrow={eyebrow} title="Orders" />

      <div className="flex border-b border-line">
        {(
          [
            { v: "all", label: `All (${counts.all})` },
            { v: "open", label: `In progress (${counts.open})` },
            { v: "delivered", label: `Delivered (${counts.delivered})` },
          ] as const
        ).map((f) => {
          const active = filter === f.v;
          return (
            <button
              key={f.v}
              type="button"
              onClick={() => setFilter(f.v)}
              className={cn(
                "relative px-4.5 py-3.5 font-semibold text-[12px] tracking-[0.06em] cursor-pointer transition-colors",
                active ? "text-navy" : "text-ink-soft hover:text-navy",
              )}
            >
              {f.label}
              {active && (
                <span
                  aria-hidden
                  className="absolute left-3 right-3 -bottom-px h-0.5 bg-terra"
                />
              )}
            </button>
          );
        })}
        <button
          type="button"
          disabled
          className="ml-auto self-center border border-line bg-transparent px-3.5 py-2 font-semibold text-[11px] uppercase tracking-[0.14em] text-navy disabled:opacity-50 cursor-not-allowed"
        >
          Export · CSV
        </button>
      </div>

      <OrdersTable orders={filtered} />
    </div>
  );
}
