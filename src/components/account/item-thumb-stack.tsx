import type { OrderSummary } from "#/lib/orders/server";

// Overlapping mini-thumbs for an order's first few line items. The
// design has 56px squares offset by 18px, with a navy "+N" tile when
// there are more.
export function ItemThumbStack({ items }: { items: OrderSummary["items"] }) {
  const visible = items.slice(0, 3);
  const extras = items.length - visible.length;
  const width = 56 + (visible.length - 1) * 18 + (extras > 0 ? 18 : 0);
  return (
    <div
      className="relative shrink-0"
      style={{ width: `${width}px`, height: "56px" }}
    >
      {visible.map((it, i) => (
        <div
          key={it.id}
          className="absolute top-0 size-14 border-2 border-paper bg-cream-warm overflow-hidden flex items-center justify-center"
          style={{ left: `${i * 18}px`, zIndex: visible.length - i }}
        >
          <span className="font-mono text-[8px] uppercase tracking-[0.08em] text-ink-soft/50 px-1 text-center">
            {it.productName.slice(0, 8)}
          </span>
        </div>
      ))}
      {extras > 0 && (
        <div
          className="absolute top-0 size-14 border-2 border-paper bg-navy text-cream font-display text-base flex items-center justify-center"
          style={{ left: `${visible.length * 18}px`, zIndex: 0 }}
        >
          +{extras}
        </div>
      )}
    </div>
  );
}
