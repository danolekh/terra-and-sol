import * as React from "react";
import {
  Breadcrumb,
  BreadcrumbList,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbSeparator,
  BreadcrumbPage,
} from "#/components/ui/breadcrumb";
import { AzulejoTileBackground } from "#/components/ui/azulejo-strip";
import {
  CategoryChips,
  type CategoryChip,
} from "#/components/collection/category-bar";
import { FilterPanel } from "#/components/collection/filter-panel";
import { SortSelect } from "#/components/collection/sort-select";
import {
  DensityToggle,
  type Density,
} from "#/components/collection/density-toggle";
import { ProductCard } from "#/components/collection/product-card";
import { Button } from "#/components/ui/button";
import { ScrollArea } from "#/components/ui/scroll-area";
import { cn } from "#/lib/utils";
import { writeFiltersOpenCookieClient } from "#/lib/filters-cookie";
import type { CollectionPageSortValue } from "#/lib/validations/collection";
import type { FilterDef, FilterState } from "#/lib/filters/types";
import {
  activeFilterPills,
  countActiveFilters,
} from "#/lib/filters/url";

type CardData = {
  src: string;
  srcSet: string;
  alt: string;
  blurDataUri: string | null;
  dominantColorHex: string | null;
  width: number;
  height: number;
};

export type CollectionProduct = {
  id: string;
  name: string;
  slug: string;
  frontVariant: { price: string };
  card: CardData | null;
  matchedAttributes?: Record<string, string>;
};

export type CollectionListingProps = {
  activeSlug: string;
  categoryName: string;
  categories: readonly CategoryChip[];
  products: readonly CollectionProduct[];
  defs: readonly FilterDef[];
  filters: FilterState;
  /**
   * Total products matching the current filter set (from the facet index).
   * May exceed `products.length` because the grid query caps at 48. `null`
   * for the "all" pseudo-category, which has no facet index in v1.
   */
  filteredCount: number | null;
  sort: CollectionPageSortValue;
  onSortChange: (s: CollectionPageSortValue) => void;
  onToggleText: (attributeName: string, value: string) => void;
  onSetRange: (
    attributeName: string,
    min: number | null,
    max: number | null,
  ) => void;
  onSetBoolean: (attributeName: string, value: boolean) => void;
  onClearAll: () => void;
  onClearFilter: (attributeName: string) => void;
  initialFiltersOpen: boolean;
};

export function CollectionListing({
  activeSlug,
  categoryName,
  categories,
  products,
  defs,
  filters,
  filteredCount,
  sort,
  onSortChange,
  onToggleText,
  onSetRange,
  onSetBoolean,
  onClearAll,
  onClearFilter,
  initialFiltersOpen,
}: CollectionListingProps) {
  const [filtersOpen, setFiltersOpenState] = React.useState(initialFiltersOpen);
  const setFiltersOpen = React.useCallback((next: boolean) => {
    setFiltersOpenState(next);
    writeFiltersOpenCookieClient(next);
  }, []);
  const [density, setDensity] = React.useState<Density>("comfortable");
  const activeCount = countActiveFilters(filters);
  const pills = React.useMemo(
    () => activeFilterPills(filters, [...defs]),
    [filters, defs],
  );

  const cols = density === "compact" ? 4 : density === "comfortable" ? 3 : 2;

  return (
    <main className="min-h-screen bg-cream-page">
      <div className="mx-auto max-w-[1440px] px-14 pt-5 max-md:px-6">
        <Breadcrumb>
          <BreadcrumbList>
            <BreadcrumbItem>
              <BreadcrumbLink to="/">Home</BreadcrumbLink>
            </BreadcrumbItem>
            <BreadcrumbSeparator />
            <BreadcrumbItem>
              <BreadcrumbLink
                to="/collection/$slug"
                params={{ slug: "all" }}
                search={{ sort: "featured" }}
              >
                Shop
              </BreadcrumbLink>
            </BreadcrumbItem>
            <BreadcrumbSeparator />
            <BreadcrumbItem>
              <BreadcrumbPage>{categoryName}</BreadcrumbPage>
            </BreadcrumbItem>
          </BreadcrumbList>
        </Breadcrumb>
      </div>

      <section className="mx-auto max-w-[1440px] px-14 pt-8 pb-12 max-md:px-6">
        <div className="grid grid-cols-[1.3fr_1fr] gap-12 items-end max-lg:grid-cols-1 max-lg:gap-8">
          <div>
            <div className="eyebrow mb-3.5">
              Collection · {products.length} Pieces
            </div>
            <h1 className="font-display text-navy text-[80px] tracking-[-0.025em] leading-[0.98] mb-3.5 max-lg:text-[56px] max-md:text-[40px]">
              {categoryName}
            </h1>
            <p className="font-display text-[16px] text-ink-soft max-w-[540px] leading-relaxed">
              Hand-thrown, hand-painted vessels from across the Mediterranean.
              Every piece carries a kiln-stamp and the signature of its maker.
            </p>
          </div>
          <div className="relative aspect-[3/2] overflow-hidden bg-cream-warm">
            <AzulejoTileBackground opacity={0.12} size={140} />
            <div className="absolute inset-0 flex items-center justify-center text-[10px] tracking-[0.16em] uppercase text-ink-soft/70">
              Collection hero
            </div>
            <div className="absolute top-4 left-4 bg-paper/95 px-3 py-1.5 text-[10px] tracking-[0.16em] uppercase font-bold text-navy">
              Spring · 2026
            </div>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-[1440px] px-14 pb-6 max-md:px-6">
        <CategoryChips
          activeSlug={activeSlug}
          categories={categories}
          sort={sort}
        />
      </section>

      <section className="mx-auto max-w-[1440px] px-14 pb-24 max-md:px-6">
        <div className="relative">
          <div className="sticky top-0 z-20 bg-cream-page/95 backdrop-blur border-y border-line">
            <div className="flex items-center justify-between gap-4 py-5 max-md:flex-wrap">
              <div className="flex items-center gap-4">
                <button
                  type="button"
                  onClick={() => setFiltersOpen(!filtersOpen)}
                  aria-pressed={filtersOpen}
                  className={cn(
                    "inline-flex items-center gap-2.5 px-4.5 py-2.5 border border-navy text-[11px] tracking-[0.16em] uppercase font-bold cursor-pointer transition-colors",
                    filtersOpen
                      ? "bg-navy text-cream"
                      : "bg-transparent text-navy hover:bg-navy hover:text-cream",
                  )}
                >
                  <FilterIcon /> Filters
                  {activeCount > 0 && (
                    <span className="bg-terra text-[#FFF7E8] rounded-full px-1.5 text-[10px]">
                      {activeCount}
                    </span>
                  )}
                </button>
                <span className="mono">
                  {filteredCount !== null && filteredCount > products.length
                    ? `${products.length} of ${filteredCount} pieces`
                    : `${filteredCount ?? products.length} pieces`}
                </span>
              </div>
              <div className="flex items-center gap-4">
                <DensityToggle value={density} onChange={setDensity} />
                <span className="w-px h-4 bg-line" aria-hidden />
                <SortSelect value={sort} onChange={onSortChange} />
              </div>
            </div>
          </div>

          <div
            className={cn(
              "grid gap-12 pt-7 max-md:gap-6",
              filtersOpen
                ? "grid-cols-[240px_1fr] max-md:grid-cols-1"
                : "grid-cols-1",
            )}
          >
            {filtersOpen && (
              <aside className="sticky top-[88px] self-start max-md:relative max-md:top-0">
                <ScrollArea className="h-[calc(100vh-104px)] max-md:h-auto">
                  <FilterPanel
                    defs={[...defs]}
                    state={filters}
                    pills={pills}
                    onToggleText={onToggleText}
                    onSetRange={onSetRange}
                    onSetBoolean={onSetBoolean}
                    onClearFilter={onClearFilter}
                    onClearAll={onClearAll}
                  />
                </ScrollArea>
              </aside>
            )}

            <div>
              {products.length === 0 ? (
                <EmptyState onClear={onClearAll} />
              ) : (
                <div
                  className={cn(
                    "grid",
                    cols === 4 &&
                      "grid-cols-4 max-lg:grid-cols-3 max-md:grid-cols-2 gap-4",
                    cols === 3 &&
                      "grid-cols-3 max-lg:grid-cols-2 max-md:grid-cols-1 gap-6",
                    cols === 2 && "grid-cols-2 max-md:grid-cols-1 gap-10",
                  )}
                  style={{
                    rowGap: cols === 4 ? "2.5rem" : cols === 3 ? "3.5rem" : "5rem",
                  }}
                >
                  {products.map((p) => (
                    <ProductCard
                      key={p.id}
                      product={{
                        id: p.id,
                        slug: p.slug,
                        name: p.name,
                        price: p.frontVariant.price,
                        image: p.card?.src,
                        srcSet: p.card?.srcSet,
                        width: p.card?.width,
                        height: p.card?.height,
                        altText: p.card?.alt,
                        blurDataUri: p.card?.blurDataUri,
                        dominantColorHex: p.card?.dominantColorHex,
                        matchedAttributes: p.matchedAttributes,
                      }}
                    />
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      </section>
    </main>
  );
}

function FilterIcon() {
  return (
    <svg
      width="14"
      height="14"
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.4"
      strokeLinecap="round"
      aria-hidden
    >
      <line x1="2" y1="4" x2="14" y2="4" />
      <circle cx="6" cy="4" r="1.6" fill="currentColor" />
      <line x1="2" y1="8" x2="14" y2="8" />
      <circle cx="11" cy="8" r="1.6" fill="currentColor" />
      <line x1="2" y1="12" x2="14" y2="12" />
      <circle cx="4" cy="12" r="1.6" fill="currentColor" />
    </svg>
  );
}

function EmptyState({ onClear }: { onClear: () => void }) {
  return (
    <div className="py-24 text-center">
      <div className="relative w-20 h-20 mx-auto mb-5 opacity-70 overflow-hidden">
        <AzulejoTileBackground opacity={1} size={80} />
      </div>
      <h3 className="font-display text-3xl text-navy mb-2">
        No pieces match those filters.
      </h3>
      <p className="text-[14px] text-ink-soft mb-6">
        Loosen a constraint and we&apos;ll find you something.
      </p>
      <Button variant="outline" onClick={onClear}>
        Clear filters
      </Button>
    </div>
  );
}
