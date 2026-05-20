import {
  and,
  full,
  fromBase64,
  or,
  popcount,
  popcountAnd,
} from "./bitmap";
import type {
  FacetCounts,
  FacetIndexPayload,
  FilterSelections,
} from "./types";

export type HydratedFacetIndex = {
  payload: FacetIndexPayload;
  size: number;
  masks: Map<string, Map<string, Uint8Array>>;
};

export function hydrateFacetIndex(
  payload: FacetIndexPayload,
): HydratedFacetIndex {
  const size = payload.totalProducts;
  const masks = new Map<string, Map<string, Uint8Array>>();
  for (const attr of payload.attributes) {
    const byKey = new Map<string, Uint8Array>();
    for (const v of attr.values) {
      byKey.set(v.key, fromBase64(v.productMask, size));
    }
    masks.set(attr.name, byKey);
  }
  return { payload, size, masks };
}

function familyMask(
  hydrated: HydratedFacetIndex,
  attrName: string,
  selectedValues: string[],
): Uint8Array | null {
  if (selectedValues.length === 0) return null;
  const byKey = hydrated.masks.get(attrName);
  if (!byKey) return null;
  let acc: Uint8Array | null = null;
  for (const v of selectedValues) {
    const m = byKey.get(v);
    if (!m) continue;
    acc = acc === null ? m.slice() : or(acc, m);
  }
  return acc;
}

export function computeFacetCounts(
  payload: FacetIndexPayload,
  selections: FilterSelections,
): FacetCounts {
  const hydrated = hydrateFacetIndex(payload);
  const { size } = hydrated;

  const ALL = full(size);

  const familyMasks = new Map<string, Uint8Array>();
  for (const attr of payload.attributes) {
    const sel = selections[attr.name] ?? [];
    const m = familyMask(hydrated, attr.name, sel);
    if (m !== null) familyMasks.set(attr.name, m);
  }

  let filtered = ALL;
  for (const m of familyMasks.values()) filtered = and(filtered, m);
  const filteredCount = popcount(filtered);

  const facets: Record<string, Record<string, ReturnType<typeof valueDisplay>>> =
    {};

  function relaxedMask(excludeAttr: string): Uint8Array {
    let acc = ALL;
    for (const [name, m] of familyMasks) {
      if (name === excludeAttr) continue;
      acc = and(acc, m);
    }
    return acc;
  }

  function valueDisplay(
    valueMask: Uint8Array,
    isFamilySelected: boolean,
    isValueSelected: boolean,
    relaxed: Uint8Array,
  ) {
    const inFiltered = popcountAnd(filtered, valueMask);
    if (!isFamilySelected) {
      return { kind: "count" as const, value: inFiltered };
    }
    if (isValueSelected) {
      return { kind: "selected" as const, value: inFiltered };
    }
    const inRelaxed = popcountAnd(relaxed, valueMask);
    return { kind: "delta" as const, plus: inRelaxed - inFiltered };
  }

  for (const attr of payload.attributes) {
    const sel = new Set(selections[attr.name] ?? []);
    const isFamilySelected = familyMasks.has(attr.name);
    const relaxed = isFamilySelected ? relaxedMask(attr.name) : filtered;
    const byKey = hydrated.masks.get(attr.name)!;
    const out: Record<string, ReturnType<typeof valueDisplay>> = {};
    for (const v of attr.values) {
      const mask = byKey.get(v.key)!;
      out[v.key] = valueDisplay(
        mask,
        isFamilySelected,
        sel.has(v.key),
        relaxed,
      );
    }
    facets[attr.name] = out;
  }

  return { filteredCount, facets };
}

export function filteredProductIds(
  payload: FacetIndexPayload,
  selections: FilterSelections,
): string[] {
  const hydrated = hydrateFacetIndex(payload);
  const { size } = hydrated;
  let filtered = full(size);
  for (const attr of payload.attributes) {
    const sel = selections[attr.name] ?? [];
    const m = familyMask(hydrated, attr.name, sel);
    if (m !== null) filtered = and(filtered, m);
  }
  const out: string[] = [];
  for (let i = 0; i < size; i++) {
    if (filtered[i >> 3] & (1 << (i & 7))) out.push(payload.productIds[i]);
  }
  return out;
}
