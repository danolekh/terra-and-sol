import * as React from "react";
import { Link } from "@tanstack/react-router";
import { Heart } from "lucide-react";
import type { FavoriteCard as FavoriteCardData } from "#/lib/favorites/server";
import { toggleWish } from "#/lib/favorites/store";
import { addToCart } from "#/lib/cart/store";
import { openCartDrawer } from "#/components/cart/cart-drawer-controller";
import { formatPrice } from "#/lib/format";
import { cn } from "#/lib/utils";

export function FavCard({ fav }: { fav: FavoriteCardData }) {
  const [hover, setHover] = React.useState(false);
  const [adding, setAdding] = React.useState(false);

  async function onMoveToBag(e: React.MouseEvent) {
    e.preventDefault();
    e.stopPropagation();
    setAdding(true);
    try {
      await addToCart(fav.variantId, 1);
      openCartDrawer();
    } finally {
      setAdding(false);
    }
  }

  function onUnheart(e: React.MouseEvent) {
    e.preventDefault();
    e.stopPropagation();
    void toggleWish(fav.productId);
  }

  return (
    <div
      className="flex flex-col"
      onMouseEnter={() => setHover(true)}
      onMouseLeave={() => setHover(false)}
    >
      <Link
        to="/product/$slug/$sku"
        params={{ slug: fav.productSlug, sku: fav.sku.toLowerCase() }}
        className="block"
      >
        <div className="relative aspect-[4/5] overflow-hidden bg-cream-warm">
          {fav.image ? (
            <img
              src={fav.image.src}
              srcSet={fav.image.srcSet || undefined}
              alt={fav.image.alt || fav.productName}
              loading="lazy"
              decoding="async"
              className="h-full w-full object-cover"
              style={{
                backgroundColor: fav.image.dominantColorHex ?? undefined,
              }}
            />
          ) : null}
          <button
            type="button"
            onClick={onUnheart}
            aria-label="Remove favourite"
            className="absolute top-3 right-3 flex size-9 items-center justify-center rounded-full bg-paper/90 text-terra hover:bg-paper transition-colors"
          >
            <Heart className="size-4" fill="currentColor" />
          </button>
        </div>
      </Link>

      <div className="flex flex-col gap-1.5 pt-4">
        <Link
          to="/product/$slug/$sku"
          params={{ slug: fav.productSlug, sku: fav.sku.toLowerCase() }}
          className="font-display text-[22px] leading-tight text-navy hover:text-terra"
        >
          {fav.productName}
        </Link>
        <div className="mt-2.5 flex items-center justify-between">
          <span className="font-display text-[22px] text-navy">
            {formatPrice(fav.price)}
          </span>
          <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-ink-soft/70">
            Saved {relativeDate(fav.favoritedAt)}
          </span>
        </div>
        <button
          type="button"
          onClick={onMoveToBag}
          disabled={adding}
          className={cn(
            "mt-2 inline-flex items-center justify-center px-4 py-3 font-bold text-[11px] uppercase tracking-[0.16em] cursor-pointer transition-all",
            hover
              ? "bg-terra text-[#FFF7E8] border border-terra"
              : "bg-transparent text-navy border border-navy",
            adding && "opacity-60 cursor-default",
          )}
        >
          {adding ? "Adding…" : "Move to bag"}
        </button>
      </div>
    </div>
  );
}

function relativeDate(iso: string): string {
  const now = Date.now();
  const t = new Date(iso).getTime();
  const days = Math.floor((now - t) / 86400000);
  if (days <= 7) return "this week";
  if (days <= 14) return "2 weeks ago";
  if (days <= 35) return "last month";
  return new Date(iso).toLocaleDateString(undefined, {
    month: "short",
    year: "numeric",
  });
}
