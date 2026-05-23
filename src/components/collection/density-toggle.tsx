import { cn } from "#/lib/utils";

export type Density = "editorial" | "comfortable" | "compact";

export function DensityToggle({
  value,
  onChange,
  className,
}: {
  value: Density;
  onChange: (v: Density) => void;
  className?: string;
}) {
  return (
    <div
      className={cn("inline-flex gap-1.5 items-center", className)}
      role="radiogroup"
      aria-label="Grid density"
    >
      {(
        [
          { v: "editorial", lines: 2 },
          { v: "comfortable", lines: 3 },
          { v: "compact", lines: 4 },
        ] as const
      ).map(({ v, lines }) => (
        <button
          key={v}
          type="button"
          role="radio"
          aria-checked={value === v}
          aria-label={v}
          onClick={() => onChange(v)}
          className={cn(
            "size-7 p-0 bg-transparent border-none flex items-center justify-center cursor-pointer transition-opacity",
            value === v ? "text-navy opacity-100" : "text-ink-soft opacity-45",
          )}
        >
          <DensitySvg lines={lines} />
        </button>
      ))}
    </div>
  );
}

function DensitySvg({ lines }: { lines: number }) {
  const w = 16;
  const h = 14;
  const cellW = (w - 2 * (lines - 1)) / lines;
  return (
    <svg width={w} height={h} aria-hidden>
      {Array.from({ length: lines }).map((_, i) => (
        <rect
          key={i}
          x={i * (cellW + 2)}
          y={0}
          width={cellW}
          height={h}
          rx={1}
          fill="currentColor"
        />
      ))}
    </svg>
  );
}
