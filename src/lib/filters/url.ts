import type { FilterDef, FilterState, TextFilterDef } from "./types";

/**
 * URL search ⇄ FilterState. The schema for /collection/$slug is loose —
 * unknown keys pass through validateSearch and are matched against `defs`
 * here. Conventions (also used by the sidebar):
 *
 *   ?<text-attr>=a&<text-attr>=b   text/family multi-select (repeated key)
 *   ?<numeric-attr>Min=N           range lower bound
 *   ?<numeric-attr>Max=N           range upper bound
 *   ?<boolean-attr>=true           boolean (omit when false)
 *
 * Values are stored verbatim — no comma is treated as a delimiter, so values
 * containing commas (e.g. "Wheel-thrown, unglazed exterior") round-trip
 * cleanly. TanStack Router accepts both `?k=a&k=b` (array) and `?k=v`
 * (string) shapes; serializeFilters emits an array when there's more than
 * one value, and a plain string otherwise.
 *
 * A text def with `specificAttribute` (e.g. colorFamily/color) accepts BOTH
 * `?colorFamily=blue` and `?color=Indigo+Bloom`; both can coexist in the URL
 * so the picker can show "family minus one specific" by listing the union
 * of the family-implied children and the specific selections. See
 * `applyFilterChange` for the transitions between the two URL forms.
 */

const MIN = "Min";
const MAX = "Max";

type SearchValue = string | string[] | boolean | undefined;
type SearchRecord = Record<string, SearchValue>;

function readMulti(v: SearchValue): string[] {
  if (v === undefined) return [];
  if (typeof v === "boolean") return [v ? "true" : "false"];
  if (Array.isArray(v)) return v.flatMap(readMulti);
  const t = v.trim();
  return t.length > 0 ? [t] : [];
}

function readNumber(v: SearchValue): number | null {
  if (v === undefined) return null;
  if (typeof v === "boolean") return v ? 1 : 0;
  if (Array.isArray(v)) return readNumber(v[0]);
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

function isTrue(v: SearchValue): boolean {
  if (v === undefined) return false;
  if (typeof v === "boolean") return v;
  if (Array.isArray(v)) return v.length > 0 && isTrue(v[0]);
  return v === "true";
}

export function parseFiltersFromSearch(
  search: SearchRecord,
  defs: FilterDef[],
): FilterState {
  const state: FilterState = {};
  for (const def of defs) {
    if (def.kind === "text") {
      const family = readMulti(search[def.attributeName]);
      const specific = def.specificAttribute
        ? readMulti(search[def.specificAttribute])
        : [];
      if (family.length > 0 && specific.length > 0 && def.specificAttribute) {
        // Both URL forms present (edge case — manual URL). Collapse to
        // specifics-only by expanding the family into its children, then
        // union with the existing specific selections. Keeps the bitmap
        // count and the SQL grid consistent (both interpret as a single
        // OR-list on the specific attribute).
        const expanded = expandFamiliesToChildren(def, family);
        const merged = unique([...specific, ...expanded]);
        state[def.specificAttribute] = { kind: "text", values: merged };
      } else if (family.length > 0) {
        state[def.attributeName] = { kind: "text", values: family };
      } else if (specific.length > 0 && def.specificAttribute) {
        state[def.specificAttribute] = { kind: "text", values: specific };
      }
    } else if (def.kind === "range") {
      const min = readNumber(search[`${def.attributeName}${MIN}`]);
      const max = readNumber(search[`${def.attributeName}${MAX}`]);
      if (min !== null || max !== null) {
        state[def.attributeName] = { kind: "range", min, max };
      }
    } else if (def.kind === "boolean") {
      if (isTrue(search[def.attributeName])) {
        state[def.attributeName] = { kind: "boolean", value: true };
      }
    }
  }
  return state;
}

export function serializeFilters(
  state: FilterState,
  defs: FilterDef[],
): Record<string, string | string[]> {
  const out: Record<string, string | string[]> = {};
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
      out[name] = value.values.length === 1 ? value.values[0] : value.values;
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
 * Returns the union of child values for the given family roots. Reads the
 * children list off the def's `values[i].children` (populated by
 * `buildFilterDefs`). Order is preserved by family-root order then child
 * order; duplicates would be impossible since families partition values.
 */
export function expandFamiliesToChildren(
  def: TextFilterDef,
  familyValues: readonly string[],
): string[] {
  if (!def.specificAttribute || familyValues.length === 0) return [];
  const selected = new Set(familyValues);
  const out: string[] = [];
  for (const v of def.values) {
    if (!selected.has(v.value)) continue;
    for (const c of v.children ?? []) out.push(c.value);
  }
  return out;
}

/**
 * Returns the set of family roots in this def whose children include the
 * given specific value. Usually a single root — the catalog partitions
 * specifics — but the helper handles the general case.
 */
function familyRootsForSpecific(
  def: TextFilterDef,
  specific: string,
): string[] {
  const out: string[] = [];
  for (const v of def.values) {
    if ((v.children ?? []).some((c) => c.value === specific)) out.push(v.value);
  }
  return out;
}

export function applyFilterChange(
  state: FilterState,
  defs: FilterDef[],
  change: FilterChange,
): FilterState {
  if (change.kind === "clear-all") return {};
  const next: FilterState = { ...state };
  const defByAttr = new Map<string, FilterDef>();
  for (const d of defs) {
    defByAttr.set(d.attributeName, d);
    if (d.kind === "text" && d.specificAttribute) {
      defByAttr.set(d.specificAttribute, d);
    }
  }

  if (change.kind === "clear") {
    delete next[change.attributeName];
    const def = defByAttr.get(change.attributeName);
    if (def?.kind === "text" && def.specificAttribute) {
      // Clearing one half of a family/specific pair clears both — the chip
      // pill the user clicked might be either, and "clear this axis" means
      // "leave nothing about Color/Size/Technique/etc. set".
      if (change.attributeName === def.attributeName) {
        delete next[def.specificAttribute];
      } else {
        delete next[def.attributeName];
      }
    }
    return next;
  }

  if (change.kind === "toggle-text") {
    return applyToggleText(next, defByAttr, change.attributeName, change.value);
  }

  if (change.kind === "set-text") {
    if (change.values.length === 0) delete next[change.attributeName];
    else next[change.attributeName] = { kind: "text", values: change.values };
    return next;
  }

  if (change.kind === "set-range") {
    const def = defByAttr.get(change.attributeName);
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

function readTextValues(state: FilterState, attr: string): string[] {
  const cur = state[attr];
  return cur?.kind === "text" ? [...cur.values] : [];
}

function setTextValues(
  state: FilterState,
  attr: string,
  values: readonly string[],
): void {
  if (values.length === 0) delete state[attr];
  else state[attr] = { kind: "text", values: [...values] };
}

function applyToggleText(
  next: FilterState,
  defByAttr: Map<string, FilterDef>,
  attr: string,
  value: string,
): FilterState {
  const def = defByAttr.get(attr);

  // Plain text axis (no family hierarchy): straightforward toggle.
  if (def?.kind !== "text" || !def.specificAttribute) {
    const cur = readTextValues(next, attr);
    const after = cur.includes(value)
      ? cur.filter((v) => v !== value)
      : [...cur, value];
    setTextValues(next, attr, after);
    return next;
  }

  const familyAttr = def.attributeName;
  const specAttr = def.specificAttribute;

  if (attr === familyAttr) {
    // Toggling a family chip. Effective selection = family directly in URL
    // OR every child of this family is in the specific URL list.
    const familyList = readTextValues(next, familyAttr);
    const specList = readTextValues(next, specAttr);
    const childValues = expandFamiliesToChildren(def, [value]);
    const familyDirect = familyList.includes(value);
    const allChildrenIn =
      childValues.length > 0 && childValues.every((c) => specList.includes(c));

    if (familyDirect || allChildrenIn) {
      // Deselect: remove from both URL forms.
      setTextValues(
        next,
        familyAttr,
        familyList.filter((v) => v !== value),
      );
      setTextValues(
        next,
        specAttr,
        specList.filter((v) => !childValues.includes(v)),
      );
    } else {
      // Select: add to family list. Any specifics already present for this
      // family become redundant; drop them so the URL stays compact.
      setTextValues(next, familyAttr, [...familyList, value]);
      setTextValues(
        next,
        specAttr,
        specList.filter((v) => !childValues.includes(v)),
      );
    }
    return next;
  }

  if (attr === specAttr) {
    // Toggling a specific child. If a family root that contains this child
    // is currently in family-form, "expand" that family into specifics so
    // we can subtract just this one.
    const familyList = readTextValues(next, familyAttr);
    const specList = readTextValues(next, specAttr);
    const enclosingFamilies = familyRootsForSpecific(def, value).filter((f) =>
      familyList.includes(f),
    );

    if (enclosingFamilies.length > 0) {
      // Expand each enclosing family into the spec list, then drop those
      // families from the family list.
      const expanded = expandFamiliesToChildren(def, enclosingFamilies);
      const remainingFamilies = familyList.filter(
        (f) => !enclosingFamilies.includes(f),
      );
      const merged = unique([...specList, ...expanded]);
      // Now flip `value` in the merged list.
      const flipped = merged.includes(value)
        ? merged.filter((v) => v !== value)
        : [...merged, value];
      setTextValues(next, familyAttr, remainingFamilies);
      setTextValues(next, specAttr, flipped);
      return next;
    }

    // No enclosing family selected — straightforward toggle on specifics.
    const after = specList.includes(value)
      ? specList.filter((v) => v !== value)
      : [...specList, value];
    setTextValues(next, specAttr, after);
    return next;
  }

  // Unknown attr — no-op.
  return next;
}

function unique(values: readonly string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const v of values) {
    if (!seen.has(v)) {
      seen.add(v);
      out.push(v);
    }
  }
  return out;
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
