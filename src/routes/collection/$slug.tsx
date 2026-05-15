import { CategoryBar } from '#/components/collection/category-bar';
import { CollectionHero } from '#/components/collection/hero';
import { ProductCard } from '#/components/collection/product-card';
import { Header } from '#/components/header';
import { Masonry, MasonryItem } from '#/components/ui/masonry';
import { getCategoryData } from '#/lib/loaders';
import { collectionPageSearchSchema, type CollectionPageSortValue } from '#/lib/validations/collection';
import { createFileRoute, notFound } from '@tanstack/react-router'

const CARD_SIZES_ATTR = "(max-width: 768px) 50vw, (max-width: 1280px) 33vw, 320px";

export const Route = createFileRoute('/collection/$slug')({
    component: RouteComponent,
    validateSearch: collectionPageSearchSchema,
    loader: async ({ params }) => {
        const category = await getCategoryData({
            data: { slug: params.slug }
        });

        if (!category) {
            throw notFound();
        }

        return category;
    },
    head: ({ loaderData }) => {
        // Preload only the first product's hero — the above-the-fold LCP
        // candidate. Subsequent cards are lazy-loaded.
        const first = loaderData?.products[0]?.card;
        if (!first?.srcSet) return {};
        return {
            links: [
                {
                    rel: "preload",
                    as: "image",
                    imagesrcset: first.srcSet,
                    imagesizes: CARD_SIZES_ATTR,
                    fetchpriority: "high",
                },
            ],
        };
    },
})

function RouteComponent() {
    const search = Route.useSearch();
    const category = Route.useLoaderData()
    const params = Route.useParams()
    const navigate = Route.useNavigate()

    const handleSortChange = (newSort: CollectionPageSortValue) => {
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
            to: '/collection/$slug',
            params: {
                slug,
            },
            search,
        })
    }

    return <main className="relative min-h-screen">
        <Header />
        <CollectionHero
            title={category.name}
            subtitle="Ceramics shaped by sun, sea, and centuries of craft. From rustic everyday pieces to heirloom works of art."
            heroImage="/collection/all-hero.png"
            ctaLabel="MEET THE ARTISANS →"
            ctaHref="/"
        />
        <CategoryBar
            activeCategory={params.slug}
            onCategoryChange={setActiveCategory}
            sort={search.sort}
            onSortChange={handleSortChange}
        />
        <div className="mx-auto max-w-7xl px-4 py-4">
            <Masonry columnWidth={320} gap={16}>
                {category.products.map((product) => (
                    <MasonryItem key={product.id}>
                        <ProductCard product={{
                            slug: product.slug,
                            name: product.name,
                            price: product.frontVariant.price,
                            image: product.card?.src,
                            srcSet: product.card?.srcSet,
                            width: product.card?.width,
                            height: product.card?.height,
                            altText: product.card?.alt,
                            blurDataUri: product.card?.blurDataUri,
                            dominantColorHex: product.card?.dominantColorHex,
                            variant: "standard",
                        }} />
                    </MasonryItem>
                ))}
            </Masonry>
        </div>
        {/* <LoadingMoreIndicator /> */}
    </main>
}
