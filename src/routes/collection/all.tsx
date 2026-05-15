import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { Header } from "#/components/header";
import { CollectionHero } from "#/components/collection/hero";
import { CategoryBar } from "#/components/collection/category-bar";
import { LoadingMoreIndicator } from "#/components/collection/loading-indicator";
import { Masonry, MasonryItem } from "#/components/ui/masonry";
import { MOCK_PRODUCTS, ProductCard } from "#/components/collection/product-card";
import { collectionPageSearchSchema, type CollectionPageSortValue } from "#/lib/validations/collection";

export const Route = createFileRoute("/collection/all")({
  validateSearch: collectionPageSearchSchema,
  component: CollectionAllPage,
});

function CollectionAllPage() {
  const search = Route.useSearch();
  const { sort } = Route.useSearch();
  const navigate = useNavigate({ from: "/collection/all" });
  const activeCategory = "all";

  function handleSortChange(newSort: CollectionPageSortValue) {
    void navigate({ search: (prev) => ({ ...prev, sort: newSort }) });
  }

  const setActiveCategory = (slug: string) => {
    if (slug === 'all') {
      return navigate({
        to: '/collection/all',
        search,
      })
    }

    navigate({
      to: "/collection/$slug",
      params: {
        slug,
      },
      search
    })
  }

  return (
    <main className="relative min-h-screen">
      <Header />
      <CollectionHero
        title="The Kiln & The Earth"
        subtitle="Ceramics shaped by sun, sea, and centuries of craft. From rustic everyday pieces to heirloom works of art."
        heroImage="/collection/all-hero.png"
        ctaLabel="MEET THE ARTISANS →"
        ctaHref="/"
      />
      <CategoryBar
        activeCategory={activeCategory}
        onCategoryChange={setActiveCategory}
        sort={sort}
        onSortChange={handleSortChange}
      />
      <div className="mx-auto max-w-7xl px-4 py-4">
        <Masonry columnWidth={320} gap={16}>
          {MOCK_PRODUCTS.map((product) => (
            <MasonryItem key={product.id}>
              <ProductCard product={{
                slug: product.id,
                name: product.name,
                price: product.price,
                image: product.image,
                variant: "standard",
              }} />
            </MasonryItem>
          ))}
        </Masonry>
      </div>
      <LoadingMoreIndicator />
    </main>
  );
}
