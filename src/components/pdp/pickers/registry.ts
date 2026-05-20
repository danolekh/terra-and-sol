import type { FC } from "react";
import { PillPicker } from "./pill-picker";
import { SwatchPicker } from "./swatch-picker";
import { SizeCardPicker } from "./size-card-picker";
import type { PickerProps } from "./types";

// Map of rendererKey (from category_attributes.renderer_key) to the React
// component that renders that picker. Adding a new picker = drop a file
// next to this one, add an entry here, and set rendererKey in the relevant
// seed script. No other site of use changes.
//
// `pill` is the safe fallback when an unknown key arrives from the DB
// (e.g. a row written by a newer seed against an older client bundle).
export const PICKERS: Record<string, FC<PickerProps>> = {
  swatch: SwatchPicker,
  "size-card": SizeCardPicker,
  pill: PillPicker,
};

export const FALLBACK_PICKER = PillPicker;

export function resolvePicker(rendererKey: string): FC<PickerProps> {
  // Special-case the size axis: if the renderer key is the generic
  // "pill" but the attribute is the size one, prefer the size-card UI.
  // We can't see the attribute name here — that switch happens in the
  // PDP via attributeName === "size" → "size-card" before calling.
  return PICKERS[rendererKey] ?? FALLBACK_PICKER;
}
