/**
 * Refresh the persisted facet index for every category — or a single one
 * named on the command line. Useful when product/attribute data was
 * mutated outside the normal `db:seed:<category>` flow (e.g. a manual
 * `upsertProductAttributes` call against a running database) and the
 * sidebar counts drift out of sync with the actual product set.
 *
 * Usage:
 *   npm run db:refresh-facets             # all categories
 *   npm run db:refresh-facets -- bowls    # one slug
 */

import { config } from "dotenv";
import { eq } from "drizzle-orm";
import { createDb } from "./lib/d1-db";
import { categories } from "#/db/schema";
import {
  refreshAllFacetIndexes,
  refreshFacetIndex,
} from "#/lib/filters/refresh";

config({ path: [".env.local", ".env"] });

async function main() {
  const slug = process.argv[2];
  const { db, client } = createDb(process.env.DATABASE_URL!);
  await client.connect();
  try {
    if (slug) {
      const [cat] = await db
        .select({ id: categories.id, name: categories.name })
        .from(categories)
        .where(eq(categories.slug, slug))
        .limit(1);
      if (!cat) {
        console.error(`No category found with slug "${slug}".`);
        process.exitCode = 1;
        return;
      }
      const payload = await refreshFacetIndex(db, cat.id);
      console.log(
        `✓ ${cat.name} (${cat.id}) — ${payload.totalProducts} products, ${payload.attributes.length} attributes`,
      );
    } else {
      await refreshAllFacetIndexes(db);
      console.log("✓ refreshed facet indexes for all categories");
    }
  } finally {
    await client.end();
  }
}

main().catch((err) => {
  console.error("Refresh failed:", err);
  process.exitCode = 1;
});
