import { createServerFn } from "@tanstack/react-start";
import { eq } from "drizzle-orm";
import * as z from "zod";
import type { AssetVariant } from "#/db/schema";
import { categories, categoryFacetIndexes } from "#/db/schema";
import { withDb } from "#/db/with-db";
import { defaultSrc, imageSrcSet } from "#/lib/media";
import {
  attrsToRecord,
  pickImage,
  type ImageRole,
} from "#/lib/variant-match";
import {
  computeFacetCounts,
  filteredProductIds,
} from "#/lib/filters/compute";
import type { FacetCounts, FilterSelections } from "#/lib/filters/types";

// The `src` attribute we bake at the loader. The browser actually picks
// from `srcset`/`sizes`; this is just the fallback + preload anchor.
const DEFAULT_PREFERRED_WIDTH = 720;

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
    blurDataUri: string | null;
    dominantColorHex: string | null;
    variants: AssetVariant[];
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
  src: string;
  srcSet: string;
  alt: string;
  blurDataUri: string | null;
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
  const { storageKey, variants } = img.asset;
  return {
    id: img.id,
    role: img.role,
    position: img.position,
    src: defaultSrc(storageKey, variants, DEFAULT_PREFERRED_WIDTH),
    srcSet: imageSrcSet(variants),
    alt: img.asset.altText,
    blurDataUri: img.asset.blurDataUri,
    dominantColorHex: img.asset.dominantColorHex,
    width: img.asset.width,
    height: img.asset.height,
    filters: img.filters,
  };
}

function toCardImage(img: ProductImage | null): CardImage | null {
  if (!img) return null;
  return {
    src: img.src,
    srcSet: img.srcSet,
    alt: img.alt,
    blurDataUri: img.blurDataUri,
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

export type CategoryFacetsResult = {
  filteredCount: number;
  facets: FacetCounts["facets"];
  filteredProductIds: string[];
};

export const getCategoryFacets = createServerFn({
  method: "GET",
})
  .inputValidator(
    z.object({
      slug: z.string(),
      selections: z.record(z.string(), z.array(z.string())).default({}),
    }),
  )
  .handler(({ data }) =>
    withDb(async (db): Promise<CategoryFacetsResult | null> => {
      const [cat] = await db
        .select({ id: categories.id })
        .from(categories)
        .where(eq(categories.slug, data.slug))
        .limit(1);
      if (!cat) return null;

      const [row] = await db
        .select({ payload: categoryFacetIndexes.payload })
        .from(categoryFacetIndexes)
        .where(eq(categoryFacetIndexes.categoryId, cat.id))
        .limit(1);
      if (!row) return null;

      const selections: FilterSelections = data.selections;
      const counts = computeFacetCounts(row.payload, selections);
      return {
        filteredCount: counts.filteredCount,
        facets: counts.facets,
        filteredProductIds: filteredProductIds(row.payload, selections),
      };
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
