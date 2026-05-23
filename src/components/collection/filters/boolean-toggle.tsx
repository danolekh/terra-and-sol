import { cn } from "#/lib/utils";
import type { FacetValueDisplay } from "#/lib/filters/types";
import { CountBadge, isZeroCount } from "./count-badge";

export function BooleanToggle({
  label,
  active,
  count,
  onChange,
}: {
  label: string;
  active: boolean;
  count?: FacetValueDisplay;
  onChange: (next: boolean) => void;
}) {
  const muted = !active && isZeroCount(count);
  return (
    <label
      aria-disabled={muted}
      className={cn(
        "flex items-center gap-2.5 text-[13px] text-navy",
        muted ? "opacity-50 pointer-events-none cursor-default" : "cursor-pointer",
      )}
    >
      <span
        className={cn(
          "w-4 h-4 border border-line inline-flex items-center justify-center text-cream text-[11px] leading-none",
          active ? "bg-navy" : "bg-paper",
        )}
      >
        {active ? "✓" : ""}
      </span>
      <input
        type="checkbox"
        checked={active}
        disabled={muted}
        onChange={(e) => {
          if (!muted) onChange(e.target.checked);
        }}
        className="hidden"
      />
      <span className="flex-1">{label}</span>
      <CountBadge count={count} />
    </label>
  );
}
