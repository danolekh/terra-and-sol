import { cn } from "#/lib/utils";
import type { CollectionPageSortValue } from "#/lib/validations/collection";

const SORTS: { value: CollectionPageSortValue; label: string }[] = [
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
      <select
        value={value}
        onChange={(e) => onChange(e.target.value as CollectionPageSortValue)}
        aria-label="Sort"
        className={cn(
          "appearance-none bg-transparent border-none border-b border-navy text-navy text-[12px] py-1.5 cursor-pointer outline-none normal-case font-semibold tracking-[0.02em] bg-[length:10px_6px] bg-no-repeat bg-[right_6px_center]",
          compact ? "pr-6 pl-0.5" : "pr-7 pl-1",
        )}
        style={{
          backgroundImage:
            "url(\"data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='10' height='6' viewBox='0 0 10 6'><path fill='%2314365B' d='M0 0h10L5 6z'/></svg>\")",
          borderBottom: "1px solid var(--color-navy)",
        }}
      >
        {SORTS.map((s) => (
          <option key={s.value} value={s.value}>
            {s.label}
          </option>
        ))}
      </select>
    </label>
  );
}
