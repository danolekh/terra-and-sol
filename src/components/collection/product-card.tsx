import * as React from "react";
import { Link } from "@tanstack/react-router";
import { Heart, ShoppingBag } from "lucide-react";
import { cn } from "#/lib/utils";
import { preloadImage } from "#/lib/preload";
import { addToCart } from "#/lib/cart/store";
import { openCartDrawer } from "#/components/cart/cart-drawer-controller";
import { toggleWish, useIsWished } from "#/lib/favorites/store";
import { formatPrice } from "#/lib/format";
import { Stars } from "#/components/ui/stars";
import { variantSkuPath } from "#/lib/variant-match";

const CARD_SIZES = "(max-width: 768px) 50vw, (max-width: 1280px) 33vw, 320px";
const LARGE_SIZES = "(max-width: 768px) 100vw, 720px";

export type ProductTag = "new" | "bestseller";

export interface ProductCardData {
  id: string;
  slug: string;
  name: string;
  price: string;
  /**
   * Variant the quick-add button targets. The collection loader sets this
   * to the filter-matched variant when filters are active, otherwise to
   * the cheapest (front) variant.
   */
  variantId: string;
  /**
   * SKU the card's product Link routes to (per-SKU PDP URL).
   * Card construction sites pass the front variant's SKU. Mirrors
   * `variantId` in spirit but for path-routing instead of cart-add.
   */
  sku: string;
  origin?: string;
  artisan?: string;
  image?: string;
  srcSet?: string;
  width?: number;
  height?: number;
  altText?: string;
  blurDataUri?: string | null;
  dominantColorHex?: string | null;
  tags?: readonly ProductTag[];
  /**
   * When a filter is applied, the loader picks the variant that satisfied
   * the constraint and stores its specific attribute values here. They
   * forward into the PDP link as search params so the matching variant is
   * pre-selected when the user clicks through.
   */
  matchedAttributes?: Record<string, string>;
  rating?: { avg: number; count: number } | null;
}

export function ProductCard({
  product,
  large = false,
  className,
}: {
  product: ProductCardData;
  large?: boolean;
  className?: string;
}) {
  const wished = useIsWished(product.id);
  const [pop, setPop] = React.useState(false);

  const handleHover = () => {
    if (product.srcSet) preloadImage(product.srcSet, large ? LARGE_SIZES : CARD_SIZES);
  };

  const handleWish = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    toggleWish(product.id);
    setPop(true);
    setTimeout(() => setPop(false), 350);
  };

  const handleQuickAdd = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    void addToCart(product.variantId, 1);
    openCartDrawer();
  };

  const cardAspect = large ? "aspect-[16/9]" : "aspect-[4/5]";

  return (
    <article
      className={cn(
        "group card-hover relative overflow-hidden bg-paper",
        className,
      )}
      onPointerEnter={handleHover}
    >
      <Link
        to="/product/$slug/$sku"
        params={{ slug: product.slug, sku: variantSkuPath(product.sku) }}
        preload="intent"
        className="block"
      >
        <div className={cn("relative w-full overflow-hidden", cardAspect)}>
          {product.image ? (
            <img
              src={product.image}
              srcSet={product.srcSet || undefined}
              sizes={product.srcSet ? (large ? LARGE_SIZES : CARD_SIZES) : undefined}
              width={product.width}
              height={product.height}
              alt={product.altText ?? product.name}
              loading="lazy"
              decoding="async"
              style={{
                backgroundImage: product.blurDataUri
                  ? `url(${product.blurDataUri})`
                  : undefined,
                backgroundColor: product.dominantColorHex ?? undefined,
                backgroundSize: "cover",
              }}
              className="h-full w-full object-cover"
            />
          ) : (
            <div className="h-full w-full bg-cream-warm" aria-hidden />
          )}

          {/* Tag */}
          {product.tags?.[0] && <ProductTag tag={product.tags[0]} />}

          {/* Wishlist heart */}
          <button
            type="button"
            onClick={handleWish}
            aria-label={wished ? "Remove from wishlist" : "Add to wishlist"}
            className={cn(
              "absolute top-3 right-3 size-8 rounded-full bg-paper/90 border border-line flex items-center justify-center cursor-pointer transition-colors",
              wished ? "text-terra" : "text-navy",
              pop && "heart-pop",
            )}
          >
            <Heart
              className="size-[15px]"
              fill={wished ? "currentColor" : "none"}
            />
          </button>

          {/* Quick add — slides up on hover (desktop only) */}
          <button
            type="button"
            onClick={handleQuickAdd}
            className="absolute bottom-0 left-0 right-0 bg-gold text-cream border-none px-4 py-3.5 hidden lg:flex items-center justify-between text-[11px] tracking-[0.16em] uppercase font-bold cursor-pointer translate-y-full group-hover:translate-y-0 transition-transform duration-250"
          >
            <span>Quick Add</span>
            <span className="inline-flex gap-2.5 items-center">
              {formatPrice(product.price)} <ShoppingBag className="size-[15px]" />
            </span>
          </button>
        </div>
      </Link>

      <div
        className={cn(
          "flex flex-col gap-1.5",
          large ? "p-5 pt-5" : "px-4 pt-3.5 pb-3",
        )}
      >
        <Link
          to="/product/$slug/$sku"
          params={{ slug: product.slug, sku: variantSkuPath(product.sku) }}
          className={cn(
            "font-display text-navy leading-tight hover:text-terra transition-colors",
            large ? "text-[26px]" : "text-[17px]",
          )}
        >
          {product.name}
        </Link>
        <div className="flex justify-between items-baseline gap-3">
          <span className="text-[12px] text-terra font-bold tracking-wide">
            {formatPrice(product.price)}
          </span>
          {(product.origin || product.artisan) && !large && (
            <span className="text-[10px] text-ink-soft/70">
              {product.artisan ?? product.origin}
            </span>
          )}
        </div>
        {product.rating && product.rating.count > 0 && (
          <div className="inline-flex items-center gap-1.5 text-[10.5px] text-ink-soft mt-0.5">
            <Stars n={product.rating.avg} size={11} />
            <span>({product.rating.count})</span>
          </div>
        )}
        {large && product.artisan && (
          <p className="text-[11px] text-ink-soft mt-1">
            {product.artisan} · {product.origin}
          </p>
        )}
      </div>
    </article>
  );
}

function ProductTag({ tag }: { tag: ProductTag }) {
  if (tag === "bestseller") {
    return (
      <span className="absolute top-3 left-3 bg-gold text-[#FFF7E8] px-2.5 py-1 text-[10px] tracking-[0.16em] uppercase font-bold">
        Bestseller
      </span>
    );
  }
  return (
    <span className="absolute top-3 left-3 bg-paper text-navy border border-line px-2.5 py-1 text-[10px] tracking-[0.16em] uppercase font-bold">
      New
    </span>
  );
}
