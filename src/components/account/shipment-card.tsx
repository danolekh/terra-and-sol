import { ArrowRight } from "lucide-react";
import type { OrderSummary } from "#/lib/orders/server";
import { StatusPill } from "./status-pill";

export function ShipmentCard({ order }: { order: OrderSummary }) {
  const first = order.items[0];
  return (
    <div className="grid grid-cols-[88px_1fr] gap-5 border border-line bg-paper p-6">
      <div className="size-22 bg-cream-warm border border-line" />
      <div className="flex min-w-0 flex-col gap-1.5">
        <div className="flex items-start justify-between gap-2">
          <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-ink-soft">
            {order.id.slice(0, 8)}
          </span>
          <StatusPill order={order} />
        </div>
        <div className="font-display text-[20px] leading-tight text-navy">
          {order.items.length === 1 ? (
            first.productName
          ) : (
            <>
              {first.productName}{" "}
              <span className="italic text-ink-soft">
                + {order.items.length - 1} more
              </span>
            </>
          )}
        </div>
        <div className="text-[12px] text-ink-soft">
          {order.placedAt
            ? `Placed ${new Date(order.placedAt).toLocaleDateString(undefined, { month: "short", day: "numeric" })}`
            : `Placed ${new Date(order.createdAt).toLocaleDateString(undefined, { month: "short", day: "numeric" })}`}
        </div>
        <a
          href="#"
          className="mt-1.5 inline-flex items-center gap-2 font-semibold text-[11px] uppercase tracking-[0.16em] text-terra"
        >
          Track shipment <ArrowRight className="size-3" aria-hidden />
        </a>
      </div>
    </div>
  );
}
