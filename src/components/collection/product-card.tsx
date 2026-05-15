import { Plus } from "lucide-react";
import { Button } from "#/components/ui/button";
import { cn } from "@/lib/utils";
import { Link } from "@tanstack/react-router";
import type { MediaAsset, Product, Variant } from "#/db/schema";

export type ProductVariant = "standard" | "featured";

export interface MockProduct {
  id: string;
  variant: ProductVariant;
  name: string;
  price: string;
  image?: string;
  description?: string;
  placeholderClass?: string;
}

export const MOCK_PRODUCTS: MockProduct[] = [
  {
    id: "1",
    variant: "standard",
    name: "Rustic Terracotta Bowl",
    price: "$42.00 USD",
    placeholderClass: "bg-gradient-to-br from-amber-100 to-orange-200",
  },
  {
    id: "2",
    variant: "featured",
    name: "Hand-Painted Serving Bowl",
    price: "$138.00 USD",
    description:
      "A statement piece for gathering. Hand-painted in Southern Portugal.",
    placeholderClass: "bg-gradient-to-br from-blue-100 to-stone-200",
  },
  {
    id: "3",
    variant: "standard",
    name: "Olive Branch Plate",
    price: "$38.00 USD",
    placeholderClass: "bg-gradient-to-br from-stone-100 to-slate-200",
  },
  {
    id: "4",
    variant: "standard",
    name: "Splatter Glaze Pitcher",
    price: "$64.00 USD",
    placeholderClass: "bg-gradient-to-br from-slate-100 to-blue-100",
  },
  {
    id: "5",
    variant: "standard",
    name: "Terracotta Water Jug",
    price: "$55.00 USD",
    placeholderClass: "bg-gradient-to-br from-orange-100 to-amber-200",
  },
  {
    id: "6",
    variant: "standard",
    name: "Coastal Mug",
    price: "$28.00 USD",
    placeholderClass: "bg-gradient-to-br from-blue-100 to-slate-200",
  },
  {
    id: "7",
    variant: "standard",
    name: "Sea Salt Bowl",
    price: "$34.00 USD",
    placeholderClass: "bg-gradient-to-br from-slate-50 to-blue-100",
  },
  {
    id: "8",
    variant: "standard",
    name: "Tapas Dishes (Set of 3)",
    price: "$46.00 USD",
    placeholderClass: "bg-gradient-to-br from-stone-100 to-amber-100",
  },
  {
    id: "9",
    variant: "standard",
    name: "Floral Bud Vase",
    price: "$32.00 USD",
    placeholderClass: "bg-gradient-to-br from-blue-50 to-indigo-100",
  },
  {
    id: "10",
    variant: "standard",
    name: "Hand-Painted Dinner Plate",
    price: "$48.00 USD",
    placeholderClass: "bg-gradient-to-br from-stone-100 to-blue-100",
  },
  {
    id: "11",
    variant: "standard",
    name: "Blue Bloom Plate",
    price: "$46.00 USD",
    placeholderClass: "bg-gradient-to-br from-blue-100 to-indigo-100",
  },
];

interface ProductCardProps {
  product: Pick<Product, 'name' | 'slug'> & Pick<Variant, 'price'> &

  {
    image?: string;
    altText?: string;
    blurhash?: string | null;
    dominantColorHex?: string | null;
    variant: ProductVariant;
  };
  className?: string;
}

export function ProductCard({ product, className }: ProductCardProps) {
  return (
    <div
      className={cn(
        "group relative overflow-hidden rounded-xl bg-white shadow-sm",
        className,
      )}
    >
      <Link to="/product/$slug" params={{ slug: product.slug }} className="cursor-pointer">
        <div
          className={cn(
            "aspect-4/3 w-full"
          )}
        >
          {product.image && (
            <img
              src={product.image}
              alt={product.altText ?? product.name}
              loading="lazy"
              decoding="async"
              style={product.dominantColorHex ? { backgroundColor: product.dominantColorHex } : undefined}
              className="h-full w-full object-cover"
            />
          )}
        </div>
      </Link>
      <div className="flex items-end justify-between p-3">
        <div>
          <Link to="/product/$slug" params={{ slug: product.slug }} className="cursor-pointer hover:underline">
            <p className="font-cormorant text-base leading-snug text-foreground">
              {product.name}
            </p>
          </Link>
          <p className="mt-0.5 text-xs text-terracotta">{product.price}</p>
        </div>
        <Button variant="gold" size="icon-sm" className="shrink-0">
          <Plus />
        </Button>
      </div>
    </div>
  );
}

