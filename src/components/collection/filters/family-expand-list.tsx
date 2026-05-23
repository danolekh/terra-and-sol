import * as React from "react";
import { cn } from "#/lib/utils";
import { CheckList } from "./check-list";
import { CountBadge, isZeroCount } from "./count-badge";
import type { TextFilterDef } from "#/lib/filters/types";

/**
 * Same per-family expand pattern as `SwatchFamilyPicker`, but renders
 * family options as label-chip pill buttons instead of color swatches.
 * Used for techniqueFamily, sizeFamily, and originCountry — axes where the
 * family is conceptual, not visual. The family chip and its `+` expand
 * affordance are sibling buttons inside an `inline-flex` group so each
 * has its own hover state and hit area.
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
          const familyDirect = activeFamilies.includes(opt.value);
          const childValues = (opt.children ?? []).map((c) => c.value);
          const allChildrenIn =
            childValues.length > 0 &&
            childValues.every((c) => activeSpecifics.includes(c));
          const sel = familyDirect || allChildrenIn;
          const isExpanded = expanded === opt.value;
          const hasChildren =
            !!opt.children && opt.children.length > 0 && !!def.specificAttribute;
          const muted = !sel && isZeroCount(opt.count);
          return (
            <div
              key={opt.value}
              className={cn(
                "inline-flex items-stretch border transition-colors",
                muted
                  ? "opacity-50 bg-paper border-line"
                  : sel
                    ? "bg-navy border-navy text-cream"
                    : "bg-paper border-line text-navy",
              )}
            >
              <button
                type="button"
                onClick={() => {
                  if (!muted) onToggleFamily(opt.value);
                }}
                title={opt.label}
                disabled={muted}
                aria-disabled={muted}
                aria-pressed={sel}
                className={cn(
                  "inline-flex items-center gap-1.5 px-2.5 py-1 text-[12px] tracking-[0.02em] bg-transparent border-0 transition-colors",
                  muted
                    ? "cursor-default"
                    : sel
                      ? "cursor-pointer hover:bg-navy/90"
                      : "cursor-pointer hover:bg-cream-warm",
                )}
              >
                <span>{opt.label}</span>
                <CountBadge
                  count={opt.count}
                  className={sel ? "text-cream/80" : undefined}
                />
              </button>
              {hasChildren && (
                <button
                  type="button"
                  onClick={() =>
                    setExpanded((cur) => (cur === opt.value ? null : opt.value))
                  }
                  aria-label={
                    isExpanded ? `Collapse ${opt.label}` : `Expand ${opt.label}`
                  }
                  aria-expanded={isExpanded}
                  className={cn(
                    "inline-flex items-center justify-center w-7 px-1 bg-transparent border-0 border-l text-[14px] leading-none cursor-pointer transition-colors",
                    sel
                      ? "border-cream/30 text-cream/70 hover:bg-navy/90 hover:text-cream"
                      : "border-line text-ink-soft hover:bg-cream-warm hover:text-navy",
                  )}
                >
                  <span
                    className="inline-block transition-transform"
                    style={{ transform: isExpanded ? "rotate(45deg)" : "rotate(0)" }}
                    aria-hidden
                  >
                    +
                  </span>
                </button>
              )}
            </div>
          );
        })}
      </div>

      {expanded && def.specificAttribute && (
        <ExpandedChildren
          def={def}
          familyValue={expanded}
          activeFamilies={activeFamilies}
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
  activeFamilies,
  activeSpecifics,
  onToggleSpecific,
}: {
  def: TextFilterDef;
  familyValue: string;
  activeFamilies: readonly string[];
  activeSpecifics: readonly string[];
  onToggleSpecific: (value: string) => void;
}) {
  const family = def.values.find((v) => v.value === familyValue);
  if (!family) return null;
  const children = family.children ?? [];
  if (children.length === 0) return null;
  const familySelected = activeFamilies.includes(familyValue);
  // Synthetic active list: when the family is selected, every child is
  // effectively selected too so CheckList renders the right state.
  const effectiveActive = familySelected
    ? Array.from(
        new Set([...activeSpecifics, ...children.map((c) => c.value)]),
      )
    : activeSpecifics;
  return (
    <div className="mt-3 border-t border-line pt-3">
      <CheckList
        options={children.map((c) => ({
          value: c.value,
          label: c.label,
          count: c.count,
        }))}
        active={effectiveActive}
        onToggle={onToggleSpecific}
      />
    </div>
  );
}
