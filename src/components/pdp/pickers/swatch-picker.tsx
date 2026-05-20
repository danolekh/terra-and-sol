import { cn } from "#/lib/utils";
import type { PickerProps } from "./types";

export function SwatchPicker({
  picker,
  selected,
  states,
  onChange,
  onHoverValue,
}: PickerProps) {
  return (
    <div>
      <div className="eyebrow flex items-baseline gap-2">
        <span>{picker.displayLabel} ·</span>
        <span className="font-display italic text-[14px] text-navy normal-case tracking-normal font-normal">
          {selected}
        </span>
      </div>
      <div className="mt-3 flex items-center gap-3">
        {picker.options.map((option) => {
          const state = states[option.value] ?? "available";
          const isCross = state === "cross-compatible";
          const isSelected = selected === option.value;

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
              aria-label={option.label}
              aria-pressed={isSelected}
              title={
                isCross
                  ? `${option.label} — switches other axis to match`
                  : option.label
              }
              className={cn(
                "relative size-11 rounded-full p-0 border-none bg-transparent cursor-pointer",
                isCross && "opacity-40",
              )}
            >
              <span
                className={cn(
                  "absolute rounded-full border transition-all",
                  isSelected
                    ? "-inset-1 border-navy"
                    : "inset-0 border-transparent",
                )}
                aria-hidden
              />
              <span
                className="absolute inset-1 rounded-full overflow-hidden shadow-[inset_0_0_0_1px_rgba(0,0,0,0.08)]"
                style={{
                  backgroundColor: option.dominantColorHex ?? undefined,
                  backgroundImage: option.swatch?.blurDataUri
                    ? `url(${option.swatch.blurDataUri})`
                    : undefined,
                  backgroundSize: "cover",
                  backgroundPosition: "center",
                }}
              >
                {option.swatch ? (
                  <img
                    src={option.swatch.src}
                    srcSet={option.swatch.srcSet || undefined}
                    sizes="44px"
                    alt=""
                    loading="lazy"
                    decoding="async"
                    className="h-full w-full object-cover"
                  />
                ) : null}
                {isCross && (
                  <span
                    aria-hidden
                    className="pointer-events-none absolute inset-x-[-20%] top-1/2 h-px -translate-y-1/2 rotate-45 bg-foreground/70"
                  />
                )}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
