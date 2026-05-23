import { ArrowRight } from "lucide-react";
import { Link } from "@tanstack/react-router";
import type { CartLine } from "#/lib/cart/server";
import { FREE_SHIPPING_THRESHOLD } from "#/lib/cart/constants";
import {
  removeFromCart,
  setCartItemQuantity,
} from "#/lib/cart/store";
import { StepCard } from "./step-card";

type Props = {
  active: boolean;
  reachable: boolean;
  items: readonly CartLine[];
  subtotal: number;
  onContinue: () => void;
  onEdit: () => void;
};

export function BagStep({ active, reachable, items, subtotal, onContinue, onEdit }: Props) {
  const summary = `${items.length} ${items.length === 1 ? "piece" : "pieces"} · ${items.reduce((s, i) => s + i.quantity, 0)} items`;
  const remainingForFree = Math.max(0, FREE_SHIPPING_THRESHOLD - subtotal);

  return (
    <StepCard
      num="01"
      title="Your bag"
      mode={active ? "active" : reachable ? "complete" : "locked"}
      summary={summary}
      onEdit={onEdit}
    >
      <div className="flex flex-col">
        {items.map((it, i) => (
          <BagRow key={it.id} line={it} isLast={i === items.length - 1} />
        ))}
      </div>

      {remainingForFree > 0 ? (
        <div className="mt-7 flex items-center gap-3.5 border-l-[3px] border-l-gold bg-cream-warm p-5 font-display text-[17px] italic leading-relaxed text-ink-soft">
          <span className="text-[24px] text-gold" aria-hidden>◆</span>
          <span>
            Add{" "}
            <strong className="not-italic text-navy">
              €{remainingForFree.toFixed(0)}
            </strong>{" "}
            more for complimentary shipping.
          </span>
        </div>
      ) : (
        <div className="mt-7 flex items-center gap-3.5 border-l-[3px] border-l-terra bg-cream-warm p-5 font-display text-[17px] italic leading-relaxed text-ink-soft">
          <span className="text-[24px] text-terra" aria-hidden>◆</span>
          <span>Complimentary shipping unlocked.</span>
        </div>
      )}

      <div className="mt-7 flex items-center justify-between max-md:flex-col-reverse max-md:items-stretch max-md:gap-4">
        <Link
          to="/collection/all"
          search={{ sort: "featured" }}
          className="self-start border-b border-line pb-1 text-[12px] text-ink-soft hover:text-terra transition-colors"
        >
          ← Keep browsing
        </Link>
        <button
          type="button"
          onClick={onContinue}
          className="inline-flex items-center gap-3 border-0 bg-navy px-8 py-4 font-display text-[13px] font-bold uppercase tracking-[0.16em] text-cream hover:bg-terra transition-colors cursor-pointer"
        >
          Continue to delivery
          <ArrowRight className="size-4" aria-hidden />
        </button>
      </div>
    </StepCard>
  );
}

function BagRow({ line, isLast }: { line: CartLine; isLast: boolean }) {
  const total = line.lineTotal;
  return (
    <div className={`grid grid-cols-[96px_1fr_auto] gap-6 py-5 ${isLast ? "" : "border-b border-line"} max-md:grid-cols-[72px_1fr_auto] max-md:gap-4`}>
      <div className="relative h-24 w-24 overflow-hidden bg-cream-warm max-md:h-[72px] max-md:w-[72px]">
        {line.image ? (
          <img
            src={line.image.src}
            srcSet={line.image.srcSet || undefined}
            alt={line.image.alt || line.name}
            sizes="96px"
            loading="lazy"
            decoding="async"
            className="h-full w-full object-cover"
          />
        ) : null}
      </div>
      <div className="flex min-w-0 flex-col gap-1">
        <div className="font-display text-[22px] leading-tight text-navy">
          {line.name}
        </div>
        {line.variantLabels.length > 0 && (
          <div className="text-[12px] text-ink-soft">
            {line.variantLabels.map((v) => v.value).join(" · ")}
          </div>
        )}
        <div className="mt-3 flex items-center gap-4 max-md:flex-wrap">
          <QtyStepper
            value={line.quantity}
            onChange={(q) => setCartItemQuantity(line.variantId, q)}
          />
          <button
            type="button"
            onClick={() => removeFromCart(line.variantId)}
            className="border-0 bg-transparent font-mono text-[11px] font-semibold uppercase tracking-[0.08em] text-ink-soft hover:text-terra cursor-pointer transition-colors"
          >
            Remove
          </button>
        </div>
      </div>
      <div className="flex flex-col items-end justify-between text-right">
        <div className="font-display text-[26px] text-navy tabular-nums">
          €{total.toFixed(0)}
        </div>
        {line.quantity > 1 && (
          <div className="text-[11px] text-ink-soft">€{Number.parseFloat(line.unitPrice).toFixed(0)} each</div>
        )}
      </div>
    </div>
  );
}

function QtyStepper({ value, onChange }: { value: number; onChange: (n: number) => void }) {
  return (
    <div className="inline-flex h-8 items-center border border-navy bg-transparent">
      <button
        type="button"
        onClick={() => onChange(Math.max(1, value - 1))}
        className="h-8 w-8 border-0 bg-transparent text-[14px] text-navy hover:text-terra cursor-pointer"
        aria-label="Decrease quantity"
      >
        −
      </button>
      <span className="min-w-7 text-center font-mono text-[13px] font-semibold text-navy tabular-nums">
        {value}
      </span>
      <button
        type="button"
        onClick={() => onChange(value + 1)}
        className="h-8 w-8 border-0 bg-transparent text-[14px] text-navy hover:text-terra cursor-pointer"
        aria-label="Increase quantity"
      >
        +
      </button>
    </div>
  );
}
