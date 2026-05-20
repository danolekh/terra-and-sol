import { describe, expect, it } from "vitest";
import { make, set, toBase64 } from "./bitmap";
import { computeFacetCounts, filteredProductIds } from "./compute";
import type { FacetIndexPayload } from "./types";

function maskOf(size: number, indices: number[]): string {
  const bm = make(size);
  for (const i of indices) set(bm, i);
  return toBase64(bm);
}

/**
 * Mimic the bowls seed, shrunk to a graspable 6-product fixture:
 *
 * idx | product            | color           | size   | material   |
 *  0  | hand-painted INDM  | Indigo Bloom    | Medium | Stoneware  |
 *  1  | hand-painted OLVM  | Olive Branch    | Medium | Stoneware  |
 *  2  | rustic NATM        | Natural Clay    | Medium | Terracotta |
 *  3  | rustic SUNS        | Sun-Baked       | Small  | Terracotta |
 *  4  | seasalt FOAP       | Sea Foam        | Petite | Stoneware  |
 *  5  | seasalt DRFS       | Driftwood       | Small  | Stoneware  |
 *
 * Treating these as products (the variant rollup collapsed already), the
 * facet index has color (6 distinct), size (4 distinct), material (2).
 */
function fixture(): FacetIndexPayload {
  const size = 6;
  return {
    version: 1,
    totalProducts: size,
    productIds: ["p0", "p1", "p2", "p3", "p4", "p5"],
    attributes: [
      {
        name: "color",
        label: "Color",
        scope: "variant",
        dataType: "text",
        unit: null,
        displayOrder: 100,
        values: [
          { key: "Driftwood",    label: "Driftwood",    productMask: maskOf(size, [5]),    count: 1 },
          { key: "Indigo Bloom", label: "Indigo Bloom", productMask: maskOf(size, [0]),    count: 1 },
          { key: "Natural Clay", label: "Natural Clay", productMask: maskOf(size, [2]),    count: 1 },
          { key: "Olive Branch", label: "Olive Branch", productMask: maskOf(size, [1]),    count: 1 },
          { key: "Sea Foam",     label: "Sea Foam",     productMask: maskOf(size, [4]),    count: 1 },
          { key: "Sun-Baked",    label: "Sun-Baked",    productMask: maskOf(size, [3]),    count: 1 },
        ],
      },
      {
        name: "size",
        label: "Size",
        scope: "variant",
        dataType: "text",
        unit: null,
        displayOrder: 110,
        values: [
          { key: "Medium", label: "Medium", productMask: maskOf(size, [0, 1, 2]), count: 3 },
          { key: "Petite", label: "Petite", productMask: maskOf(size, [4]),       count: 1 },
          { key: "Small",  label: "Small",  productMask: maskOf(size, [3, 5]),    count: 2 },
        ],
      },
      {
        name: "material",
        label: "Material",
        scope: "product",
        dataType: "text",
        unit: null,
        displayOrder: 10,
        values: [
          { key: "Stoneware",  label: "Stoneware",  productMask: maskOf(size, [0, 1, 4, 5]), count: 4 },
          { key: "Terracotta", label: "Terracotta", productMask: maskOf(size, [2, 3]),       count: 2 },
        ],
      },
    ],
  };
}

describe("computeFacetCounts", () => {
  it("with no selections every value shows its raw count", () => {
    const out = computeFacetCounts(fixture(), {});
    expect(out.filteredCount).toBe(6);
    expect(out.facets.size.Medium).toEqual({ kind: "count", value: 3 });
    expect(out.facets.size.Small).toEqual({ kind: "count", value: 2 });
    expect(out.facets.material.Stoneware).toEqual({ kind: "count", value: 4 });
    expect(out.facets.color["Indigo Bloom"]).toEqual({ kind: "count", value: 1 });
  });

  it("cross-family AND: picking a color narrows size counts to <= filtered", () => {
    const out = computeFacetCounts(fixture(), { color: ["Indigo Bloom"] });
    expect(out.filteredCount).toBe(1);
    // Indigo Bloom is Medium → only Medium has 1, others 0.
    expect(out.facets.size.Medium).toEqual({ kind: "count", value: 1 });
    expect(out.facets.size.Small).toEqual({ kind: "count", value: 0 });
    expect(out.facets.size.Petite).toEqual({ kind: "count", value: 0 });
    // Indigo Bloom is Stoneware
    expect(out.facets.material.Stoneware).toEqual({ kind: "count", value: 1 });
    expect(out.facets.material.Terracotta).toEqual({ kind: "count", value: 0 });
  });

  it("same-family OR: other colors show +delta = products newly added", () => {
    const out = computeFacetCounts(fixture(), { color: ["Indigo Bloom"] });
    // Selected value reports its in-filtered count.
    expect(out.facets.color["Indigo Bloom"]).toEqual({ kind: "selected", value: 1 });
    // Every other color would add exactly 1 product (each color has 1 product).
    expect(out.facets.color["Olive Branch"]).toEqual({ kind: "delta", plus: 1 });
    expect(out.facets.color["Driftwood"]).toEqual({ kind: "delta", plus: 1 });
    expect(out.facets.color["Natural Clay"]).toEqual({ kind: "delta", plus: 1 });
  });

  it("multi-select within family: filtered = union of selected color masks", () => {
    const out = computeFacetCounts(fixture(), {
      color: ["Indigo Bloom", "Olive Branch"],
    });
    expect(out.filteredCount).toBe(2);
    // Both Medium and Stoneware.
    expect(out.facets.size.Medium).toEqual({ kind: "count", value: 2 });
    expect(out.facets.size.Small).toEqual({ kind: "count", value: 0 });
    expect(out.facets.material.Stoneware).toEqual({ kind: "count", value: 2 });
  });

  it("cross-family AND with same-family OR delta: combined math", () => {
    const out = computeFacetCounts(fixture(), {
      color: ["Indigo Bloom"],
      size: ["Medium"],
    });
    // Filtered = Indigo Bloom AND Medium = {p0}.
    expect(out.filteredCount).toBe(1);
    // Other colors (delta = relaxed(color) ∩ {color=v} − filtered ∩ {color=v}).
    // relaxed(color) is "products with size=Medium" = {p0,p1,p2}.
    // Olive Branch = {p1}, so 1 − 0 = +1.
    expect(out.facets.color["Olive Branch"]).toEqual({ kind: "delta", plus: 1 });
    // Driftwood = {p5}, not in relaxed → 0 − 0 = +0.
    expect(out.facets.color.Driftwood).toEqual({ kind: "delta", plus: 0 });
    // Size: family selected, "Small" not selected.
    // relaxed(size) = Indigo Bloom = {p0}. Small ∩ {p0} = {} → +0.
    expect(out.facets.size.Small).toEqual({ kind: "delta", plus: 0 });
    expect(out.facets.size.Medium).toEqual({ kind: "selected", value: 1 });
  });

  it("ignores unknown selection keys (stale URL)", () => {
    // Only unknown values in a family → that family contributes no constraint.
    const noneKnown = computeFacetCounts(fixture(), { color: ["Nonexistent"] });
    expect(noneKnown.filteredCount).toBe(6);

    // Mixed known + unknown → unknown is dropped, known applies normally.
    const mixed = computeFacetCounts(fixture(), {
      color: ["Indigo Bloom", "Nonexistent"],
    });
    expect(mixed.filteredCount).toBe(1);
    expect(mixed.facets.color["Indigo Bloom"]).toEqual({
      kind: "selected",
      value: 1,
    });
  });
});

describe("filteredProductIds", () => {
  it("returns the actual ids that satisfy the selections", () => {
    const ids = filteredProductIds(fixture(), { color: ["Indigo Bloom", "Olive Branch"] });
    expect(ids).toEqual(["p0", "p1"]);
  });

  it("returns all ids when no selections are applied", () => {
    const ids = filteredProductIds(fixture(), {});
    expect(ids).toEqual(["p0", "p1", "p2", "p3", "p4", "p5"]);
  });
});
