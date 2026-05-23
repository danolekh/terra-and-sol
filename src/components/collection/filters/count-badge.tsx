import { cn } from "#/lib/utils";
import type { FacetValueDisplay } from "#/lib/filters/types";

/**
 * True when this value is "dead" under the current filter set — no
 * products match it. Selected values are explicitly excluded: by
 * definition a selected value defines part of the currently-visible set
 * and shouldn't be muted even if its narrowed count happens to be 0.
 */
export function isZeroCount(count?: FacetValueDisplay): boolean {
  if (!count) return false;
  if (count.kind === "count") return count.value === 0;
  if (count.kind === "delta") return count.plus === 0;
  return false;
}

/**
 * Small numeric badge rendered next to a filter value. Shape:
 *
 *  - kind="count" / kind="selected" -> plain "N"  (muted when N === 0)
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
        "text-[11px] tabular-nums tracking-[0.02em] leading-none",
        n === 0 && count.kind === "count"
          ? "text-ink-soft/40"
          : "text-ink-soft",
        className,
      )}
    >
      {n}
    </span>
  );
}
