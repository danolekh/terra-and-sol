import { sql } from "drizzle-orm";
import { categories, categoryFacetIndexes } from "#/db/schema";
import { buildFacetIndex, type Db } from "./build";
import type { FacetIndexPayload } from "./types";

export async function refreshFacetIndex(
  db: Db,
  categoryId: string,
): Promise<FacetIndexPayload> {
  const payload = await buildFacetIndex(db, categoryId);
  await db
    .insert(categoryFacetIndexes)
    .values({
      categoryId,
      payload,
      productCount: payload.totalProducts,
      updatedAt: new Date(),
    })
    .onConflictDoUpdate({
      target: categoryFacetIndexes.categoryId,
      set: {
        payload,
        productCount: payload.totalProducts,
        updatedAt: sql`NOW()`,
      },
    });
  return payload;
}

export async function refreshAllFacetIndexes(db: Db): Promise<void> {
  const rows = await db.select({ id: categories.id }).from(categories);
  for (const r of rows) {
    await refreshFacetIndex(db, r.id);
  }
}
