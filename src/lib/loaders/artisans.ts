import { createServerFn } from "@tanstack/react-start";
import * as z from "zod";
import type { AssetVariant } from "#/db/schema";
import { withDb } from "#/db/with-db.server";
import { defaultSrc, imageSrcSet } from "#/lib/media";
import { attrsToRecord, pickImage, type ImageRole } from "#/lib/variant-match";
import {
  flattenImage,
  imageWith,
  toCardImage,
  type CardImage,
  type ProductImage,
} from "./images";
import { loadRatingsByProductId } from "./products";

const DEFAULT_PREFERRED_WIDTH = 720;

export type RawArtisanImage = {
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
        caption: string | null;
    };
};

export type ArtisanImage = CardImage & {
    id: string;
    role: ImageRole;
    position: number;
    caption: string | null;
};

export function flattenArtisanImage(img: RawArtisanImage): ArtisanImage {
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
        caption: img.asset.caption,
    };
}

export function pickArtisanImage(
    images: ArtisanImage[],
    role: ImageRole,
): ArtisanImage | null {
    return (
        images
            .filter((i) => i.role === role)
            .sort((a, b) => a.position - b.position)[0] ?? null
    );
}

export const getArtisanList = createServerFn({ method: "GET" }).handler(() =>
    withDb(async (db) => {
        const rows = await db.query.artisans.findMany({
            columns: {
                id: true,
                slug: true,
                name: true,
                craft: true,
                city: true,
                countryName: true,
                bio: true,
            },
            with: {
                images: {
                    with: { asset: true },
                    where: { role: "portrait" },
                    limit: 1,
                },
            },
        });

        return rows.map((a) => {
            const portrait = a.images?.[0]
                ? flattenArtisanImage(a.images[0] as unknown as RawArtisanImage)
                : null;
            return {
                id: a.id,
                slug: a.slug,
                name: a.name,
                craft: a.craft,
                city: a.city,
                countryName: a.countryName,
                bio: a.bio,
                portrait: toCardImage(portrait),
            };
        });
    }),
);

export const getArtisanData = createServerFn({ method: "GET" })
    .inputValidator(z.object({ slug: z.string() }))
    .handler(({ data }) =>
        withDb(async (db) => {
            const artisan = await db.query.artisans.findFirst({
                where: { slug: data.slug },
                with: {
                    hours: true,
                    qa: true,
                    images: {
                        with: { asset: true },
                    },
                    products: {
                        columns: {
                            id: true,
                            name: true,
                            slug: true,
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
                            images: {
                                with: imageWith,
                            },
                        },
                    },
                },
            });

            if (!artisan) return null;

            const images: ArtisanImage[] = artisan.images.map((i) =>
                flattenArtisanImage(i as unknown as RawArtisanImage),
            );

            // Bucket images by role for cheap render-side lookups.
            const imagesByRole = {
                portrait: pickArtisanImage(images, "portrait"),
                studio: pickArtisanImage(images, "studio"),
                process: images
                    .filter((i) => i.role === "process")
                    .sort((a, b) => a.position - b.position),
                gallery: images
                    .filter((i) => i.role === "gallery")
                    .sort((a, b) => a.position - b.position),
            };

            const hours = [...artisan.hours].sort(
                (a, b) => a.dayOfWeek - b.dayOfWeek,
            );
            const qa = [...artisan.qa].sort((a, b) => a.position - b.position);

            const ratings = await loadRatingsByProductId(
                db,
                artisan.products.map((p) => p.id),
            );
            const products = artisan.products.map((p) => {
                const pImages = p.images.map(
                    flattenImage as (i: (typeof p.images)[number]) => ProductImage,
                );
                const card = toCardImage(
                    pickImage(
                        pImages,
                        "hero",
                        attrsToRecord(p.frontVariant.attributes),
                    ),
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
                ...artisan,
                images,
                imagesByRole,
                hours,
                qa,
                products,
            };
        }),
    );
