import { Link } from "@tanstack/react-router";
import { cn } from "#/lib/utils";
import type { CollectionPageSortValue } from "#/lib/validations/collection";

export type CategoryChip = { slug: string; title: string };

export function CategoryChips({
  activeSlug,
  categories,
  sort,
}: {
  activeSlug: string;
  categories: readonly CategoryChip[];
  sort: CollectionPageSortValue;
}) {
  return (
    <div className="flex gap-2 overflow-x-auto pb-1 max-md:-mx-6 max-md:px-6 scrollbar-themed">
      {categories.map((c) => {
        const active = c.slug === activeSlug;
        return (
          <Link
            key={c.slug}
            to="/collection/$slug"
            params={{ slug: c.slug }}
            search={{ sort }}
            resetScroll={false}
            // Prefetch the destination's loader data on hover/focus so
            // by the time the user clicks the chip the new collection's
            // payload is already cached. Hides the unavoidable server-fn
            // round-trip on cross-category navigation.
            preload="intent"
            className={cn(
              "px-4.5 py-2.5 rounded-full whitespace-nowrap text-[12px] tracking-[0.02em] inline-flex items-center gap-2 transition-colors",
              active
                ? "bg-navy text-cream border-none"
                : "bg-transparent text-navy border border-line hover:bg-paper",
            )}
          >
            {c.title}
          </Link>
        );
      })}
    </div>
  );
}
