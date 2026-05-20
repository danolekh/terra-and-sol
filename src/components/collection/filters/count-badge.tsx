import { cn } from "#/lib/utils";
import type { FacetValueDisplay } from "#/lib/filters/types";

/**
 * Small numeric badge rendered next to a filter value. Shape:
 *
 *  - kind="count" / kind="selected" -> plain "N"
 *  - kind="delta"                    -> "+N" (highlighted variant)
 *
 * When the loader hasn't populated counts (e.g. the "all" pseudo-category
 * has no facet index in v1) `count` is undefined and the badge is hidden.
 */
export function CountBadge({
  count,
  className,
}: {
  count?: FacetValueDisplay;
  className?: string;
}) {
  if (!count) return null;
  if (count.kind === "delta") {
    return (
      <span
        className={cn(
          "text-[11px] tabular-nums text-terracotta tracking-[0.02em] leading-none",
          className,
        )}
      >
        +{count.plus}
      </span>
    );
  }
  const n = count.value;
  return (
    <span
      className={cn(
        "text-[11px] tabular-nums text-ink-soft tracking-[0.02em] leading-none",
        className,
      )}
    >
      {n}
    </span>
  );
}
