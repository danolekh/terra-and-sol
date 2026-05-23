import { Link } from "@tanstack/react-router";
import { ArrowRight } from "lucide-react";
import type { CurrentUser } from "#/lib/auth/server";
import type { ConfirmedOrder } from "#/lib/checkout/server";
import { findShippingOption } from "#/lib/checkout/shipping";

type Props = {
  user: CurrentUser;
  order: ConfirmedOrder;
};

export function ConfirmationView({ user, order }: Props) {
  const shipping = order.shippingMethod
    ? findShippingOption(order.shippingMethod)
    : undefined;
  const orderRef = `AZ-${order.id.slice(0, 8).toUpperCase()}`;

  return (
    <main className="min-h-screen bg-cream-page">
      <div className="mx-auto max-w-[1440px] px-14 pt-20 pb-24 max-md:px-6 max-md:pt-12 max-md:pb-14">
        <div className="mx-auto max-w-[720px]">
          <div className="mb-5 font-mono text-[11px] font-semibold uppercase tracking-[0.16em] text-terra">
            ◆&nbsp;&nbsp;Order placed · {orderRef}
          </div>
          <h1 className="mb-6 font-display text-[92px] font-medium leading-[0.95] tracking-[-0.025em] text-navy max-md:text-[56px]">
            Thank you,{" "}
            <em className="font-normal italic text-terra">
              {user.firstName}
            </em>
            <span className="text-terra">.</span>
          </h1>
          <p className="mb-2 max-w-[560px] font-display text-[22px] italic leading-snug text-ink-soft">
            Your makers have been notified. We&apos;ve sent a confirmation to{" "}
            <strong className="not-italic text-navy">{order.email}</strong>.
          </p>

          <div className="mt-12 mb-14">
            <Timeline />
          </div>

          <div className="border border-line bg-paper px-8 py-7">
            <div className="flex justify-between border-b border-line pb-4 max-md:flex-col max-md:gap-3">
              <div>
                <div className="font-mono text-[11px] font-semibold uppercase tracking-[0.16em] text-ink-soft">
                  Order
                </div>
                <div className="mt-1 font-display text-[24px] text-navy">
                  {orderRef}
                </div>
              </div>
              <div className="text-right max-md:text-left">
                <div className="font-mono text-[11px] font-semibold uppercase tracking-[0.16em] text-ink-soft">
                  Estimated arrival
                </div>
                <div className="mt-1 font-display text-[24px] text-navy">
                  {shipping?.eta?.replace(/^Arrives in /, "") ?? "—"}
                </div>
              </div>
            </div>

            <div className="flex flex-col pt-4">
              {order.items.map((it, i) => (
                <div
                  key={it.id}
                  className={`grid grid-cols-[60px_1fr_auto] items-center gap-4 py-3.5 ${i === order.items.length - 1 ? "" : "border-b border-line"}`}
                >
                  <div className="h-[60px] w-[60px] bg-cream-warm" />
                  <div>
                    <div className="font-display text-[17px] text-navy">
                      {it.productName}
                    </div>
                    <div className="mt-0.5 text-[11px] text-ink-soft">
                      {summariseVariant(it.variantLabels)} · ×{it.quantity}
                    </div>
                  </div>
                  <div className="font-display text-[18px] text-navy tabular-nums">
                    €{Number.parseFloat(it.lineTotal).toFixed(0)}
                  </div>
                </div>
              ))}
            </div>

            <div className="mt-4 flex items-baseline justify-between border-t border-line pt-4">
              <span className="font-display text-[22px] text-navy">
                Total paid
              </span>
              <span className="font-display text-[32px] tracking-[-0.02em] text-navy tabular-nums">
                €{Number.parseFloat(order.total).toFixed(0)}
              </span>
            </div>
          </div>

          <div className="mt-8 flex flex-wrap gap-3">
            <Link
              to="/account"
              search={{ section: "orders" }}
              className="inline-flex items-center gap-3 border-0 bg-navy px-7 py-4 font-display text-[13px] font-bold uppercase tracking-[0.16em] text-cream hover:bg-terra transition-colors cursor-pointer"
            >
              Track in Your Atelier
              <ArrowRight className="size-4" aria-hidden />
            </Link>
            <Link
              to="/collection/all"
              search={{ sort: "featured" }}
              className="inline-flex items-center gap-2 py-4 font-mono text-[11px] font-semibold uppercase tracking-[0.16em] text-ink-soft hover:text-terra transition-colors"
            >
              Keep browsing →
            </Link>
          </div>

          <div className="mt-12 flex items-start gap-4 border-l-[3px] border-l-gold bg-cream-warm p-6">
            <span className="text-[22px] text-gold" aria-hidden>◆</span>
            <div>
              <div className="font-display text-[19px] italic leading-snug text-navy">
                &ldquo;Every piece will be crated by hand. If anything arrives less than perfect, write to us — we read every message.&rdquo;
              </div>
              <div className="mt-3 font-mono text-[11px] font-semibold uppercase tracking-[0.16em] text-ink-soft">
                — Tomás, concierge · concierge@terra-and-sol.studio
              </div>
            </div>
          </div>
        </div>
      </div>
    </main>
  );
}

function summariseVariant(labels: Record<string, string> | null): string {
  if (!labels) return "";
  return Object.values(labels).join(" · ");
}

function Timeline() {
  const steps = [
    { label: "Order placed", date: "Today", active: true },
    { label: "Crated", date: "Within 48h" },
    { label: "On its way", date: "This week" },
    { label: "At your door", date: "Soon" },
  ];
  return (
    <div className="relative grid grid-cols-4 gap-0 max-md:grid-cols-2 max-md:gap-y-8">
      <div
        aria-hidden
        className="absolute top-[12px] left-[12.5%] right-[12.5%] h-[2px] bg-line max-md:hidden"
      />
      <div
        aria-hidden
        className="absolute top-[12px] left-[12.5%] h-[2px] w-[4%] bg-terra max-md:hidden"
      />
      {steps.map((s, i) => (
        <div
          key={i}
          className="relative z-10 flex flex-col items-center gap-3 text-center"
        >
          <span
            className={`inline-flex size-[26px] items-center justify-center rounded-full border-2 font-mono text-[10px] font-bold ${
              s.active
                ? "border-terra bg-terra text-cream"
                : "border-line bg-cream-page text-ink-soft"
            }`}
          >
            {s.active ? "✓" : i + 1}
          </span>
          <div>
            <div
              className={`font-display text-[16px] ${s.active ? "italic text-navy" : "text-ink-soft"}`}
            >
              {s.label}
            </div>
            <div className="mt-1 font-mono text-[9.5px] font-semibold uppercase tracking-[0.08em] text-ink-soft">
              {s.date}
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}
