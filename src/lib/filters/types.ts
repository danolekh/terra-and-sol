import type {
  FacetIndexPayload,
  FacetIndexAttribute,
  FacetIndexValue,
} from "#/db/schema/facets";

export type { FacetIndexPayload, FacetIndexAttribute, FacetIndexValue };

export type FilterSelections = Record<string, string[]>;

export type FacetValueDisplay =
  | { kind: "count"; value: number }
  | { kind: "selected"; value: number }
  | { kind: "delta"; plus: number };

export type FacetCounts = {
  filteredCount: number;
  facets: Record<string, Record<string, FacetValueDisplay>>;
};
