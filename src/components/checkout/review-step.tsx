import { Lock } from "lucide-react";
import type { CartLine } from "#/lib/cart/server";
import type { AddressRow } from "#/lib/addresses/server";
import type { ShippingOption } from "#/lib/checkout/shipping";
import { StepCard } from "./step-card";
import type { NewAddressInput } from "./delivery-step";
import type { CardForm } from "./payment-step";

type Props = {
  active: boolean;
  items: readonly CartLine[];
  email: string;
  resolvedAddress: AddressRow | NewAddressInput | null;
  shipping: ShippingOption | undefined;
  card: CardForm;
  pending: boolean;
  error: string | null;
  onPlace: () => void;
};

export function ReviewStep({
  active,
  items,
  email,
  resolvedAddress,
  shipping,
  card,
  pending,
  error,
  onPlace,
}: Props) {
  if (!active) {
    return (
      <StepCard num="04" title="Review & place order" mode="locked" />
    );
  }

  const last4 = card.number.replace(/\s/g, "").slice(-4);
  const a = resolvedAddress;
  const addressLines = a
    ? [
        a.name,
        a.line1,
        // Both AddressRow and NewAddressInput have line2 — string|null vs string
        typeof a.line2 === "string" && a.line2.length > 0 ? a.line2 : null,
        `${a.postalCode} ${a.city}`,
        "region" in a && a.region ? a.region : null,
        a.countryCode,
        a.phone ?? null,
      ].filter(Boolean)
    : [];

  return (
    <StepCard num="04" title="Review & place order" mode="active">
      <div className="grid grid-cols-2 gap-x-0 gap-y-0 max-md:grid-cols-1">
        <ReviewBlock title="Delivers to" lines={addressLines} />
        <ReviewBlock
          title="Shipping"
          lines={shipping ? [shipping.label, shipping.eta, shipping.sub] : ["—"]}
        />
        <ReviewBlock
          title="Payment"
          lines={
            last4
              ? [`Card ending ${last4}`, `Expires ${card.exp || "—"}`, card.name || "—"]
              : ["—"]
          }
        />
        <ReviewBlock
          title="Contact"
          lines={[email, "Order updates by email"]}
        />
      </div>

      <div className="mt-7">
        <div className="font-mono text-[11px] font-bold uppercase tracking-[0.16em] text-navy">
          {items.length} {items.length === 1 ? "piece" : "pieces"} in this order
        </div>
        <div className="mt-3 flex flex-col">
          {items.map((it, i) => (
            <div
              key={it.id}
              className={`grid grid-cols-[56px_1fr_auto_auto] items-center gap-4 py-3.5 ${i === items.length - 1 ? "" : "border-b border-line"}`}
            >
              <div className="h-14 w-14 overflow-hidden bg-cream-warm">
                {it.image && (
                  <img
                    src={it.image.src}
                    alt={it.image.alt || it.name}
                    sizes="56px"
                    loading="lazy"
                    decoding="async"
                    className="h-full w-full object-cover"
                  />
                )}
              </div>
              <div className="min-w-0">
                <div className="font-display text-[17px] leading-tight text-navy truncate">
                  {it.name}
                </div>
                {it.variantLabels.length > 0 && (
                  <div className="mt-0.5 text-[11px] text-ink-soft">
                    {it.variantLabels.map((v) => v.value).join(" · ")}
                  </div>
                )}
              </div>
              <div className="font-mono text-[11px] text-ink-soft">×{it.quantity}</div>
              <div className="min-w-[60px] text-right font-display text-[18px] text-navy tabular-nums">
                €{it.lineTotal.toFixed(0)}
              </div>
            </div>
          ))}
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="mt-7 border border-line border-l-[3px] border-l-terra bg-paper px-4 py-3.5 text-[13px] leading-relaxed text-ink-soft"
        >
          {error}
        </div>
      )}

      <button
        type="button"
        onClick={onPlace}
        disabled={pending}
        className="mt-7 inline-flex w-full items-center justify-center gap-4 border-0 bg-terra px-6 py-[22px] font-display text-[13px] font-bold uppercase tracking-[0.18em] text-cream hover:bg-terra-deep disabled:opacity-60 disabled:cursor-not-allowed cursor-pointer transition-colors"
      >
        <Lock className="size-3.5" aria-hidden />
        {pending ? "Placing order…" : "Place order — pay securely"}
      </button>
    </StepCard>
  );
}

function ReviewBlock({
  title,
  lines,
}: {
  title: string;
  lines: ReadonlyArray<string | null | false>;
}) {
  return (
    <div className="border-t border-r border-line py-5 pr-6 max-md:border-r-0">
      <div className="font-mono text-[11px] font-bold uppercase tracking-[0.16em] text-navy">
        {title}
      </div>
      <div className="mt-2 text-[13px] leading-relaxed text-navy">
        {lines.filter(Boolean).map((l, i) => (
          <div key={i}>{l}</div>
        ))}
      </div>
    </div>
  );
}
