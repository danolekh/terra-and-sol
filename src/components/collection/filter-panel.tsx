import * as React from "react";
import { CheckList } from "./filters/check-list";
import { RangeSlider } from "./filters/range-slider";
import { SwatchFamilyPicker } from "./filters/swatch-family-picker";
import { FamilyExpandList } from "./filters/family-expand-list";
import { BooleanToggle } from "./filters/boolean-toggle";
import type {
  BooleanFilterDef,
  FilterDef,
  FilterState,
  TextFilterDef,
} from "#/lib/filters/types";
import type { ActiveFilterPill } from "#/lib/filters/url";

type GroupLabel = { key: "care" | "features"; title: string };
const GROUP_LABELS: GroupLabel[] = [
  { key: "care", title: "Care" },
  { key: "features", title: "Features" },
];

export function FilterPanel({
  defs,
  state,
  pills,
  onToggleText,
  onSetRange,
  onSetBoolean,
  onClearFilter,
  onClearAll,
}: {
  defs: readonly FilterDef[];
  state: FilterState;
  pills: readonly ActiveFilterPill[];
  onToggleText: (attributeName: string, value: string) => void;
  onSetRange: (
    attributeName: string,
    min: number | null,
    max: number | null,
  ) => void;
  onSetBoolean: (attributeName: string, value: boolean) => void;
  onClearFilter: (attributeName: string) => void;
  onClearAll: () => void;
}) {
  // Split defs: grouped boolean defs (by groupKey) collapse into themed
  // sections; everything else keeps its per-axis accordion.
  const { ungrouped, grouped } = React.useMemo(() => {
    const grouped: Record<string, BooleanFilterDef[]> = { care: [], features: [] };
    const ungrouped: FilterDef[] = [];
    for (const def of defs) {
      if (def.kind === "boolean" && (def.groupKey === "care" || def.groupKey === "features")) {
        grouped[def.groupKey].push(def);
        continue;
      }
      ungrouped.push(def);
    }
    return { ungrouped, grouped };
  }, [defs]);

  // Synthesize a flat list of "items" the panel renders in displayOrder.
  // Each item is either a single def (ungrouped) or a group {key, title, defs}.
  type PanelItem =
    | { type: "def"; def: FilterDef; order: number }
    | { type: "group"; key: "care" | "features"; title: string; defs: BooleanFilterDef[]; order: number };

  const items = React.useMemo<PanelItem[]>(() => {
    const out: PanelItem[] = [];
    for (const def of ungrouped) {
      out.push({ type: "def", def, order: def.displayOrder });
    }
    for (const g of GROUP_LABELS) {
      const defs = grouped[g.key];
      if (defs.length === 0) continue;
      // Group's order is its earliest member's order.
      const order = Math.min(...defs.map((d) => d.displayOrder));
      out.push({ type: "group", key: g.key, title: g.title, defs, order });
    }
    out.sort((a, b) => a.order - b.order);
    return out;
  }, [ungrouped, grouped]);

  const initiallyOpen = React.useMemo(() => {
    const m: Record<string, boolean> = {};
    for (const it of items) {
      const k = it.type === "def" ? it.def.attributeName : `group:${it.key}`;
      m[k] = true;
    }
    return m;
  }, [items]);
  const [open, setOpen] = React.useState<Record<string, boolean>>(initiallyOpen);

  const tog = (key: string) =>
    setOpen((o) => ({ ...o, [key]: !(o[key] ?? false) }));

  return (
    <div className="pb-12">
      {pills.length > 0 && (
        <div className="pb-4 mb-1">
          <div className="flex items-center justify-between gap-2 mb-2">
            <span className="text-[11px] tracking-[0.16em] uppercase font-bold text-navy">
              Active ({pills.length})
            </span>
            <button
              type="button"
              onClick={onClearAll}
              className="bg-transparent border-none underline text-ink-soft text-[11px] tracking-[0.04em] cursor-pointer"
            >
              Clear all
            </button>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {pills.map((p) => (
              <button
                key={`${p.attributeName}::${p.value}`}
                type="button"
                onClick={() => {
                  if (p.kind === "text") {
                    onToggleText(p.attributeName, p.value);
                  } else {
                    onClearFilter(p.attributeName);
                  }
                }}
                className="inline-flex items-center gap-1.5 bg-paper border border-line px-2.5 py-1 text-[11px] text-navy tracking-[0.04em] cursor-pointer hover:bg-cream-warm"
              >
                {p.label}{" "}
                <span className="text-sm leading-none text-ink-soft">×</span>
              </button>
            ))}
          </div>
        </div>
      )}
      {items.map((item, idx) => {
        const key =
          item.type === "def" ? item.def.attributeName : `group:${item.key}`;
        const title =
          item.type === "def" ? item.def.displayLabel : item.title;
        const isFirst = idx === 0 && pills.length === 0;
        return (
          <Section
            key={key}
            title={title}
            open={open[key] ?? false}
            onToggle={() => tog(key)}
            topBorder={!isFirst}
          >
            {item.type === "def" ? (
              <DefRenderer
                def={item.def}
                state={state}
                onToggleText={onToggleText}
                onSetRange={onSetRange}
                onSetBoolean={onSetBoolean}
              />
            ) : (
              <BooleanGroup
                defs={item.defs}
                state={state}
                onSetBoolean={onSetBoolean}
              />
            )}
          </Section>
        );
      })}
    </div>
  );
}

function DefRenderer({
  def,
  state,
  onToggleText,
  onSetRange,
  onSetBoolean,
}: {
  def: FilterDef;
  state: FilterState;
  onToggleText: (attributeName: string, value: string) => void;
  onSetRange: (
    attributeName: string,
    min: number | null,
    max: number | null,
  ) => void;
  onSetBoolean: (attributeName: string, value: boolean) => void;
}) {
  if (def.kind === "text") {
    if (def.rendererKey === "swatch-family") {
      return <SwatchFamilyDef def={def} state={state} onToggle={onToggleText} />;
    }
    // Any text def that exposes children behaves as a family axis (just
    // without color swatches). The label-chip FamilyExpandList handles
    // techniqueFamily, sizeFamily, originCountry.
    const hasChildren =
      def.values.some((v) => v.children && v.children.length > 0) &&
      !!def.specificAttribute;
    if (hasChildren) {
      return (
        <FamilyExpandDef def={def} state={state} onToggle={onToggleText} />
      );
    }
    const active = readText(state, def.attributeName);
    return (
      <CheckList
        options={def.values.map((v) => ({
          value: v.value,
          label: v.label,
          count: v.count,
        }))}
        active={active}
        onToggle={(v) => onToggleText(def.attributeName, v)}
      />
    );
  }
  if (def.kind === "range") {
    const current = state[def.attributeName];
    const lo =
      current?.kind === "range" && current.min !== null ? current.min : def.min;
    const hi =
      current?.kind === "range" && current.max !== null ? current.max : def.max;
    return (
      <RangeSlider
        min={def.min}
        max={def.max}
        valueMin={lo}
        valueMax={hi}
        unit={def.unit}
        onChange={(a, b) => onSetRange(def.attributeName, a, b)}
      />
    );
  }
  if (def.kind === "boolean") {
    const current = state[def.attributeName];
    const active = current?.kind === "boolean" && current.value;
    return (
      <BooleanToggle
        label={def.displayLabel}
        active={active}
        count={def.count}
        onChange={(v) => onSetBoolean(def.attributeName, v)}
      />
    );
  }
  return null;
}

function BooleanGroup({
  defs,
  state,
  onSetBoolean,
}: {
  defs: readonly BooleanFilterDef[];
  state: FilterState;
  onSetBoolean: (attributeName: string, value: boolean) => void;
}) {
  return (
    <div className="flex flex-col gap-2.5">
      {defs.map((def) => {
        const current = state[def.attributeName];
        const active = current?.kind === "boolean" && current.value;
        return (
          <BooleanToggle
            key={def.attributeName}
            label={def.displayLabel}
            active={active}
            count={def.count}
            onChange={(v) => onSetBoolean(def.attributeName, v)}
          />
        );
      })}
    </div>
  );
}

function SwatchFamilyDef({
  def,
  state,
  onToggle,
}: {
  def: TextFilterDef;
  state: FilterState;
  onToggle: (attributeName: string, value: string) => void;
}) {
  const familyActive = readText(state, def.attributeName);
  const specificActive = def.specificAttribute
    ? readText(state, def.specificAttribute)
    : [];
  return (
    <SwatchFamilyPicker
      def={def}
      activeFamilies={familyActive}
      activeSpecifics={specificActive}
      onToggleFamily={(v) => onToggle(def.attributeName, v)}
      onToggleSpecific={(v) =>
        def.specificAttribute && onToggle(def.specificAttribute, v)
      }
    />
  );
}

function FamilyExpandDef({
  def,
  state,
  onToggle,
}: {
  def: TextFilterDef;
  state: FilterState;
  onToggle: (attributeName: string, value: string) => void;
}) {
  const familyActive = readText(state, def.attributeName);
  const specificActive = def.specificAttribute
    ? readText(state, def.specificAttribute)
    : [];
  return (
    <FamilyExpandList
      def={def}
      activeFamilies={familyActive}
      activeSpecifics={specificActive}
      onToggleFamily={(v) => onToggle(def.attributeName, v)}
      onToggleSpecific={(v) =>
        def.specificAttribute && onToggle(def.specificAttribute, v)
      }
    />
  );
}

function readText(state: FilterState, attributeName: string): string[] {
  const cur = state[attributeName];
  return cur?.kind === "text" ? cur.values : [];
}

function Section({
  title,
  open,
  onToggle,
  topBorder,
  children,
}: {
  title: string;
  open: boolean;
  onToggle: () => void;
  topBorder: boolean;
  children: React.ReactNode;
}) {
  return (
    <div className={topBorder ? "border-t border-line" : ""}>
      <button
        type="button"
        onClick={onToggle}
        className="w-full bg-transparent border-none py-3.5 flex justify-between items-center text-navy text-[11px] tracking-[0.16em] uppercase font-bold cursor-pointer"
      >
        <span>{title}</span>
        <span
          className="text-base inline-block transition-transform"
          style={{ transform: open ? "rotate(45deg)" : "rotate(0)" }}
          aria-hidden
        >
          +
        </span>
      </button>
      {open && <div className="pt-1 pb-4">{children}</div>}
    </div>
  );
}
