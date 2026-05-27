import * as React from "react";
import {
  createFileRoute,
  getRouteApi,
  useNavigate,
  useRouterState,
} from "@tanstack/react-router";
import { CollectionListing } from "#/components/collection/collection-listing";
import { siteImages } from "#/lib/site-images.gen";
import { getCollectionPageData } from "#/lib/loaders";
import { seo, ogImage } from "#/lib/seo";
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
import {
  readNavigationOrigin,
  updateOriginScrollY,
  writeNavigationOrigin,
} from "#/lib/navigation-origin";

const CARD_SIZES_ATTR =
  "(max-width: 768px) 50vw, (max-width: 1280px) 33vw, 320px";

const rootApi = getRouteApi("__root__");

export const Route = createFileRoute("/collection/all")({
  validateSearch: collectionPageSearchSchema,
  loaderDeps: ({ search }) => ({ search }),
  loader: async ({ deps: { search } }) => {
    // Filter sidebar open/closed is read client-side from `document.cookie`
    // inside CollectionListing — see /collection/$slug for the rationale.
    const category = await getCollectionPageData({
      data: {
        slug: "all",
        search: filterSearch(search),
        sort: search.sort,
      },
    });
    return (
      category ?? {
        id: "all",
        name: "All Pieces",
        slug: "all",
        products: [],
        defs: [],
        filteredCount: null,
      }
    );
  },
  head: ({ loaderData }) => {
    const base = seo({
      title: loaderData?.name ?? "All Pieces",
      description:
        "Browse the full Terra & Sol collection — handmade Mediterranean ceramics from independent artisans, delivered with speed.",
      path: "/collection/all",
      image: ogImage("og-all"),
    });
    const first = loaderData?.products[0]?.card;
    const preload = first?.srcSet
      ? [
          {
            rel: "preload",
            as: "image",
            imagesrcset: first.srcSet,
            imagesizes: CARD_SIZES_ATTR,
            fetchpriority: "high",
          },
        ]
      : [];
    return { meta: base.meta, links: [...base.links, ...preload] };
  },
  component: CollectionAllPage,
});

function filterSearch(
  search: CollectionPageSearch,
): Record<string, string | string[] | undefined> {
  const out: Record<string, string | string[] | undefined> = {};
  for (const [key, value] of Object.entries(search)) {
    if (key === "sort") continue;
    if (value === undefined) continue;
    // TanStack Router auto-coerces `?k=true` to boolean. Normalize back to
    // the string form so downstream parsers stay simple.
    if (typeof value === "boolean") {
      out[key] = value ? "true" : "false";
    } else {
      out[key] = value as string | string[];
    }
  }
  return out;
}

function CollectionAllPage() {
  const category = Route.useLoaderData();
  const search = Route.useSearch();
  const navigate = useNavigate({ from: "/collection/all" });
  const { header: headerData } = rootApi.useLoaderData();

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

  const currentUrl = useRouterState({
    select: (s) => s.location.pathname + s.location.searchStr,
  });

  React.useLayoutEffect(() => {
    const prev = readNavigationOrigin();
    const matches = prev?.url === currentUrl;
    writeNavigationOrigin({
      kind: "collection",
      slug: "all",
      name: category.name,
      search: search as Record<string, string | string[] | boolean>,
      url: currentUrl,
      scrollY: matches ? prev!.scrollY : 0,
    });
    if (matches && prev!.scrollY > 0) {
      window.scrollTo({ top: prev!.scrollY, behavior: "auto" });
    }
  }, [currentUrl, category.name, search]);

  React.useEffect(() => {
    let raf = 0;
    const onScroll = () => {
      if (raf) return;
      raf = requestAnimationFrame(() => {
        updateOriginScrollY(window.scrollY);
        raf = 0;
      });
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      if (raf) cancelAnimationFrame(raf);
    };
  }, []);

  return (
    <CollectionListing
      activeSlug="all"
      hero={siteImages["all"]}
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
    />
  );
}
