import * as React from "react";
import {
  createFileRoute,
  getRouteApi,
  useNavigate,
} from "@tanstack/react-router";
import { CollectionListing } from "#/components/collection/collection-listing";
import { getCollectionPageData } from "#/lib/loaders";
import { getFiltersOpenCookie } from "#/lib/filters-cookie";
import {
  collectionPageSearchSchema,
  type CollectionPageSearch,
  type CollectionPageSortValue,
} from "#/lib/validations/collection";
import {
  parseFiltersFromSearch,
  applyFilterChange,
  serializeFilters,
  type FilterChange,
} from "#/lib/filters/url";

const CARD_SIZES_ATTR =
  "(max-width: 768px) 50vw, (max-width: 1280px) 33vw, 320px";

const rootApi = getRouteApi("__root__");

export const Route = createFileRoute("/collection/all")({
  validateSearch: collectionPageSearchSchema,
  loaderDeps: ({ search }) => ({ search }),
  loader: async ({ deps: { search } }) => {
    const [category, filtersOpenInitial] = await Promise.all([
      getCollectionPageData({
        data: { slug: "all", search: stripSort(search) },
      }),
      getFiltersOpenCookie(),
    ]);
    return {
      ...(category ?? {
        id: "all",
        name: "All Pieces",
        slug: "all",
        products: [],
        defs: [],
        filteredCount: null,
      }),
      filtersOpenInitial,
    };
  },
  head: ({ loaderData }) => {
    const first = loaderData?.products[0]?.card;
    if (!first?.srcSet) return {};
    return {
      links: [
        {
          rel: "preload",
          as: "image",
          imagesrcset: first.srcSet,
          imagesizes: CARD_SIZES_ATTR,
          fetchpriority: "high",
        },
      ],
    };
  },
  component: CollectionAllPage,
});

function stripSort(
  search: CollectionPageSearch,
): Record<string, string | string[] | undefined> {
  const out: Record<string, string | string[] | undefined> = {};
  for (const [key, value] of Object.entries(search)) {
    if (key === "sort") continue;
    if (value === undefined) continue;
    out[key] = value as string | string[];
  }
  return out;
}

function CollectionAllPage() {
  const category = Route.useLoaderData();
  const search = Route.useSearch();
  const navigate = useNavigate({ from: "/collection/all" });
  const headerData = rootApi.useLoaderData();

  const filters = React.useMemo(
    () => parseFiltersFromSearch(search, [...category.defs]),
    [search, category.defs],
  );

  const updateSearch = React.useCallback(
    (change: FilterChange) => {
      const next = applyFilterChange(filters, [...category.defs], change);
      const serialized = serializeFilters(next, [...category.defs]);
      void navigate({
        search: () => ({ sort: search.sort, ...serialized }),
        replace: true,
        resetScroll: false,
      });
    },
    [filters, category.defs, navigate, search.sort],
  );

  const handleSortChange = (s: CollectionPageSortValue) => {
    void navigate({
      search: (prev) => ({ ...prev, sort: s }),
      replace: true,
      resetScroll: false,
    });
  };

  const categories = React.useMemo(
    () =>
      headerData.categories.map((c) => ({
        slug: c.slug,
        title: c.name,
      })),
    [headerData.categories],
  );

  return (
    <CollectionListing
      activeSlug="all"
      categoryName={category.name}
      categories={categories}
      products={category.products}
      defs={category.defs}
      filters={filters}
      filteredCount={category.filteredCount ?? null}
      sort={search.sort}
      onSortChange={handleSortChange}
      onToggleText={(attr, value) =>
        updateSearch({ kind: "toggle-text", attributeName: attr, value })
      }
      onSetRange={(attr, min, max) =>
        updateSearch({ kind: "set-range", attributeName: attr, min, max })
      }
      onSetBoolean={(attr, value) =>
        updateSearch({ kind: "set-boolean", attributeName: attr, value })
      }
      onClearFilter={(attr) =>
        updateSearch({ kind: "clear", attributeName: attr })
      }
      onClearAll={() => updateSearch({ kind: "clear-all" })}
      initialFiltersOpen={category.filtersOpenInitial}
    />
  );
}
