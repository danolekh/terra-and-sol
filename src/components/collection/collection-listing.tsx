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
import { FilterDrawer } from "#/components/collection/filter-drawer";
import { SortSelect } from "#/components/collection/sort-select";
import {
  DensityToggle,
  type Density,
} from "#/components/collection/density-toggle";
import { ProductCard } from "#/components/collection/product-card";
import { Button } from "#/components/ui/button";
import { ScrollArea } from "#/components/ui/scroll-area";
import { cn } from "#/lib/utils";
import {
  readFiltersOpenCookieClient,
  writeFiltersOpenCookieClient,
} from "#/lib/filters-cookie";
import { useViewport } from "#/lib/hooks/use-viewport";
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
  frontVariant: { price: string; sku: string };
  /**
   * The variant the quick-add button should target. When a variant-scope
   * filter is active, this is the variant that satisfied it; otherwise
   * it's the cheapest (front) variant.
   */
  variantId: string;
  card: CardData | null;
  matchedAttributes?: Record<string, string>;
  rating?: { avg: number; count: number } | null;
};

export type CollectionListingProps = {
  activeSlug: string;
  categoryName: string;
  /** Editorial hero shown beside the title. Falls back to the tile placeholder. */
  hero?: {
    src: string;
    srcSet?: string;
    blurDataUri?: string | null;
    alt: string;
  } | null;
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
};

export function CollectionListing({
  activeSlug,
  categoryName,
  hero,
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
}: CollectionListingProps) {
  const viewport = useViewport();
  const isDesktop = viewport === "desktop";
  // Initial render is always closed so SSR (or a prerendered HTML) and
  // the first client render agree — no hydration mismatch. On mount we
  // read the persisted cookie and flip open if the user previously left
  // it that way. The brief flicker is the cost of keeping the loader
  // response cookie-independent so it can be edge-cached.
  const [filtersOpen, setFiltersOpenState] = React.useState(false);
  React.useEffect(() => {
    if (isDesktop && readFiltersOpenCookieClient()) setFiltersOpenState(true);
  }, [isDesktop]);
  const setFiltersOpen = React.useCallback(
    (next: boolean) => {
      setFiltersOpenState(next);
      // The cookie persists the inline desktop sidebar; phones/tablets
      // re-open the drawer on demand and shouldn't have it reappear by
      // surprise on the next visit.
      if (isDesktop) writeFiltersOpenCookieClient(next);
    },
    [isDesktop],
  );
  const [density, setDensity] = React.useState<Density>("comfortable");
  const activeCount = countActiveFilters(filters);
  const pills = React.useMemo(
    () => activeFilterPills(filters, [...defs]),
    [filters, defs],
  );

  const cols = density === "compact" ? 4 : density === "comfortable" ? 3 : 2;

  const anchorRef = React.useRef<HTMLDivElement>(null);
  // When the user has scrolled past the toolbar/products wrapper, snap back to
  // its natural top so a filter/sort change reveals the new grid from the top
  // instead of leaving the user mid-list. Above the anchor: leave scroll alone.
  const snapToAnchorIfPast = React.useCallback(() => {
    const el = anchorRef.current;
    if (!el) return;
    const top = el.getBoundingClientRect().top;
    if (top < 0) {
      window.scrollTo({ top: window.scrollY + top, behavior: "auto" });
    }
  }, []);

  const handleSortChange = React.useCallback(
    (s: CollectionPageSortValue) => {
      snapToAnchorIfPast();
      onSortChange(s);
    },
    [snapToAnchorIfPast, onSortChange],
  );
  const handleToggleText = React.useCallback(
    (attr: string, value: string) => {
      snapToAnchorIfPast();
      onToggleText(attr, value);
    },
    [snapToAnchorIfPast, onToggleText],
  );
  const handleSetRange = React.useCallback(
    (attr: string, min: number | null, max: number | null) => {
      snapToAnchorIfPast();
      onSetRange(attr, min, max);
    },
    [snapToAnchorIfPast, onSetRange],
  );
  const handleSetBoolean = React.useCallback(
    (attr: string, value: boolean) => {
      snapToAnchorIfPast();
      onSetBoolean(attr, value);
    },
    [snapToAnchorIfPast, onSetBoolean],
  );
  const handleClearAll = React.useCallback(() => {
    snapToAnchorIfPast();
    onClearAll();
  }, [snapToAnchorIfPast, onClearAll]);
  const handleClearFilter = React.useCallback(
    (attr: string) => {
      snapToAnchorIfPast();
      onClearFilter(attr);
    },
    [snapToAnchorIfPast, onClearFilter],
  );

  return (
    <main className="min-h-screen bg-cream-page">
      <div className="mx-auto max-w-[1440px] px-14 pt-5 pb-2 max-lg:px-6 max-sm:px-5 max-sm:pt-3.5">
        <Breadcrumb>
          <BreadcrumbList>
            <BreadcrumbItem>
              <BreadcrumbLink to="/">Home</BreadcrumbLink>
            </BreadcrumbItem>
            <BreadcrumbSeparator />
            {activeSlug === "all" ? (
              <BreadcrumbItem>
                <BreadcrumbPage>Shop</BreadcrumbPage>
              </BreadcrumbItem>
            ) : (
              <>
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
              </>
            )}
          </BreadcrumbList>
        </Breadcrumb>
      </div>

      <section className="mx-auto max-w-[1440px] px-14 pt-6 pb-12 max-lg:px-6 max-sm:px-5 max-sm:pt-4 max-sm:pb-8">
        <div className="grid grid-cols-[1.3fr_1fr] gap-12 items-end max-lg:grid-cols-1 max-lg:gap-8">
          <div>
            <div className="eyebrow mb-3.5 max-md:mb-2">
              Collection · {products.length} Pieces
            </div>
            <h1 className="font-display text-navy text-[80px] tracking-[-0.025em] leading-[0.98] mb-3.5 max-lg:text-[56px] max-md:text-[40px] max-md:leading-[1.02] max-md:mb-2">
              {categoryName}
            </h1>
            <p className="font-display text-[16px] text-ink-soft max-w-[540px] leading-relaxed max-md:text-[14px]">
              Hand-thrown, hand-painted vessels from across the Mediterranean.
              Every piece carries a kiln-stamp and the signature of its maker.
            </p>
          </div>
          <div className="relative aspect-[3/2] overflow-hidden bg-cream-warm max-md:aspect-[16/10]">
            {hero ? (
              <img
                src={hero.src}
                srcSet={hero.srcSet}
                sizes="(max-width: 1024px) 100vw, 40vw"
                alt={hero.alt}
                className="absolute inset-0 h-full w-full object-cover"
                style={
                  hero.blurDataUri
                    ? {
                        backgroundImage: `url(${hero.blurDataUri})`,
                        backgroundSize: "cover",
                      }
                    : undefined
                }
              />
            ) : (
              <>
                <AzulejoTileBackground opacity={0.12} size={140} />
                <div className="absolute inset-0 flex items-center justify-center text-[10px] tracking-[0.16em] uppercase text-ink-soft/70">
                  Collection hero
                </div>
              </>
            )}
            <div className="absolute top-4 left-4 bg-paper/95 px-3 py-1.5 text-[10px] tracking-[0.16em] uppercase font-bold text-navy max-md:hidden">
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
        <div ref={anchorRef} className="relative">
          <div className="sticky top-0 z-20 bg-cream-page/95 backdrop-blur border-y border-line">
            <div className="flex items-center justify-between gap-3 py-5 max-md:py-3.5">
              <div className="flex items-center gap-4 max-md:gap-3 min-w-0">
                <button
                  type="button"
                  onClick={() => setFiltersOpen(!filtersOpen)}
                  aria-pressed={filtersOpen}
                  className={cn(
                    "inline-flex items-center gap-2.5 px-4.5 py-2.5 border border-navy text-[11px] tracking-[0.16em] uppercase font-bold cursor-pointer transition-colors max-md:px-3 max-md:py-2 max-md:gap-1.5",
                    filtersOpen
                      ? "bg-navy text-cream"
                      : "bg-transparent text-navy hover:bg-navy hover:text-cream",
                  )}
                >
                  <FilterIcon />
                  <span className="max-md:sr-only">Filters</span>
                  {activeCount > 0 && (
                    <span className="bg-terra text-[#FFF7E8] rounded-full px-1.5 text-[10px]">
                      {activeCount}
                    </span>
                  )}
                </button>
                <span className="mono max-md:hidden">
                  {filteredCount !== null && filteredCount > products.length
                    ? `${products.length} of ${filteredCount} pieces`
                    : `${filteredCount ?? products.length} pieces`}
                </span>
              </div>
              <div className="flex items-center gap-4 max-md:gap-2">
                <DensityToggle
                  value={density}
                  onChange={setDensity}
                  className="hidden lg:inline-flex"
                />
                <span className="w-px h-4 bg-line hidden lg:inline-block" aria-hidden />
                <SortSelect
                  value={sort}
                  onChange={handleSortChange}
                  compact={!isDesktop}
                />
              </div>
            </div>
          </div>

          <div
            className={cn(
              "grid gap-12 pt-7 max-md:gap-6",
              isDesktop && filtersOpen ? "grid-cols-[240px_1fr]" : "grid-cols-1",
            )}
          >
            {isDesktop && filtersOpen && (
              <aside className="sticky top-[88px] self-start">
                <ScrollArea className="h-[calc(100vh-104px)]">
                  <FilterPanel
                    defs={[...defs]}
                    state={filters}
                    pills={pills}
                    onToggleText={handleToggleText}
                    onSetRange={handleSetRange}
                    onSetBoolean={handleSetBoolean}
                    onClearFilter={handleClearFilter}
                    onClearAll={handleClearAll}
                  />
                </ScrollArea>
              </aside>
            )}

            <div>
              {products.length === 0 ? (
                <EmptyState onClear={handleClearAll} />
              ) : (
                <div
                  className={cn(
                    "grid",
                    cols === 4 &&
                      "grid-cols-4 max-lg:grid-cols-3 max-md:grid-cols-2 gap-4 gap-y-10 max-md:gap-y-6",
                    cols === 3 &&
                      "grid-cols-3 max-lg:grid-cols-2 max-md:grid-cols-2 gap-6 gap-y-14 max-md:gap-y-8",
                    cols === 2 &&
                      "grid-cols-2 max-md:grid-cols-1 gap-10 gap-y-20 max-md:gap-y-12",
                  )}
                >
                  {products.map((p) => (
                    <ProductCard
                      key={p.id}
                      product={{
                        id: p.id,
                        slug: p.slug,
                        name: p.name,
                        price: p.frontVariant.price,
                        variantId: p.variantId,
                        sku: p.frontVariant.sku,
                        image: p.card?.src,
                        srcSet: p.card?.srcSet,
                        width: p.card?.width,
                        height: p.card?.height,
                        altText: p.card?.alt,
                        blurDataUri: p.card?.blurDataUri,
                        dominantColorHex: p.card?.dominantColorHex,
                        matchedAttributes: p.matchedAttributes,
                        rating: p.rating,
                      }}
                    />
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      </section>

      <FilterDrawer
        open={filtersOpen}
        onOpenChange={setFiltersOpen}
        defs={defs}
        state={filters}
        pills={pills}
        onToggleText={handleToggleText}
        onSetRange={handleSetRange}
        onSetBoolean={handleSetBoolean}
        onClearFilter={handleClearFilter}
        onClearAll={handleClearAll}
      />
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
