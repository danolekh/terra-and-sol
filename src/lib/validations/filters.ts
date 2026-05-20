import type { FilterSelections } from "#/lib/filters/types";

const FAMILY_SEP = ";";
const ATTR_SEP = ":";
const VALUE_SEP = ",";

export function parseFilterParam(raw: string | undefined): FilterSelections {
  if (!raw) return {};
  const out: FilterSelections = {};
  for (const segment of raw.split(FAMILY_SEP)) {
    if (!segment) continue;
    const sepAt = segment.indexOf(ATTR_SEP);
    if (sepAt <= 0) continue;
    const name = segment.slice(0, sepAt);
    const values = segment
      .slice(sepAt + 1)
      .split(VALUE_SEP)
      .map((v) => v.trim())
      .filter((v) => v.length > 0);
    if (values.length === 0) continue;
    if (out[name]) {
      out[name].push(...values);
    } else {
      out[name] = values;
    }
  }
  return out;
}

export function serializeFilterParam(sel: FilterSelections): string | undefined {
  const parts: string[] = [];
  for (const [name, values] of Object.entries(sel)) {
    if (!values || values.length === 0) continue;
    parts.push(`${name}${ATTR_SEP}${values.join(VALUE_SEP)}`);
  }
  return parts.length === 0 ? undefined : parts.join(FAMILY_SEP);
}

