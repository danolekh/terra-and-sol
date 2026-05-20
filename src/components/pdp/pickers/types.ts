import type { Picker, PickerOption } from "#/lib/loaders";

export type { Picker, PickerOption };

// Per-option state computed on the client from the live URL selection.
// Lives next to the picker types because every renderer needs it.
export type OptionState = "available" | "cross-compatible";

export type RenderedOption = PickerOption & { state: OptionState };

// Optional per-option metadata that some pickers (e.g. SizeCardPicker) use
// to show prices and sub-labels. Built on the consumer side from variant
// data — falls back to undefined for pickers that don't need it.
export type PickerOptionMeta = {
  price?: string;
  subLabel?: string;
};

export type PickerProps = {
  picker: Picker;
  selected: string;
  states: Record<string, OptionState>;
  onChange: (value: string) => void;
  onHoverValue?: (value: string) => void;
  optionMeta?: Record<string, PickerOptionMeta>;
};
