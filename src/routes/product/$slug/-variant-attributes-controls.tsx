import { resolvePicker, PICKERS } from "#/components/pdp/pickers/registry";
import type {
  OptionState,
  Picker,
  PickerOptionMeta,
} from "#/components/pdp/pickers/types";

// Thin dispatcher: pick the picker component for `picker.rendererKey` and
// hand it the live URL-driven `selected` value + per-option state map.
// All renderer-specific markup lives under src/components/pdp/pickers/.
export function VariantAttributesControls({
  picker,
  selected,
  states,
  onChange,
  onHoverValue,
  optionMeta,
}: {
  picker: Picker;
  selected: string;
  states: Record<string, OptionState>;
  onChange: (value: string) => void;
  onHoverValue?: (value: string) => void;
  optionMeta?: Record<string, PickerOptionMeta>;
}) {
  // Prefer the size-card UI for the size axis even when the DB still has
  // rendererKey=`pill` from older seeds. Color/finish keep their custom
  // renderer. Everything else falls back to whatever resolvePicker returns.
  const Component =
    picker.attributeName === "size"
      ? PICKERS["size-card"]!
      : resolvePicker(picker.rendererKey);
  return (
    <Component
      picker={picker}
      selected={selected}
      states={states}
      onChange={onChange}
      onHoverValue={onHoverValue}
      optionMeta={optionMeta}
    />
  );
}
