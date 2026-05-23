import * as React from "react";
import type { OrderSummary } from "#/lib/orders/server";
import { formatPrice } from "#/lib/format";
import { StatusPill } from "./status-pill";
import { ItemThumbStack } from "./item-thumb-stack";
import { OrderDetail } from "./order-detail";
import { cn } from "#/lib/utils";

type Props = {
  orders: readonly OrderSummary[];
  compact?: boolean;
};

// Full + compact density of the orders table. Rows expand into the
// OrderDetail panel; the compact mode (used by the Overview tab) drops
// the header row and the expansion.
export function OrdersTable({ orders, compact }: Props) {
  const [openId, setOpenId] = React.useState<string | null>(null);

  if (orders.length === 0) {
    return (
      <div className="border border-line bg-paper px-6 py-14 text-center text-ink-soft">
        Nothing here yet.
      </div>
    );
  }

  return (
    <div className="border border-line bg-paper">
      {!compact && (
        <div className="grid grid-cols-[160px_1fr_180px_120px_40px] border-b border-line bg-cream-warm px-6 py-3.5 font-mono text-[10px] font-semibold uppercase tracking-[0.16em] text-ink-soft">
          <span>Order</span>
          <span>Items</span>
          <span>Status</span>
          <span className="text-right">Total</span>
          <span />
        </div>
      )}
      {orders.map((o, i) => {
        const open = openId === o.id;
        const isLast = i === orders.length - 1;
        return (
          <div
            key={o.id}
            className={cn("border-line", !isLast && "border-b")}
          >
            <button
              type="button"
              onClick={() => !compact && setOpenId(open ? null : o.id)}
              className={cn(
                "grid w-full items-center gap-4 px-6 text-left",
                compact
                  ? "grid-cols-[1fr_140px_120px_32px] py-4 cursor-default"
                  : "grid-cols-[160px_1fr_180px_120px_40px] py-6 cursor-pointer hover:bg-cream-warm/40 transition-colors",
              )}
            >
              {compact ? (
                <CompactRow o={o} />
              ) : (
                <FullRow o={o} open={open} />
              )}
            </button>
            {open && !compact && <OrderDetail order={o} />}
          </div>
        );
      })}
    </div>
  );
}

function CompactRow({ o }: { o: OrderSummary }) {
  return (
    <>
      <div className="flex items-center gap-3.5 min-w-0">
        <ItemThumbStack items={o.items} />
        <div className="min-w-0">
          <div className="font-mono text-[10px] uppercase tracking-[0.14em] text-ink-soft">
            {o.id.slice(0, 8)} ·{" "}
            {new Date(o.placedAt ?? o.createdAt).toLocaleDateString(undefined, {
              month: "short",
              day: "numeric",
              year: "numeric",
            })}
          </div>
          <div className="mt-0.5 font-display text-[18px] text-navy truncate">
            {o.items.length === 1
              ? o.items[0].productName
              : `${o.items.length} pieces`}
          </div>
        </div>
      </div>
      <StatusPill order={o} />
      <div className="text-right font-display text-[22px] text-navy">
        {formatPrice(o.total)}
      </div>
      <span
        aria-hidden
        className="text-right font-mono text-ink-soft/50"
      >
        →
      </span>
    </>
  );
}

function FullRow({ o, open }: { o: OrderSummary; open: boolean }) {
  return (
    <>
      <div>
        <div className="font-mono text-[10px] uppercase tracking-[0.14em] text-ink-soft">
          {o.id.slice(0, 8)}
        </div>
        <div className="mt-1 text-[12px] text-ink-soft">
          {new Date(o.placedAt ?? o.createdAt).toLocaleDateString(undefined, {
            year: "numeric",
            month: "short",
            day: "numeric",
          })}
        </div>
      </div>
      <div className="flex items-center gap-4 min-w-0">
        <ItemThumbStack items={o.items} />
        <div className="min-w-0">
          <div className="font-display text-[20px] leading-tight text-navy">
            {o.items.length === 1 ? (
              o.items[0].productName
            ) : (
              <>
                {o.items[0].productName}{" "}
                <span className="italic text-ink-soft">
                  + {o.items.length - 1} more
                </span>
              </>
            )}
          </div>
        </div>
      </div>
      <StatusPill order={o} />
      <div className="text-right font-display text-[26px] text-navy">
        {formatPrice(o.total)}
      </div>
      <span
        aria-hidden
        className={cn(
          "text-right font-mono text-ink-soft transition-transform inline-block",
          open && "rotate-90",
        )}
      >
        →
      </span>
    </>
  );
}
