import { createServerFn } from "@tanstack/react-start";
import { desc, eq, sql } from "drizzle-orm";
import { reviews, users } from "#/db/schema";
import { withDb, type Db } from "#/db/with-db.server";
import { readSessionUserId } from "#/lib/auth/server";
import { submitReviewSchema } from "#/lib/validations/review";

export type RatingDistribution = Record<1 | 2 | 3 | 4 | 5, number>;

export type RatingAggregate = {
  avg: number;
  count: number;
  distribution: RatingDistribution;
};

export type ReviewWithAuthor = {
  id: string;
  rating: number;
  title: string;
  body: string;
  verified: boolean;
  createdAt: Date;
  author: { firstName: string; lastInitial: string };
};

export type SubmitReviewResult =
  | { ok: true; reviewId: string }
  | { ok: false; error: "unauthenticated" | "invalid" };

export const EMPTY_DISTRIBUTION: RatingDistribution = {
  1: 0,
  2: 0,
  3: 0,
  4: 0,
  5: 0,
};

export const EMPTY_AGGREGATE: RatingAggregate = {
  avg: 0,
  count: 0,
  distribution: { ...EMPTY_DISTRIBUTION },
};

// Per-product CTE producing avg + count for use in listing queries.
// Wrap with `.with(cte).leftJoin(cte, eq(cte.productId, products.id))` and
// treat null as zero (products with no reviews simply don't match the join).
export function reviewAggregateCTE(db: Db) {
  return db.$with("review_agg").as(
    db
      .select({
        productId: reviews.productId,
        avgRating: sql<number>`avg(${reviews.rating})`.as("avg_rating"),
        reviewCount: sql<number>`count(*)`.as("review_count"),
      })
      .from(reviews)
      .groupBy(reviews.productId),
  );
}

// Direct (no CTE) per-product aggregate query — convenient on PDP where we
// only need a single product's numbers.
export async function loadProductRatingAggregate(
  db: Db,
  productId: string,
): Promise<RatingAggregate> {
  const rows = await db
    .select({
      rating: reviews.rating,
      count: sql<number>`count(*)`,
    })
    .from(reviews)
    .where(eq(reviews.productId, productId))
    .groupBy(reviews.rating);

  if (rows.length === 0) return { ...EMPTY_AGGREGATE };

  const distribution: RatingDistribution = { ...EMPTY_DISTRIBUTION };
  let total = 0;
  let sumWeighted = 0;
  for (const row of rows) {
    const r = Number(row.rating) as 1 | 2 | 3 | 4 | 5;
    const c = Number(row.count);
    distribution[r] = c;
    total += c;
    sumWeighted += r * c;
  }
  return {
    avg: total === 0 ? 0 : sumWeighted / total,
    count: total,
    distribution,
  };
}

const REVIEW_LIST_LIMIT = 12;

export async function loadProductReviews(
  db: Db,
  productId: string,
): Promise<ReviewWithAuthor[]> {
  const rows = await db
    .select({
      id: reviews.id,
      rating: reviews.rating,
      title: reviews.title,
      body: reviews.body,
      verified: reviews.verified,
      createdAt: reviews.createdAt,
      firstName: users.firstName,
      lastName: users.lastName,
    })
    .from(reviews)
    .innerJoin(users, eq(users.id, reviews.userId))
    .where(eq(reviews.productId, productId))
    .orderBy(desc(reviews.createdAt))
    .limit(REVIEW_LIST_LIMIT);

  return rows.map((r) => ({
    id: r.id,
    rating: Number(r.rating),
    title: r.title,
    body: r.body,
    verified: r.verified,
    createdAt: r.createdAt,
    author: {
      firstName: r.firstName,
      lastInitial: r.lastName.charAt(0).toUpperCase(),
    },
  }));
}

export const submitReview = createServerFn({ method: "POST" })
  .inputValidator(submitReviewSchema)
  .handler(({ data }) =>
    withDb(async (db): Promise<SubmitReviewResult> => {
      const userId = await readSessionUserId(db);
      if (!userId) return { ok: false, error: "unauthenticated" };

      const [row] = await db
        .insert(reviews)
        .values({
          id: crypto.randomUUID(),
          productId: data.productId,
          userId,
          rating: data.rating,
          title: data.title,
          body: data.body,
          verified: false,
        })
        .onConflictDoUpdate({
          target: [reviews.productId, reviews.userId],
          set: {
            rating: data.rating,
            title: data.title,
            body: data.body,
            updatedAt: new Date(),
          },
        })
        .returning({ id: reviews.id });

      return { ok: true, reviewId: row.id };
    }),
  );
