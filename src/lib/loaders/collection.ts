import { createServerFn } from "@tanstack/react-start";
import { and as sqlAnd, eq as sqlEq } from "drizzle-orm";
import * as z from "zod";
import { products as productsTable } from "#/db/schema";
import { withDb } from "#/db/with-db";
import { attrsToRecord, pickImage } from "#/lib/variant-match";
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

function eqProductCategory(categoryId: string) {
  return sqlEq(productsTable.categoryId, categoryId);
}

export const getCollectionPageData = createServerFn({ method: "GET" })
  .inputValidator(
    z.object({
      slug: z.string(),
      search: z.record(z.string(), searchValueSchema).optional(),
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
      const idRows = await db
        .select({ id: productsTable.id })
        .from(productsTable)
        .where(
          categoryId
            ? whereClause
              ? sqlAnd(eqProductCategory(categoryId), whereClause)
              : eqProductCategory(categoryId)
            : (whereClause ?? undefined),
        )
        .limit(48);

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
                },
                images: { with: imageWith },
              },
            });

      // Re-order to match idRows (drizzle returns in db order, not query order).
      const byId = new Map(rawProducts.map((p) => [p.id, p]));
      const ordered = ids
        .map((id) => byId.get(id))
        .filter((p): p is (typeof rawProducts)[number] => Boolean(p));

      const productCards = ordered.map((p) => {
        const matchedAttrs = computeMatchedAttributes(p, filters);
        // Use matched attrs for hero pick when present so the card shows the
        // variant that justified the filter match; fall back to frontVariant.
        const heroSelections =
          Object.keys(matchedAttrs).length > 0
            ? matchedAttrs
            : attrsToRecord(p.frontVariant.attributes);
        const images = p.images.map(
          flattenImage as (i: (typeof p.images)[number]) => ProductImage,
        );
        const card = toCardImage(pickImage(images, "hero", heroSelections));
        return {
          id: p.id,
          name: p.name,
          slug: p.slug,
          frontVariant: p.frontVariant,
          card,
          matchedAttributes: matchedAttrs,
        };
      });

      const name = resolved === "all" ? "All Pieces" : resolved.name;
      const slug = resolved === "all" ? "all" : resolved.slug;
      const id = resolved === "all" ? "all" : resolved.id;
      return {
        id,
        name,
        slug,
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
