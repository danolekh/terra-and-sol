import { ProductCard } from "#/components/collection/product-card";
import type { CollectionProduct } from "#/components/collection/collection-listing";

export interface ArtisanProductsProps {
  firstName: string;
  products: readonly CollectionProduct[];
}

export function ArtisanProducts({ firstName, products }: ArtisanProductsProps) {
  if (products.length === 0) return null;

  return (
    <section className="bg-paper py-20 max-md:py-14 border-t border-line">
      <div className="mx-auto max-w-[1440px] px-14 max-md:px-6">
        <div className="flex justify-between items-end mb-9 max-md:flex-col max-md:items-start max-md:gap-4">
          <div>
            <div className="eyebrow mb-3">Pieces by {firstName}</div>
            <h2 className="font-display text-navy text-[44px] tracking-[-0.015em] max-md:text-3xl">
              In the collection.
            </h2>
          </div>
        </div>
        <div className="grid grid-cols-4 gap-6 max-lg:grid-cols-2 max-md:grid-cols-1">
          {products.map((p) => (
            <ProductCard
              key={p.id}
              product={{
                id: p.id,
                slug: p.slug,
                name: p.name,
                price: p.frontVariant.price,
                variantId: p.variantId,
                sku: p.frontVariant.sku,
                image: p.card?.src,
                srcSet: p.card?.srcSet,
                width: p.card?.width,
                height: p.card?.height,
                altText: p.card?.alt,
                blurDataUri: p.card?.blurDataUri,
                dominantColorHex: p.card?.dominantColorHex,
                rating: p.rating,
              }}
            />
          ))}
        </div>
      </div>
    </section>
  );
}
