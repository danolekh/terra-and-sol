import { ArrowRight } from "lucide-react";
import type { OrderSummary } from "#/lib/orders/server";
import { formatPrice } from "#/lib/format";

// Expanded panel shown under an open order row. Two columns: line items
// list (left) and an actions aside (right). All action buttons are
// stubs for now — they'll get wired once the checkout / fulfilment
// pipeline lands.
export function OrderDetail({ order }: { order: OrderSummary }) {
  return (
    <div className="bg-cream-warm border-t border-line px-6 py-7">
      <div className="grid grid-cols-[1fr_280px] gap-8 max-md:grid-cols-1">
        <div>
          <div className="mb-3.5 font-mono text-[10.5px] uppercase tracking-[0.16em] text-ink-soft">
            Line items
          </div>
          <div className="flex flex-col">
            {order.items.map((it, i) => (
              <div
                key={it.id}
                className={`grid grid-cols-[52px_1fr_auto_auto] items-center gap-4 py-3.5 ${i === order.items.length - 1 ? "" : "border-b border-line"}`}
              >
                <div className="size-13 bg-cream-warm border border-line" />
                <div>
                  <div className="font-display text-[17px] leading-tight text-navy">
                    {it.productName}
                  </div>
                  {it.variantLabels &&
                    Object.keys(it.variantLabels).length > 0 && (
                      <div className="mt-1 text-[11px] text-ink-soft">
                        {Object.entries(it.variantLabels)
                          .map(([k, v]) => `${k}: ${v}`)
                          .join(" · ")}
                      </div>
                    )}
                </div>
                <div className="font-mono text-[11px] text-ink-soft">
                  ×{it.quantity}
                </div>
                <div className="min-w-[60px] text-right font-display text-[18px] text-navy">
                  {formatPrice(it.lineTotal)}
                </div>
              </div>
            ))}
          </div>
        </div>
        <aside className="flex flex-col gap-3.5">
          <div className="font-mono text-[10.5px] uppercase tracking-[0.16em] text-ink-soft">
            Actions
          </div>
          <StubButton variant="outline">
            <ArrowRight className="size-3.5" aria-hidden /> Track shipment
          </StubButton>
          <StubButton variant="outline">Reorder all</StubButton>
          <StubButton variant="ghost">Download invoice (PDF)</StubButton>
          <StubButton variant="ghost">Request a return</StubButton>
          <div className="mt-2 border-t border-line pt-4 text-[11px] leading-relaxed text-ink-soft">
            Shipped via <strong className="text-navy">CTT Expresso</strong>.
            <br />
            Questions?{" "}
            <a
              href="#"
              className="text-navy underline underline-offset-[3px]"
            >
              Write to concierge
            </a>
            .
          </div>
        </aside>
      </div>
    </div>
  );
}

function StubButton({
  variant,
  children,
}: {
  variant: "outline" | "ghost";
  children: React.ReactNode;
}) {
  const cls =
    variant === "outline"
      ? "w-full border border-navy text-navy hover:bg-navy hover:text-cream px-4 py-3 font-semibold text-[11px] uppercase tracking-[0.16em] inline-flex items-center justify-center gap-2 cursor-pointer transition-colors"
      : "w-full text-left py-2 font-semibold text-[11px] uppercase tracking-[0.16em] text-ink-soft hover:text-terra cursor-pointer transition-colors";
  // Buttons are intentionally inert this phase — `onClick` is omitted.
  return (
    <button type="button" className={cls}>
      {children}
    </button>
  );
}
