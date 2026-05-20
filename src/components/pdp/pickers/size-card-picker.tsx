import { cn } from "#/lib/utils";
import type { PickerProps } from "./types";

export function SizeCardPicker({
  picker,
  selected,
  states,
  onChange,
  onHoverValue,
  optionMeta,
}: PickerProps) {
  return (
    <div>
      <div className="eyebrow flex items-baseline gap-2 mb-3">
        <span>{picker.displayLabel} ·</span>
        <span className="font-display italic text-[14px] text-navy normal-case tracking-normal font-normal">
          {selected}
        </span>
      </div>
      <div className="grid grid-cols-3 gap-2.5 max-md:grid-cols-2">
        {picker.options.map((option) => {
          const state = states[option.value] ?? "available";
          const isCross = state === "cross-compatible";
          const isSelected = selected === option.value;
          const meta = optionMeta?.[option.value];

          return (
            <button
              key={option.value}
              type="button"
              onClick={() => onChange(option.value)}
              onPointerEnter={
                onHoverValue ? () => onHoverValue(option.value) : undefined
              }
              onFocus={
                onHoverValue ? () => onHoverValue(option.value) : undefined
              }
              aria-pressed={isSelected}
              title={
                isCross
                  ? `${option.label} — switches other axis to match`
                  : option.label
              }
              className={cn(
                "rounded-[2px] px-3 py-3.5 text-left cursor-pointer transition-all",
                isSelected
                  ? "bg-navy text-cream border border-navy"
                  : "bg-paper text-navy border border-line hover:border-navy",
                isCross && "opacity-50",
              )}
            >
              <div className="font-display text-[17px] leading-tight mb-1">
                {option.label}
              </div>
              {meta?.subLabel && (
                <div
                  className={cn(
                    "text-[10.5px] tracking-[0.06em]",
                    isSelected ? "text-cream/70" : "text-ink-soft",
                  )}
                >
                  {meta.subLabel}
                </div>
              )}
              {meta?.price && (
                <div
                  className={cn(
                    "text-[12px] mt-1.5 font-semibold",
                    isSelected ? "text-gold-soft" : "text-terra",
                  )}
                >
                  {meta.price}
                </div>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}
