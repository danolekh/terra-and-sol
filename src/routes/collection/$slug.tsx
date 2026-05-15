import { CategoryBar } from '#/components/collection/category-bar';
import { CollectionHero } from '#/components/collection/hero';
import { ProductCard } from '#/components/collection/product-card';
import { Header } from '#/components/header';
import { Masonry, MasonryItem } from '#/components/ui/masonry';
import { getCategoryData } from '#/lib/loaders';
import { collectionPageSearchSchema, type CollectionPageSortValue } from '#/lib/validations/collection';
import { createFileRoute, notFound } from '@tanstack/react-router'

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
                            image: product.card?.url,
                            altText: product.card?.alt,
                            blurhash: product.card?.blurhash,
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
