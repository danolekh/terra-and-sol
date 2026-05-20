import { Button } from "#/components/ui/button";
import { cn } from "#/lib/utils";
import type { PickerProps } from "./types";

export function PillPicker({
  picker,
  selected,
  states,
  onChange,
  onHoverValue,
}: PickerProps) {
  return (
    <div>
      <span className="text-xs uppercase tracking-widest text-muted-foreground">
        {picker.displayLabel}
      </span>
      <div className="mt-3 flex items-center gap-2">
        {picker.options.map((option) => {
          const state = states[option.value] ?? "available";
          const isSelected = selected === option.value;
          const isCross = state === "cross-compatible" && !isSelected;

          return (
            <Button
              key={option.value}
              variant={isSelected ? "primary" : "outline"}
              size="sm"
              className={cn(
                "px-6",
                isCross && "opacity-50 line-through",
              )}
              onClick={() => onChange(option.value)}
              onPointerEnter={
                onHoverValue ? () => onHoverValue(option.value) : undefined
              }
              onFocus={
                onHoverValue ? () => onHoverValue(option.value) : undefined
              }
              title={
                isCross
                  ? `${option.label} — switches other axis to match`
                  : option.label
              }
            >
              {option.label}
            </Button>
          );
        })}
      </div>
    </div>
  );
}
