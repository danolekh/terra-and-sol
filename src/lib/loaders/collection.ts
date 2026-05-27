import { createServerFn } from "@tanstack/react-start";
import {
  and as sqlAnd,
  asc as sqlAscFn,
  eq as sqlEq,
  sql,
} from "drizzle-orm";
import * as z from "zod";
import {
  products as productsTable,
  variants as variantsTable,
} from "#/db/schema";
import { withDb, type Db } from "#/db/with-db.server";
import { defaultSrc, imageSrcSet } from "#/lib/media";
import { attrsToRecord, matchesAll, pickImage } from "#/lib/variant-match";
import type { FilterDef } from "#/lib/filters/types";
import {
  buildFilterDefs,
  buildProductWhere,
  computeMatchedAttributes,
  resolveCategoryId,
  resolveFilters,
} from "#/lib/filters/server";
import { parseFiltersFromSearch } from "#/lib/filters/url";
import { computeFacetCounts } from "#/lib/filters/compute";
import {
  attachCounts,
  filterStateToSelections,
  loadFacetIndex,
} from "./facets";
import {
  flattenImage,
  imageWith,
  toCardImage,
  type ProductImage,
} from "./images";
import { loadRatingsByProductId } from "./products";
import { reviewAggregateCTE } from "./reviews";

// ---------------------------------------------------------------------------
// Collection page — filter-aware product listing.
// ---------------------------------------------------------------------------
//
// Like getCategoryData but takes a `search` dict (URL search params) and
// returns:
//   - defs[]  — sidebar filter config + facet counts derived from
//               categoryAttributes + attribute_values.
//   - products[] — filtered grid; each card carries matchedAttributes
//                  (the specific attribute values of the variant that
//                  satisfied any variant-scope filters), which the card
//                  forwards into the PDP link so the right variant is
//                  pre-selected on click.
// ---------------------------------------------------------------------------

const searchValueSchema = z.union([z.string(), z.array(z.string())]).optional();

const sortSchema = z
  .enum(["featured", "rating", "price-asc", "price-desc"])
  .optional()
  .default("featured");

function eqProductCategory(categoryId: string) {
  return sqlEq(productsTable.categoryId, categoryId);
}

// Per-product MIN(price) CTE, used for price sorting. Mirrors the
// `frontVariant` relation's "cheapest variant" semantics but expresses it
// as a single aggregate column suitable for ORDER BY.
function frontPriceCTE(db: Db) {
  return db.$with("front_price").as(
    db
      .select({
        productId: variantsTable.productId,
        minPrice: sql<number>`min(${variantsTable.price})`.as("min_price"),
      })
      .from(variantsTable)
      .groupBy(variantsTable.productId),
  );
}

export const getCollectionPageData = createServerFn({ method: "GET" })
  .inputValidator(
    z.object({
      slug: z.string(),
      search: z.record(z.string(), searchValueSchema).optional(),
      sort: sortSchema,
    }),
  )
  .handler(({ data }) =>
    withDb(async (db) => {
      const resolved = await resolveCategoryId(db, data.slug);
      if (resolved === null) return null;

      const categoryId = resolved === "all" ? null : resolved.id;
      const search = data.search ?? {};

      const defs: FilterDef[] = await buildFilterDefs(db, categoryId);
      const filters = await resolveFilters(db, defs, search);
      const whereClause = buildProductWhere(filters);

      // Stamp per-value facet counts onto the defs so the sidebar renders
      // counts and "+n" deltas. Only real categories carry a facet index;
      // the "all" pseudo-category falls back to the raw def list.
      let defsWithCounts: FilterDef[] = defs;
      let filteredCount: number | null = null;
      if (categoryId) {
        const facetPayload = await loadFacetIndex(db, categoryId);
        if (facetPayload) {
          const state = parseFiltersFromSearch(search, defs);
          const selections = filterStateToSelections(state);
          const counts = computeFacetCounts(facetPayload, selections);
          defsWithCounts = attachCounts(defs, counts, facetPayload, selections);
          filteredCount = counts.filteredCount;
        }
      }

      // Step 1: resolve the matching product id list. We use a thin select
      // (just ids) so the EXISTS-heavy query stays compact, then re-load
      // with relational queries to keep the existing card mapping logic.
      // Sort is applied here so the 48-row cap respects the user's order.
      const baseWhere = categoryId
        ? whereClause
          ? sqlAnd(eqProductCategory(categoryId), whereClause)
          : eqProductCategory(categoryId)
        : (whereClause ?? undefined);

      const sort = data.sort;
      let idRows: { id: string }[];
      if (sort === "rating") {
        const ratingCte = reviewAggregateCTE(db);
        idRows = await db
          .with(ratingCte)
          .select({ id: productsTable.id })
          .from(productsTable)
          .leftJoin(ratingCte, sqlEq(ratingCte.productId, productsTable.id))
          .where(baseWhere)
          .orderBy(
            sql`${ratingCte.avgRating} desc nulls last`,
            sql`${ratingCte.reviewCount} desc nulls last`,
            sqlAscFn(productsTable.id),
          )
          .limit(48);
      } else if (sort === "price-asc" || sort === "price-desc") {
        const priceCte = frontPriceCTE(db);
        const priceOrder =
          sort === "price-asc"
            ? sql`${priceCte.minPrice} asc nulls last`
            : sql`${priceCte.minPrice} desc nulls last`;
        idRows = await db
          .with(priceCte)
          .select({ id: productsTable.id })
          .from(productsTable)
          .leftJoin(priceCte, sqlEq(priceCte.productId, productsTable.id))
          .where(baseWhere)
          .orderBy(priceOrder, sqlAscFn(productsTable.id))
          .limit(48);
      } else {
        idRows = await db
          .select({ id: productsTable.id })
          .from(productsTable)
          .where(baseWhere)
          .limit(48);
      }

      const ids = idRows.map((r) => r.id);
      const rawProducts =
        ids.length === 0
          ? []
          : await db.query.products.findMany({
              columns: { id: true, name: true, slug: true },
              where: { id: { in: ids } },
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
                  columns: { id: true },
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
                  // We don't pass orderBy here; matchedAttributes already
                  // returns the *first* variant that satisfies the filter,
                  // and we find that same variant by attributes below.
                },
                images: { with: imageWith },
              },
            });

      // Re-order to match idRows (drizzle returns in db order, not query order).
      const byId = new Map(rawProducts.map((p) => [p.id, p]));
      const ordered = ids
        .map((id) => byId.get(id))
        .filter((p): p is (typeof rawProducts)[number] => Boolean(p));

      const ratings = await loadRatingsByProductId(
        db,
        ordered.map((p) => p.id),
      );
      const productCards = ordered.map((p) => {
        const matchedAttrs = computeMatchedAttributes(p, filters);
        const hasMatch = Object.keys(matchedAttrs).length > 0;
        // Use matched attrs for hero pick when present so the card shows the
        // variant that justified the filter match; fall back to frontVariant.
        const heroSelections = hasMatch
          ? matchedAttrs
          : attrsToRecord(p.frontVariant.attributes);
        const images = p.images.map(
          flattenImage as (i: (typeof p.images)[number]) => ProductImage,
        );
        const card = toCardImage(pickImage(images, "hero", heroSelections));
        // Quick-add target: the variant that justified the filter match
        // when filters are applied, otherwise the cheapest (front) variant.
        const matchedVariantId = hasMatch
          ? (p.variants.find((v) => matchesAll(v, matchedAttrs))?.id ??
            p.frontVariant.id)
          : p.frontVariant.id;
        return {
          id: p.id,
          name: p.name,
          slug: p.slug,
          frontVariant: p.frontVariant,
          variantId: matchedVariantId,
          card,
          matchedAttributes: matchedAttrs,
          rating: ratings.get(p.id) ?? null,
        };
      });

      // Collection-page hero (real categories only; "all" uses a static image).
      const heroRow = categoryId
        ? await db.query.categoryImages.findFirst({
            where: { categoryId, role: "hero" },
            with: { asset: true },
          })
        : null;
      const hero = heroRow
        ? {
            src: defaultSrc(heroRow.asset.storageKey, heroRow.asset.variants, 1920),
            srcSet: imageSrcSet(heroRow.asset.variants),
            alt: heroRow.asset.altText,
            blurDataUri: heroRow.asset.blurDataUri,
            width: heroRow.asset.width,
            height: heroRow.asset.height,
          }
        : null;

      const name = resolved === "all" ? "All Pieces" : resolved.name;
      const slug = resolved === "all" ? "all" : resolved.slug;
      const id = resolved === "all" ? "all" : resolved.id;
      return {
        id,
        name,
        slug,
        hero,
        products: productCards,
        defs: defsWithCounts,
        filteredCount,
      };
    }),
  );

export type CollectionPageData = NonNullable<
  Awaited<ReturnType<typeof getCollectionPageData>>
>;
export type CollectionPageProduct = CollectionPageData["products"][number];
