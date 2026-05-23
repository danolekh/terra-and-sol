import { createServerFn } from "@tanstack/react-start";
import { and, eq } from "drizzle-orm";
import * as z from "zod";
import { favorites } from "#/db/schema";
import { withDb, type Db } from "#/db/with-db.server";
import { readSessionUserId } from "#/lib/auth/server";
import {
  flattenImage,
  imageWith,
  toCardImage,
  type CardImage,
  type ProductImage,
  type RawImage,
} from "#/lib/loaders/images";
import { attrsToRecord, pickImage } from "#/lib/variant-match";
import { loadRatingsByProductId } from "#/lib/loaders/products";

export type FavoriteCard = {
  productId: string;
  productSlug: string;
  productName: string;
  variantId: string;
  /** Front variant SKU — routes the card's product Link to the per-SKU PDP. */
  sku: string;
  price: string;
  image: CardImage | null;
  rating: { avg: number; count: number } | null;
  favoritedAt: string;
};

async function loadFavoriteCards(
  db: Db,
  userId: string,
): Promise<FavoriteCard[]> {
  const rows = await db.query.favorites.findMany({
    where: { userId },
    with: {
      product: {
        columns: { id: true, name: true, slug: true },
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
          images: { with: imageWith },
        },
      },
    },
  });

  const sorted = [...rows].sort(
    (a, b) => b.createdAt.getTime() - a.createdAt.getTime(),
  );

  const ratings = await loadRatingsByProductId(
    db,
    sorted.map((r) => r.product.id),
  );

  return sorted.map((row) => {
    const product = row.product;
    const images: ProductImage[] = product.images.map((i) =>
      flattenImage(i as unknown as RawImage),
    );
    const hero = pickImage(
      images,
      "hero",
      attrsToRecord(product.frontVariant.attributes),
    );
    return {
      productId: product.id,
      productSlug: product.slug,
      productName: product.name,
      variantId: product.frontVariant.id,
      sku: product.frontVariant.sku,
      price: product.frontVariant.price,
      image: toCardImage(hero),
      rating: ratings.get(product.id) ?? null,
      favoritedAt: row.createdAt.toISOString(),
    };
  });
}

// Light id-only listing used by the root loader to hydrate the client
// favorites store. No joins — fastest possible round trip.
export const getFavoriteIds = createServerFn({ method: "GET" }).handler(() =>
  withDb(async (db): Promise<string[]> => {
    const userId = await readSessionUserId(db);
    if (!userId) return [];
    const rows = await db
      .select({ productId: favorites.productId })
      .from(favorites)
      .where(eq(favorites.userId, userId));
    return rows.map((r) => r.productId);
  }),
);

// Full listing for the /account/favourites page.
export const getFavorites = createServerFn({ method: "GET" }).handler(() =>
  withDb(async (db): Promise<FavoriteCard[]> => {
    const userId = await readSessionUserId(db);
    if (!userId) return [];
    return loadFavoriteCards(db, userId);
  }),
);

const productIdSchema = z.object({ productId: z.string().uuid() });

export const addFavorite = createServerFn({ method: "POST" })
  .inputValidator(productIdSchema)
  .handler(({ data }) =>
    withDb(async (db) => {
      const userId = await readSessionUserId(db);
      if (!userId) return { ok: false as const, error: "unauthenticated" };
      await db
        .insert(favorites)
        .values({
          id: crypto.randomUUID(),
          userId,
          productId: data.productId,
        })
        .onConflictDoNothing({
          target: [favorites.userId, favorites.productId],
        });
      return { ok: true as const };
    }),
  );

export const removeFavorite = createServerFn({ method: "POST" })
  .inputValidator(productIdSchema)
  .handler(({ data }) =>
    withDb(async (db) => {
      const userId = await readSessionUserId(db);
      if (!userId) return { ok: false as const, error: "unauthenticated" };
      await db
        .delete(favorites)
        .where(
          and(
            eq(favorites.userId, userId),
            eq(favorites.productId, data.productId),
          ),
        );
      return { ok: true as const };
    }),
  );

// Called once on sign-in / sign-up to migrate the visitor's localStorage
// wishlist into their account. Bulk-insert with conflict-skip so repeated
// calls (e.g. a refresh during the merge) are harmless.
export const claimFavorites = createServerFn({ method: "POST" })
  .inputValidator(z.object({ productIds: z.array(z.string().uuid()).max(500) }))
  .handler(({ data }) =>
    withDb(async (db) => {
      const userId = await readSessionUserId(db);
      if (!userId) return { ok: false as const, error: "unauthenticated" };
      if (data.productIds.length === 0) return { ok: true as const, added: 0 };
      const values = data.productIds.map((productId) => ({
        id: crypto.randomUUID(),
        userId,
        productId,
      }));
      const inserted = await db
        .insert(favorites)
        .values(values)
        .onConflictDoNothing({
          target: [favorites.userId, favorites.productId],
        })
        .returning({ id: favorites.id });
      return { ok: true as const, added: inserted.length };
    }),
  );
