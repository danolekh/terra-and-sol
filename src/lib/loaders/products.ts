import { createServerFn } from "@tanstack/react-start";
import * as z from "zod";
import { withDb } from "#/db/with-db";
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
                    card,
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
                card,
            };
        });

        return { ...category, products };
    }),
);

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

        return {
            ...product,
            images,
            pickers,
            artisan,
        };
    }),
);
