import * as React from "react";
import { Link } from "@tanstack/react-router";
import { cn } from "#/lib/utils";
import { addToCart } from "#/lib/cart-stub";
import { formatPrice } from "#/lib/format";

export interface PairCardData {
  id: string;
  slug: string;
  name: string;
  price: string;
  origin?: string;
  image?: string;
  srcSet?: string;
  altText?: string;
  blurDataUri?: string | null;
  dominantColorHex?: string | null;
}

export function PairCard({ product }: { product: PairCardData }) {
  const [hovered, setHovered] = React.useState(false);
  const handleAdd = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    addToCart(product.id, 1);
  };

  return (
    <article
      className="card-hover relative overflow-hidden cursor-pointer"
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
    >
      <Link
        to="/product/$slug"
        params={{ slug: product.slug }}
        preload="intent"
        className="block"
      >
        <div className="relative aspect-[4/5] overflow-hidden bg-cream-warm">
          {product.image && (
            <img
              src={product.image}
              srcSet={product.srcSet || undefined}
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
          )}
          <button
            type="button"
            onClick={handleAdd}
            className={cn(
              "absolute bottom-3 left-3 right-3 bg-paper/95 border border-line text-navy px-3.5 py-2.5 text-[11px] tracking-[0.16em] uppercase font-bold flex justify-between items-center cursor-pointer transition-all",
              hovered ? "opacity-100 translate-y-0" : "opacity-0 translate-y-1.5",
            )}
          >
            <span>Add to Cart</span>
            <span>{formatPrice(product.price)}</span>
          </button>
        </div>
        <div className="pt-3.5 flex justify-between items-baseline">
          <div>
            <div className="font-display text-[17px] text-navy">
              {product.name}
            </div>
            {product.origin && (
              <div className="text-[11px] text-ink-soft mt-0.5">
                {product.origin}
              </div>
            )}
          </div>
          <div className="text-[13px] text-terra font-bold">{formatPrice(product.price)}</div>
        </div>
      </Link>
    </article>
  );
}
