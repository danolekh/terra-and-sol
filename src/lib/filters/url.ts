import type { FilterDef, FilterState, TextFilterDef } from "./types";

/**
 * URL search ⇄ FilterState. The schema for /collection/$slug is loose —
 * unknown keys pass through validateSearch and are matched against `defs`
 * here. Conventions (also used by the sidebar):
 *
 *   ?<text-attr>=a,b,c        text/family multi-select
 *   ?<numeric-attr>Min=N      range lower bound
 *   ?<numeric-attr>Max=N      range upper bound
 *   ?<boolean-attr>=true      boolean (omit when false)
 *
 * A text def with `specificAttribute` (e.g. colorFamily/color) accepts BOTH
 * `?colorFamily=blue` and `?color=Indigo+Bloom` — at most one is set at a
 * time. parseFiltersFromSearch records which form is in effect.
 */

const MIN = "Min";
const MAX = "Max";

type SearchRecord = Record<string, string | string[] | undefined>;

function readCsv(v: string | string[] | undefined): string[] {
  if (v === undefined) return [];
  if (Array.isArray(v)) return v.flatMap(readCsv);
  return v
    .split(",")
    .map((s) => s.trim())
    .filter((s) => s.length > 0);
}

function readNumber(v: string | string[] | undefined): number | null {
  if (v === undefined) return null;
  if (Array.isArray(v)) return readNumber(v[0]);
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

export function parseFiltersFromSearch(
  search: SearchRecord,
  defs: FilterDef[],
): FilterState {
  const state: FilterState = {};
  for (const def of defs) {
    if (def.kind === "text") {
      const family = readCsv(search[def.attributeName]);
      const specific = def.specificAttribute
        ? readCsv(search[def.specificAttribute])
        : [];
      // Specific takes precedence — the picker clears family-mode when the
      // user opens "More colors" and chooses a specific value.
      if (specific.length > 0 && def.specificAttribute) {
        state[def.specificAttribute] = { kind: "text", values: specific };
      } else if (family.length > 0) {
        state[def.attributeName] = { kind: "text", values: family };
      }
    } else if (def.kind === "range") {
      const min = readNumber(search[`${def.attributeName}${MIN}`]);
      const max = readNumber(search[`${def.attributeName}${MAX}`]);
      if (min !== null || max !== null) {
        state[def.attributeName] = { kind: "range", min, max };
      }
    } else if (def.kind === "boolean") {
      const v = search[def.attributeName];
      const str = Array.isArray(v) ? v[0] : v;
      if (str === "true") {
        state[def.attributeName] = { kind: "boolean", value: true };
      }
    }
  }
  return state;
}

export function serializeFilters(
  state: FilterState,
  defs: FilterDef[],
): Record<string, string> {
  const out: Record<string, string> = {};
  const knownAttrs = new Map<string, FilterDef>();
  for (const d of defs) {
    knownAttrs.set(d.attributeName, d);
    if (d.kind === "text" && d.specificAttribute) {
      knownAttrs.set(d.specificAttribute, d);
    }
  }
  for (const [name, value] of Object.entries(state)) {
    if (!knownAttrs.has(name)) continue;
    if (value.kind === "text" && value.values.length > 0) {
      out[name] = value.values.join(",");
    } else if (value.kind === "range") {
      const def = knownAttrs.get(name);
      if (def?.kind !== "range") continue;
      if (value.min !== null && value.min !== def.min) {
        out[`${name}${MIN}`] = String(value.min);
      }
      if (value.max !== null && value.max !== def.max) {
        out[`${name}${MAX}`] = String(value.max);
      }
    } else if (value.kind === "boolean" && value.value) {
      out[name] = "true";
    }
  }
  return out;
}

// ---------------------------------------------------------------------------
// FilterState mutation helpers — used by the sidebar handlers.
// ---------------------------------------------------------------------------

export type FilterChange =
  | { kind: "toggle-text"; attributeName: string; value: string }
  | { kind: "set-text"; attributeName: string; values: string[] }
  | { kind: "set-range"; attributeName: string; min: number | null; max: number | null }
  | { kind: "set-boolean"; attributeName: string; value: boolean }
  | { kind: "clear"; attributeName: string }
  | { kind: "clear-all" };

/**
 * For a text def with a specificAttribute (family axis): selecting a value
 * on either axis clears the other so only one is active at a time. This
 * helper returns the attribute name that should be cleared, if any.
 */
function pairedAttribute(
  def: FilterDef | undefined,
  changedAttribute: string,
): string | null {
  if (!def || def.kind !== "text" || !def.specificAttribute) return null;
  if (changedAttribute === def.attributeName) return def.specificAttribute;
  if (changedAttribute === def.specificAttribute) return def.attributeName;
  return null;
}

export function applyFilterChange(
  state: FilterState,
  defs: FilterDef[],
  change: FilterChange,
): FilterState {
  if (change.kind === "clear-all") return {};
  const next: FilterState = { ...state };
  const lookup = new Map<string, FilterDef>();
  for (const d of defs) {
    lookup.set(d.attributeName, d);
    if (d.kind === "text" && d.specificAttribute) {
      lookup.set(d.specificAttribute, d);
    }
  }

  const clearPair = (attributeName: string) => {
    const paired = pairedAttribute(lookup.get(attributeName), attributeName);
    if (paired) delete next[paired];
  };

  if (change.kind === "clear") {
    delete next[change.attributeName];
    return next;
  }

  if (change.kind === "toggle-text") {
    clearPair(change.attributeName);
    const cur = next[change.attributeName];
    const values =
      cur?.kind === "text"
        ? cur.values.includes(change.value)
          ? cur.values.filter((v) => v !== change.value)
          : [...cur.values, change.value]
        : [change.value];
    if (values.length === 0) delete next[change.attributeName];
    else next[change.attributeName] = { kind: "text", values };
    return next;
  }

  if (change.kind === "set-text") {
    clearPair(change.attributeName);
    if (change.values.length === 0) delete next[change.attributeName];
    else next[change.attributeName] = { kind: "text", values: change.values };
    return next;
  }

  if (change.kind === "set-range") {
    const def = lookup.get(change.attributeName);
    if (def?.kind !== "range") return next;
    const atDefault =
      (change.min === null || change.min === def.min) &&
      (change.max === null || change.max === def.max);
    if (atDefault) delete next[change.attributeName];
    else
      next[change.attributeName] = {
        kind: "range",
        min: change.min,
        max: change.max,
      };
    return next;
  }

  if (change.kind === "set-boolean") {
    if (change.value)
      next[change.attributeName] = { kind: "boolean", value: true };
    else delete next[change.attributeName];
    return next;
  }

  return next;
}

// ---------------------------------------------------------------------------
// Counters / utilities
// ---------------------------------------------------------------------------

export function countActiveFilters(state: FilterState): number {
  let n = 0;
  for (const v of Object.values(state)) {
    if (v.kind === "text") n += v.values.length;
    else if (v.kind === "range") n += 1;
    else if (v.kind === "boolean") n += 1;
  }
  return n;
}

/**
 * Active-pill data: one entry per filter chip shown above the grid.
 * Family/specific values are labeled via the def metadata so the UI doesn't
 * need to re-look up display strings.
 */
export type ActiveFilterPill = {
  attributeName: string;
  /** "text" pills show one entry per value; "range" / "boolean" are single. */
  kind: "text" | "range" | "boolean";
  value: string;
  label: string;
};

export function activeFilterPills(
  state: FilterState,
  defs: FilterDef[],
): ActiveFilterPill[] {
  const pills: ActiveFilterPill[] = [];
  const textLabelLookup = new Map<string, string>();
  for (const d of defs) {
    if (d.kind !== "text") continue;
    const collect = (attr: string, opts: TextFilterDef["values"]) => {
      for (const v of opts) {
        textLabelLookup.set(`${attr}::${v.value}`, v.label);
        if (v.children) {
          for (const c of v.children) {
            const childAttr = d.specificAttribute ?? attr;
            textLabelLookup.set(`${childAttr}::${c.value}`, c.label);
          }
        }
      }
    };
    collect(d.attributeName, d.values);
  }

  for (const [attr, value] of Object.entries(state)) {
    if (value.kind === "text") {
      for (const v of value.values) {
        pills.push({
          attributeName: attr,
          kind: "text",
          value: v,
          label: textLabelLookup.get(`${attr}::${v}`) ?? v,
        });
      }
    } else if (value.kind === "range") {
      const def = defs.find(
        (d) => d.kind === "range" && d.attributeName === attr,
      );
      const unit = def?.kind === "range" ? def.unit : null;
      const fmt = (n: number | null, fallback: number) =>
        `${n ?? fallback}${unit ? unit : ""}`;
      const defMin = def?.kind === "range" ? def.min : 0;
      const defMax = def?.kind === "range" ? def.max : 0;
      pills.push({
        attributeName: attr,
        kind: "range",
        value: "range",
        label: `${fmt(value.min, defMin)}–${fmt(value.max, defMax)}`,
      });
    } else if (value.kind === "boolean" && value.value) {
      const def = defs.find(
        (d) => d.kind === "boolean" && d.attributeName === attr,
      );
      pills.push({
        attributeName: attr,
        kind: "boolean",
        value: "true",
        label: def?.displayLabel ?? attr,
      });
    }
  }
  return pills;
}
