import { Link } from "@tanstack/react-router";
import { StepperSmall } from "#/components/ui/stepper";
import {
  removeFromCart,
  setCartItemQuantity,
} from "#/lib/cart/store";
import { closeCartDrawer } from "#/components/cart/cart-drawer-controller";
import { formatPrice } from "#/lib/format";
import type { CartLine as CartLineType } from "#/lib/cart/server";

const IMG_SIZES = "88px";

export function CartLine({
  line,
  isLast,
}: {
  line: CartLineType;
  isLast: boolean;
}) {
  return (
    <div
      className={
        "grid grid-cols-[88px_1fr_auto] gap-4 py-5" +
        (isLast ? "" : " border-b border-line-warm")
      }
    >
      <Link
        to="/product/$slug/$sku"
        params={{ slug: line.productSlug, sku: line.sku.toLowerCase() }}
        onClick={closeCartDrawer}
        className="relative block aspect-square overflow-hidden bg-cream-warm"
      >
        {line.image ? (
          <img
            src={line.image.src}
            srcSet={line.image.srcSet || undefined}
            sizes={IMG_SIZES}
            width={line.image.width}
            height={line.image.height}
            alt={line.image.alt || line.name}
            loading="lazy"
            decoding="async"
            style={{
              backgroundImage: line.image.blurDataUri
                ? `url(${line.image.blurDataUri})`
                : undefined,
              backgroundColor: line.image.dominantColorHex ?? undefined,
              backgroundSize: "cover",
            }}
            className="h-full w-full object-cover"
          />
        ) : null}
      </Link>

      <div className="flex flex-col gap-1.5">
        <Link
          to="/product/$slug/$sku"
          params={{ slug: line.productSlug, sku: line.sku.toLowerCase() }}
          onClick={closeCartDrawer}
          className="font-display text-[17px] leading-tight text-navy hover:text-terra transition-colors"
        >
          {line.name}
        </Link>
        {line.variantLabels.map((v) => (
          <div key={v.label} className="text-[11px] text-ink-soft">
            {v.label}: {v.value}
          </div>
        ))}
        <div className="mt-auto flex items-center gap-2">
          <StepperSmall
            value={line.quantity}
            min={1}
            max={99}
            onChange={(qty) => {
              void setCartItemQuantity(line.variantId, qty);
            }}
          />
          <button
            type="button"
            onClick={() => {
              void removeFromCart(line.variantId);
            }}
            className="ml-auto cursor-pointer border-none bg-transparent p-0 text-[11px] text-ink-soft underline hover:text-terra"
          >
            Remove
          </button>
        </div>
      </div>

      <div className="font-sans text-sm font-semibold text-navy tabular-nums">
        {formatPrice(line.lineTotal)}
      </div>
    </div>
  );
}
