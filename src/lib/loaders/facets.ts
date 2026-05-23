import { eq } from "drizzle-orm";
import { categoryFacetIndexes } from "#/db/schema";
import { computeFacetCounts } from "#/lib/filters/compute";
import type { Db } from "#/lib/filters/build";
import type {
  BooleanFilterDef,
  FacetCounts,
  FacetIndexPayload,
  FilterDef,
  FilterSelections,
  FilterState,
  FilterValueOption,
  TextFilterDef,
} from "#/lib/filters/types";

/**
 * Loads the persisted facet-index payload for a category. Returns null if
 * the category has not been indexed yet (e.g. a fresh seed run hasn't been
 * paired with `refreshFacetIndex`).
 */
export async function loadFacetIndex(
  db: Db,
  categoryId: string,
): Promise<FacetIndexPayload | null> {
  const [row] = await db
    .select({ payload: categoryFacetIndexes.payload })
    .from(categoryFacetIndexes)
    .where(eq(categoryFacetIndexes.categoryId, categoryId))
    .limit(1);
  return row?.payload ?? null;
}

/**
 * Converts the URL-derived FilterState (keyed by either family or specific
 * attribute — never both for a given axis) into the flat keyed selection
 * map that `computeFacetCounts` consumes. Range filters are skipped: the
 * v1 bitmap index doesn't track numeric ranges as discrete chips.
 */
export function filterStateToSelections(state: FilterState): FilterSelections {
  const out: FilterSelections = {};
  for (const [attr, value] of Object.entries(state)) {
    if (value.kind === "text") {
      if (value.values.length > 0) out[attr] = [...value.values];
    } else if (value.kind === "boolean" && value.value) {
      out[attr] = ["true"];
    }
  }
  return out;
}

/**
 * Returns a new def list with per-value `count` populated from the facet
 * counts payload.
 *
 * Family-relaxed children: per the URL contract in `url.ts`, selecting a
 * specific value (e.g. `color=Indigo Bloom`) *clears* any active family
 * selection on the same axis (e.g. `colorFamily=blue`). So when the user
 * has `colorFamily=blue` active and is viewing the specifics under a
 * different family root (e.g. expanded "red"), the count we display must
 * reflect what they'd actually get *after* clicking — i.e. with the
 * `colorFamily=blue` selection relaxed out. We do that by running
 * `computeFacetCounts` a second time without the family axis, lazily and
 * only for axes that actually have a selection.
 */
export function attachCounts(
  defs: FilterDef[],
  counts: FacetCounts,
  payload: FacetIndexPayload,
  selections: FilterSelections,
): FilterDef[] {
  const relaxedByFamilyAttr = new Map<string, FacetCounts>();
  const relaxedFor = (familyAttr: string): FacetCounts => {
    let r = relaxedByFamilyAttr.get(familyAttr);
    if (!r) {
      const rest: FilterSelections = { ...selections };
      delete rest[familyAttr];
      r = computeFacetCounts(payload, rest);
      relaxedByFamilyAttr.set(familyAttr, r);
    }
    return r;
  };

  return defs.map((def): FilterDef => {
    if (def.kind === "boolean") {
      const trueCount = counts.facets[def.attributeName]?.["true"];
      if (!trueCount) return def;
      const result: BooleanFilterDef = { ...def, count: trueCount };
      return result;
    }
    if (def.kind !== "text") return def;
    const familyAttr = def.attributeName;
    const specAttr = def.specificAttribute;
    const familyFacet = counts.facets[familyAttr] ?? {};
    const specificFacet = specAttr ? (counts.facets[specAttr] ?? {}) : null;
    const selectedFamilies = new Set(selections[familyAttr] ?? []);
    const hasFamilySelection = selectedFamilies.size > 0;

    const values: FilterValueOption[] = def.values.map((v) => {
      const familyRootSelected = selectedFamilies.has(v.value);
      // If a family selection exists and *this* root isn't the selected one,
      // clicking a child specific would clear the family axis. Show the
      // post-click count by relaxing the family axis when scoring children.
      const useRelaxedChildren =
        hasFamilySelection && !familyRootSelected && !!specAttr;

      const next: FilterValueOption = {
        value: v.value,
        label: v.label,
        swatchHex: v.swatchHex,
        count: familyFacet[v.value],
      };
      if (v.children) {
        const childFacet = useRelaxedChildren
          ? (relaxedFor(familyAttr).facets[specAttr!] ?? {})
          : (specificFacet ?? {});
        next.children = v.children.map((c) => ({
          value: c.value,
          label: c.label,
          swatchHex: c.swatchHex,
          count: childFacet[c.value],
        }));
      }
      return next;
    });

    const result: TextFilterDef = { ...def, values };
    return result;
  });
}
