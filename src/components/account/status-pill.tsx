import type { OrderSummary } from "#/lib/orders/server";

type Status = OrderSummary["status"];

const PALETTE: Record<
  Status,
  {
    bg: string;
    fg: string;
    dot: string;
    border?: string;
    label: (o: OrderSummary) => string;
  }
> = {
  pending: {
    bg: "rgba(20,54,91,0.08)",
    fg: "#14365B",
    dot: "#14365B",
    label: () => "Awaiting",
  },
  paid: {
    bg: "rgba(194,90,44,0.12)",
    fg: "#C25A2C",
    dot: "#C25A2C",
    label: () => "Crating",
  },
  shipped: {
    bg: "rgba(188,138,62,0.14)",
    fg: "#7a5520",
    dot: "#BC8A3E",
    label: () => "In transit",
  },
  delivered: {
    bg: "transparent",
    fg: "#14365B",
    dot: "#14365B",
    border: "rgba(20,54,91,0.14)",
    label: (o) =>
      o.placedAt
        ? `Delivered ${new Date(o.placedAt).toLocaleDateString(undefined, { month: "short", day: "numeric" })}`
        : "Delivered",
  },
  cancelled: {
    bg: "rgba(20,54,91,0.05)",
    fg: "rgba(20,54,91,0.55)",
    dot: "rgba(20,54,91,0.4)",
    label: () => "Cancelled",
  },
};

export function StatusPill({ order }: { order: OrderSummary }) {
  const c = PALETTE[order.status];
  return (
    <span
      className="inline-flex items-center gap-2 whitespace-nowrap px-3 py-1.5 font-mono text-[10.5px] font-semibold uppercase tracking-[0.14em]"
      style={{
        background: c.bg,
        color: c.fg,
        border: c.border ? `1px solid ${c.border}` : "none",
      }}
    >
      <span
        aria-hidden
        className="size-1.5 rounded-full"
        style={{ background: c.dot }}
      />
      {c.label(order)}
    </span>
  );
}
