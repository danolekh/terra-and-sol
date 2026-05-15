import { createServerFn } from "@tanstack/react-start";
import * as z from "zod";
import { withDb } from "#/db/with-db";
import { mediaUrl } from "#/lib/media";
import {
  attrsToRecord,
  pickImage,
  type ImageRole,
} from "#/lib/variant-match";

const imageWith = {
  asset: true,
  filters: true,
} as const;

type RawImage = {
  id: string;
  role: ImageRole;
  position: number;
  asset: {
    storageKey: string;
    altText: string;
    blurhash: string | null;
    dominantColorHex: string | null;
    width: number;
    height: number;
  };
  filters: Array<{
    attributeName: string;
    valueText: string | null;
    valueNumeric: string | null;
    valueBoolean: boolean | null;
  }>;
};

export type CardImage = {
  url: string;
  alt: string;
  blurhash: string | null;
  dominantColorHex: string | null;
  width: number;
  height: number;
};

export type ProductImage = CardImage & {
  id: string;
  role: ImageRole;
  position: number;
  filters: Array<{
    attributeName: string;
    valueText: string | null;
    valueNumeric: string | null;
    valueBoolean: boolean | null;
  }>;
};

function flattenImage(img: RawImage): ProductImage {
  return {
    id: img.id,
    role: img.role,
    position: img.position,
    url: mediaUrl(img.asset.storageKey),
    alt: img.asset.altText,
    blurhash: img.asset.blurhash,
    dominantColorHex: img.asset.dominantColorHex,
    width: img.asset.width,
    height: img.asset.height,
    filters: img.filters,
  };
}

function toCardImage(img: ProductImage | null): CardImage | null {
  if (!img) return null;
  return {
    url: img.url,
    alt: img.alt,
    blurhash: img.blurhash,
    dominantColorHex: img.dominantColorHex,
    width: img.width,
    height: img.height,
  };
}

export const getCategoryData = createServerFn({
    method: "GET",
}).inputValidator(
    z.object({
        slug: z.string()
    })
).handler(({ data }) =>
    withDb(async (db) => {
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
                },
                images: {
                    with: imageWith,
                },
            },
        });

        if (!product) return null;

        const images: ProductImage[] = product.images.map((i) =>
            flattenImage(i as unknown as RawImage),
        );

        return {
            ...product,
            images,
        };
    }),
);
