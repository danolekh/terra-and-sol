import * as React from "react";
import { cn } from "#/lib/utils";
import type { TextFilterDef } from "#/lib/filters/types";
import { CountBadge, isZeroCount } from "./count-badge";

/**
 * Two-tier color picker. Family swatches at the top (5-col grid). Each
 * family card has a small `+` affordance under its label; clicking that
 * expands an inline strip of specific colors under that family. Only one
 * family is expanded at a time. Clicking the swatch itself toggles family
 * selection; clicking a specific row toggles a specific selection (which
 * clears any family selection on the same axis per the URL contract).
 */
export function SwatchFamilyPicker({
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
      <div className="grid grid-cols-5 gap-2.5">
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
            <div key={opt.value} className="flex flex-col items-center gap-1">
              <button
                type="button"
                onClick={() => {
                  if (!muted) onToggleFamily(opt.value);
                }}
                title={opt.label}
                disabled={muted}
                aria-disabled={muted}
                className={cn(
                  "flex flex-col items-center gap-1.5 bg-transparent border-none p-0",
                  muted ? "opacity-50 cursor-default" : "cursor-pointer",
                )}
              >
                <span className="relative w-7 h-7">
                  <span
                    className={cn(
                      "absolute rounded-full transition-all",
                      sel
                        ? "-inset-1 border border-navy"
                        : "inset-0 border border-transparent",
                    )}
                  />
                  <span
                    className="absolute inset-[3px] rounded-full shadow-[inset_0_0_0_1px_rgba(0,0,0,0.08)]"
                    style={{ background: opt.swatchHex ?? "#d4cfc4" }}
                  />
                </span>
                <span className="text-[9.5px] text-ink-soft tracking-[0.04em] flex flex-col items-center gap-0.5 max-w-[60px] text-center">
                  <span className="truncate max-w-full">{opt.label}</span>
                  <CountBadge count={opt.count} className="text-[9px]" />
                </span>
              </button>
              {hasChildren && (
                <button
                  type="button"
                  onClick={() =>
                    setExpanded((cur) => (cur === opt.value ? null : opt.value))
                  }
                  className="bg-transparent border-none text-ink-soft text-[14px] leading-none cursor-pointer p-0 w-full"
                  aria-label={
                    isExpanded ? `Collapse ${opt.label}` : `Expand ${opt.label}`
                  }
                  aria-expanded={isExpanded}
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
        <ExpandedSpecifics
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

function ExpandedSpecifics({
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
  const familyHex = family.swatchHex ?? "#d4cfc4";
  const familySelected = activeFamilies.includes(familyValue);
  return (
    <ul className="list-none p-0 mt-3 flex flex-col gap-2 border-t border-line pt-3">
      {children.map((c) => {
        const sel = activeSpecifics.includes(c.value) || familySelected;
        const muted = !sel && isZeroCount(c.count);
        return (
          <li key={c.value}>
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
                  if (!muted) onToggleSpecific(c.value);
                }}
                className="hidden"
              />
              <span
                aria-hidden
                className="inline-block w-3 h-3 rounded-full shadow-[inset_0_0_0_1px_rgba(0,0,0,0.08)]"
                style={{ background: c.swatchHex ?? familyHex }}
              />
              <span className="flex-1">{c.label}</span>
              <CountBadge count={c.count} />
            </label>
          </li>
        );
      })}
    </ul>
  );
}
