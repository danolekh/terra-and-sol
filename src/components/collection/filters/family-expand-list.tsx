import * as React from "react";
import { cn } from "#/lib/utils";
import { CheckList } from "./check-list";
import { CountBadge, isZeroCount } from "./count-badge";
import type { TextFilterDef } from "#/lib/filters/types";

/**
 * Same per-family expand pattern as `SwatchFamilyPicker`, but renders
 * family options as label-chip pill buttons instead of color swatches.
 * Used for techniqueFamily, sizeFamily, and originCountry — axes where the
 * family is conceptual, not visual. Each chip has a small `+` affordance
 * to expand its specifics inline as a CheckList.
 */
export function FamilyExpandList({
  def,
  activeFamilies,
  activeSpecifics,
  onToggleFamily,
  onToggleSpecific,
}: {
  def: TextFilterDef;
  activeFamilies: readonly string[];
  activeSpecifics: readonly string[];
  onToggleFamily: (value: string) => void;
  onToggleSpecific: (value: string) => void;
}) {
  const [expanded, setExpanded] = React.useState<string | null>(null);

  return (
    <div>
      <div className="flex flex-wrap gap-1.5">
        {def.values.map((opt) => {
          const sel = activeFamilies.includes(opt.value);
          const isExpanded = expanded === opt.value;
          const hasChildren =
            !!opt.children && opt.children.length > 0 && !!def.specificAttribute;
          const muted = !sel && isZeroCount(opt.count);
          return (
            <div key={opt.value} className="inline-flex items-center">
              <button
                type="button"
                onClick={() => {
                  if (!muted) onToggleFamily(opt.value);
                }}
                title={opt.label}
                disabled={muted}
                aria-disabled={muted}
                className={cn(
                  "inline-flex items-center gap-1.5 px-2.5 py-1 text-[12px] tracking-[0.02em] border transition-colors",
                  hasChildren ? "pr-1.5" : "",
                  muted
                    ? "opacity-50 cursor-default bg-paper text-navy border-line"
                    : sel
                      ? "bg-navy text-cream border-navy cursor-pointer"
                      : "bg-paper text-navy border-line hover:border-navy cursor-pointer",
                )}
              >
                <span>{opt.label}</span>
                <CountBadge
                  count={opt.count}
                  className={sel ? "text-cream/80" : undefined}
                />
                {hasChildren && (
                  <span
                    role="button"
                    tabIndex={0}
                    aria-label={
                      isExpanded ? `Collapse ${opt.label}` : `Expand ${opt.label}`
                    }
                    aria-expanded={isExpanded}
                    onClick={(e) => {
                      e.stopPropagation();
                      setExpanded((cur) => (cur === opt.value ? null : opt.value));
                    }}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        e.stopPropagation();
                        setExpanded((cur) =>
                          cur === opt.value ? null : opt.value,
                        );
                      }
                    }}
                    className={cn(
                      "inline-flex items-center justify-center w-4 h-4 leading-none text-[13px] cursor-pointer ml-0.5",
                      sel ? "text-cream/70 hover:text-cream" : "text-ink-soft hover:text-navy",
                    )}
                  >
                    <span
                      className="inline-block transition-transform"
                      style={{ transform: isExpanded ? "rotate(45deg)" : "rotate(0)" }}
                      aria-hidden
                    >
                      +
                    </span>
                  </span>
                )}
              </button>
            </div>
          );
        })}
      </div>

      {expanded && def.specificAttribute && (
        <ExpandedChildren
          def={def}
          familyValue={expanded}
          activeSpecifics={activeSpecifics}
          onToggleSpecific={onToggleSpecific}
        />
      )}
    </div>
  );
}

function ExpandedChildren({
  def,
  familyValue,
  activeSpecifics,
  onToggleSpecific,
}: {
  def: TextFilterDef;
  familyValue: string;
  activeSpecifics: readonly string[];
  onToggleSpecific: (value: string) => void;
}) {
  const family = def.values.find((v) => v.value === familyValue);
  if (!family) return null;
  const children = family.children ?? [];
  if (children.length === 0) return null;
  return (
    <div className="mt-3 border-t border-line pt-3">
      <CheckList
        options={children.map((c) => ({
          value: c.value,
          label: c.label,
          count: c.count,
        }))}
        active={activeSpecifics}
        onToggle={onToggleSpecific}
      />
    </div>
  );
}
