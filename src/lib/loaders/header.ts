import { createServerFn } from "@tanstack/react-start";
import { categories } from "#/db/schema";
import { withDb } from "#/db/with-db.server";
import { flattenArtisanImage, type RawArtisanImage } from "./artisans";
import { toCardImage } from "./images";

// ---------------------------------------------------------------------------
// Header data — single round-trip used by the root loader. The header is the
// only consumer; the shape stays minimal so it can be inlined cheaply in the
// SSR payload.
// ---------------------------------------------------------------------------

const HEADER_ARTISAN_LIMIT = 4;

export const getHeaderData = createServerFn({ method: "GET" }).handler(() =>
    withDb(async (db) => {
        const [categoryRows, artisanRows] = await Promise.all([
            db
                .select({
                    slug: categories.slug,
                    name: categories.name,
                    description: categories.description,
                })
                .from(categories)
                .orderBy(categories.name),
            db.query.artisans.findMany({
                columns: {
                    id: true,
                    slug: true,
                    name: true,
                    craft: true,
                    city: true,
                    countryName: true,
                },
                with: {
                    images: {
                        with: { asset: true },
                        where: { role: "portrait" },
                        limit: 1,
                    },
                },
                orderBy: { name: "asc" },
                limit: HEADER_ARTISAN_LIMIT,
            }),
        ]);

        return {
            categories: [
                {
                    slug: "all",
                    name: "All Pieces",
                    description: "Browse every collection",
                },
                ...categoryRows.map((c) => ({
                    slug: c.slug,
                    name: c.name,
                    description: c.description ?? "",
                })),
            ],
            artisans: artisanRows.map((a) => {
                const portrait = a.images?.[0]
                    ? flattenArtisanImage(
                          a.images[0] as unknown as RawArtisanImage,
                      )
                    : null;
                return {
                    slug: a.slug,
                    name: a.name,
                    craft: a.craft,
                    place: [a.city, a.countryName].filter(Boolean).join(", "),
                    portrait: toCardImage(portrait),
                };
            }),
        };
    }),
);

export type HeaderData = Awaited<ReturnType<typeof getHeaderData>>;
export type HeaderCategory = HeaderData["categories"][number];
export type HeaderArtisan = HeaderData["artisans"][number];
