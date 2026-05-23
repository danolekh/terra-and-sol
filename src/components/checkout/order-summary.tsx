import type { CartLine } from "#/lib/cart/server";
import type { ShippingOption } from "#/lib/checkout/shipping";

type Props = {
  items: readonly CartLine[];
  subtotal: number;
  shipping: ShippingOption | undefined;
  shippingCost: number;
  total: number;
};

export function OrderSummary({ items, subtotal, shipping, shippingCost, total }: Props) {
  return (
    <div className="sticky top-6 border border-line bg-paper">
      <header className="border-b border-line px-6 pt-5 pb-4">
        <div className="mb-2 font-mono text-[11px] font-semibold uppercase tracking-[0.16em] text-ink-soft">
          ◆&nbsp;&nbsp;Order summary
        </div>
        <h3 className="font-display text-[28px] leading-none tracking-[-0.02em] text-navy">
          {items.length} {items.length === 1 ? "piece" : "pieces"} —{" "}
          <em className="not-italic font-normal italic text-terra">
            €{total.toFixed(0)}
          </em>
        </h3>
      </header>

      <div className="max-h-[260px] overflow-y-auto px-6 py-4">
        {items.map((it, i) => (
          <div
            key={it.id}
            className={`grid grid-cols-[48px_1fr_auto] items-center gap-3 py-2.5 ${i === items.length - 1 ? "" : "border-b border-line"}`}
          >
            <div className="relative h-12 w-12 overflow-hidden bg-cream-warm">
              {it.image && (
                <img
                  src={it.image.src}
                  alt={it.image.alt || it.name}
                  sizes="48px"
                  loading="lazy"
                  decoding="async"
                  className="h-full w-full object-cover"
                />
              )}
              <span className="absolute -right-2 -top-2 flex size-5 items-center justify-center rounded-full bg-navy font-sans text-[10px] font-bold text-cream">
                {it.quantity}
              </span>
            </div>
            <div className="min-w-0">
              <div className="font-display text-[15px] leading-tight text-navy truncate">
                {it.name}
              </div>
              {it.variantLabels.length > 0 && (
                <div className="mt-0.5 truncate text-[10.5px] text-ink-soft">
                  {it.variantLabels.map((v) => v.value).join(" · ")}
                </div>
              )}
            </div>
            <div className="font-mono text-[12px] font-semibold text-navy tabular-nums">
              €{it.lineTotal.toFixed(0)}
            </div>
          </div>
        ))}
      </div>

      <div className="flex flex-col gap-2 border-t border-line px-6 py-4">
        <Row label="Subtotal" value={`€${subtotal.toFixed(0)}`} />
        <Row
          label={`Shipping${shipping ? ` · ${shipping.label}` : ""}`}
          value={shippingCost === 0 ? "Free" : `€${shippingCost.toFixed(0)}`}
          muted={shippingCost === 0}
        />
      </div>

      <div className="flex items-baseline justify-between border-t border-line bg-cream-warm px-6 py-[18px]">
        <span className="font-display text-[24px] text-navy">Total</span>
        <span className="font-display text-[32px] tracking-[-0.02em] text-navy tabular-nums">
          €{total.toFixed(0)}
        </span>
      </div>

      <div className="px-6 pb-5 pt-3.5 font-mono text-[10px] uppercase leading-relaxed tracking-[0.08em] text-ink-soft">
        Inclusive of duties · 30-day returns · €EUR
      </div>
    </div>
  );
}

function Row({ label, value, muted }: { label: string; value: string; muted?: boolean }) {
  return (
    <div className="flex items-baseline justify-between text-[13px] text-ink-soft">
      <span>{label}</span>
      <span
        className={`font-mono font-semibold tracking-[0.04em] tabular-nums ${muted ? "text-ink-soft" : "text-navy"}`}
      >
        {value}
      </span>
    </div>
  );
}
