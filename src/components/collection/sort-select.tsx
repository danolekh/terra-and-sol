import { cn } from "#/lib/utils";
import { Select, type SelectItem } from "#/components/ui/select";
import type { CollectionPageSortValue } from "#/lib/validations/collection";

const SORTS: SelectItem<CollectionPageSortValue>[] = [
  { value: "featured", label: "Editor's Pick" },
  { value: "rating", label: "Top Rated" },
  { value: "price-asc", label: "Price · Low to High" },
  { value: "price-desc", label: "Price · High to Low" },
];

export function SortSelect({
  value,
  onChange,
  compact = false,
}: {
  value: CollectionPageSortValue;
  onChange: (v: CollectionPageSortValue) => void;
  /**
   * Hides the leading "Sort" label and tightens padding. Useful in the
   * mobile toolbar where horizontal room is scarce.
   */
  compact?: boolean;
}) {
  return (
    <label className="inline-flex items-center gap-2.5 text-[11px] tracking-[0.06em] text-ink-soft uppercase">
      <span className={compact ? "sr-only" : undefined}>Sort</span>
      <Select
        value={value}
        onValueChange={onChange}
        items={SORTS}
        ariaLabel="Sort"
        triggerClassName={cn(
          "border-b border-navy text-navy text-[12px] py-1.5 normal-case font-semibold tracking-[0.02em]",
          compact ? "pr-1 pl-0.5" : "pr-1.5 pl-1",
        )}
      />
    </label>
  );
}
