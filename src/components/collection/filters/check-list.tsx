import { cn } from "#/lib/utils";
import type { FacetValueDisplay } from "#/lib/filters/types";
import { CountBadge, isZeroCount } from "./count-badge";

export type CheckListOption = {
  value: string;
  label: string;
  count?: FacetValueDisplay;
};

export function CheckList({
  options,
  active,
  onToggle,
}: {
  options: ReadonlyArray<CheckListOption>;
  active: readonly string[];
  onToggle: (value: string) => void;
}) {
  return (
    <ul className="list-none p-0 m-0 flex flex-col gap-2.5">
      {options.map((opt) => {
        const sel = active.includes(opt.value);
        const muted = !sel && isZeroCount(opt.count);
        return (
          <li key={opt.value}>
            <label
              aria-disabled={muted}
              className={cn(
                "flex items-center gap-2.5 text-[13px] text-navy",
                muted
                  ? "opacity-50 pointer-events-none cursor-default"
                  : "cursor-pointer",
              )}
            >
              <span
                className={cn(
                  "w-4 h-4 border border-line inline-flex items-center justify-center text-cream text-[11px] leading-none",
                  sel ? "bg-navy" : "bg-paper",
                )}
              >
                {sel ? "✓" : ""}
              </span>
              <input
                type="checkbox"
                checked={sel}
                disabled={muted}
                onChange={() => {
                  if (!muted) onToggle(opt.value);
                }}
                className="hidden"
              />
              <span className="flex-1">{opt.label}</span>
              <CountBadge count={opt.count} />
            </label>
          </li>
        );
      })}
    </ul>
  );
}
