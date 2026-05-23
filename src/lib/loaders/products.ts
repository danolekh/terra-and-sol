import { createServerFn } from "@tanstack/react-start";
import { eq, inArray } from "drizzle-orm";
import * as z from "zod";
import { products as productsTable } from "#/db/schema";
import { withDb, type Db } from "#/db/with-db.server";
import { attrsToRecord, pickImage } from "#/lib/variant-match";
import {
    flattenArtisanImage,
    type RawArtisanImage,
} from "./artisans";
import {
    flattenImage,
    imageWith,
    toCardImage,
    type ProductImage,
    type RawImage,
} from "./images";
import { buildPickers } from "./pickers";
import {
    loadProductRatingAggregate,
    loadProductReviews,
    reviewAggregateCTE,
    type RatingAggregate,
    type ReviewWithAuthor,
} from "./reviews";

export const getCategoryData = createServerFn({
    method: "GET",
}).inputValidator(
    z.object({
        slug: z.string()
    })
).handler(({ data }) =>
    withDb(async (db) => {
        // Special "all" slug: synthesize a virtual category that bundles
        // every product across every seeded category. Used by the home
        // page and /collection/all.
        if (data.slug === "all") {
            const products = await db.query.products.findMany({
                columns: {
                    id: true,
                    name: true,
                    slug: true,
                },
                limit: 16,
                with: {
                    frontVariant: {
                        with: {
                            attributes: {
                                columns: {
                                    attributeName: true,
                                    valueText: true,
                                    valueBoolean: true,
                                    valueNumeric: true,
                                },
                            },
                        },
                    },
                    images: {
                        with: imageWith,
                    },
                },
            });

            const ratings = await loadRatingsByProductId(
                db,
                products.map((p) => p.id),
            );
            const mapped = products.map((p) => {
                const images = p.images.map(flattenImage as (i: typeof p.images[number]) => ProductImage);
                const card = toCardImage(
                    pickImage(images, "hero", attrsToRecord(p.frontVariant.attributes)),
                );
                return {
                    id: p.id,
                    name: p.name,
                    slug: p.slug,
                    frontVariant: p.frontVariant,
                    variantId: p.frontVariant.id,
                    card,
                    rating: ratings.get(p.id) ?? null,
                };
            });

            return {
                id: "all",
                name: "All Pieces",
                slug: "all",
                products: mapped,
            };
        }

        const category = await db.query.categories.findFirst({
            where: { slug: data.slug },
            with: {
                products: {
                    columns: {
                        id: true,
                        name: true,
                        slug: true,
                    },
                    limit: 10,
                    with: {
                        frontVariant: {
                            with: {
                                attributes: {
                                    columns: {
                                        attributeName: true,
                                        valueText: true,
                                        valueBoolean: true,
                                        valueNumeric: true,
                                    },
                                },
                            },
                        },
                        images: {
                            with: imageWith,
                        },
                    },
                },
            },
        });

        if (!category) return null;

        const ratings = await loadRatingsByProductId(
            db,
            category.products.map((p) => p.id),
        );
        // Pick one hero per product on the server so the card payload is
        // exactly one image, not the whole image set.
        const products = category.products.map((p) => {
            const images = p.images.map(flattenImage as (i: typeof p.images[number]) => ProductImage);
            const card = toCardImage(
                pickImage(images, "hero", attrsToRecord(p.frontVariant.attributes)),
            );
            return {
                id: p.id,
                name: p.name,
                slug: p.slug,
                frontVariant: p.frontVariant,
                variantId: p.frontVariant.id,
                card,
                rating: ratings.get(p.id) ?? null,
            };
        });

        return { ...category, products };
    }),
);

export type ProductRating = { avg: number; count: number };

// Bulk-load (avg, count) for a set of product ids in one query. Used by all
// listing surfaces (collection, category, artisan profile). Products with
// no reviews are absent from the returned map; callers default to null.
export async function loadRatingsByProductId(
    db: Db,
    productIds: string[],
): Promise<Map<string, ProductRating>> {
    const out = new Map<string, ProductRating>();
    if (productIds.length === 0) return out;
    const cte = reviewAggregateCTE(db);
    const rows = await db
        .with(cte)
        .select({
            id: productsTable.id,
            avg: cte.avgRating,
            count: cte.reviewCount,
        })
        .from(productsTable)
        .innerJoin(cte, eq(cte.productId, productsTable.id))
        .where(inArray(productsTable.id, productIds));
    for (const row of rows) {
        if (row.count == null || Number(row.count) === 0) continue;
        out.set(row.id, {
            avg: Number(row.avg ?? 0),
            count: Number(row.count),
        });
    }
    return out;
}

export const getProductData = createServerFn({
    method: "GET",
}).inputValidator(
    z.object({
        slug: z.string()
    })
).handler(({ data }) =>
    withDb(async (db) => {
        const product = await db.query.products.findFirst({
            where: {
                slug: data.slug,
            },
            with: {
                frontVariant: {
                    with: {
                        attributes: {
                            columns: {
                                attributeName: true,
                                valueText: true,
                                valueBoolean: true,
                                valueNumeric: true,
                            },
                        },
                    },
                },
                variants: {
                    with: {
                        attributes: {
                            columns: {
                                attributeName: true,
                                valueText: true,
                                valueBoolean: true,
                                valueNumeric: true,
                            },
                        },
                    },
                    columns: {
                        id: true,
                        price: true,
                        sku: true,
                    },
                },
                category: {
                    columns: {
                        name: true,
                        slug: true,
                    },
                    with: {
                        attributes: {
                            columns: {
                                attributeName: true,
                                displayLabel: true,
                                dataType: true,
                                scope: true,
                                rendererKey: true,
                                displayOrder: true,
                            },
                        },
                    },
                },
                images: {
                    with: imageWith,
                },
                artisan: {
                    columns: {
                        id: true,
                        slug: true,
                        name: true,
                        craft: true,
                        countryName: true,
                        city: true,
                    },
                    with: {
                        images: {
                            with: { asset: true },
                            where: { role: "portrait" },
                            limit: 1,
                        },
                    },
                },
            },
        });

        if (!product) return null;

        const images: ProductImage[] = product.images.map((i) =>
            flattenImage(i as unknown as RawImage),
        );

        const pickers = buildPickers(product, images);

        // Flatten the artisan portrait into a CardImage so the PDP doesn't
        // need to know the asset shape. Null when there's no artisan or no
        // portrait yet.
        const artisanPortrait = product.artisan?.images?.[0]
            ? flattenArtisanImage(product.artisan.images[0] as unknown as RawArtisanImage)
            : null;
        const artisan = product.artisan
            ? {
                  id: product.artisan.id,
                  slug: product.artisan.slug,
                  name: product.artisan.name,
                  craft: product.artisan.craft,
                  countryName: product.artisan.countryName,
                  city: product.artisan.city,
                  portrait: toCardImage(artisanPortrait),
              }
            : null;

        const [ratingAggregate, reviewList] = await Promise.all([
            loadProductRatingAggregate(db, product.id),
            loadProductReviews(db, product.id),
        ]);

        return {
            ...product,
            images,
            pickers,
            artisan,
            ratingAggregate,
            reviews: reviewList,
        };
    }),
);

export type ProductPageData = NonNullable<
    Awaited<ReturnType<typeof getProductData>>
>;
export type { RatingAggregate, ReviewWithAuthor };
