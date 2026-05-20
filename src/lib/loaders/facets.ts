import { eq } from "drizzle-orm";
import { categoryFacetIndexes } from "#/db/schema";
import type { Db } from "#/lib/filters/build";
import type {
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
 * counts payload. For family axes (`def.specificAttribute` is set), child
 * counts are looked up under the specific attribute's facet map.
 */
export function attachCounts(
  defs: FilterDef[],
  counts: FacetCounts,
): FilterDef[] {
  return defs.map((def): FilterDef => {
    if (def.kind !== "text") return def;
    const familyFacet = counts.facets[def.attributeName] ?? {};
    const specificFacet = def.specificAttribute
      ? (counts.facets[def.specificAttribute] ?? {})
      : null;

    const values: FilterValueOption[] = def.values.map((v) => {
      const next: FilterValueOption = {
        value: v.value,
        label: v.label,
        swatchHex: v.swatchHex,
        count: familyFacet[v.value],
      };
      if (v.children) {
        next.children = v.children.map((c) => ({
          value: c.value,
          label: c.label,
          swatchHex: c.swatchHex,
          count: specificFacet ? specificFacet[c.value] : undefined,
        }));
      }
      return next;
    });

    const next: TextFilterDef = {
      ...def,
      values,
    };
    return next;
  });
}
