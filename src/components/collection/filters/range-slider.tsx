import * as React from "react";
import { useDebouncedCallback } from "use-debounce";

const COMMIT_DELAY_MS = 350;

export function RangeSlider({
  min,
  max,
  valueMin,
  valueMax,
  unit,
  step = 1,
  onChange,
}: {
  min: number;
  max: number;
  valueMin: number;
  valueMax: number;
  unit?: string | null;
  step?: number;
  onChange: (lo: number, hi: number) => void;
}) {
  // Local state holds the *visible* slider position. We commit upstream
  // (which is a URL update + server roundtrip) only after the user stops
  // dragging for a moment — the chip moves immediately so the UI stays
  // responsive even as the grid refetches.
  const [local, setLocal] = React.useState({ lo: valueMin, hi: valueMax });

  // Re-sync from props when the parent's value changes from somewhere else
  // (initial load, sibling filter changes, clear-all, etc.). We don't want
  // this to fight in-flight local drags, so only sync when the prop pair
  // differs from what we last sent.
  const lastCommitted = React.useRef({ lo: valueMin, hi: valueMax });
  React.useEffect(() => {
    if (
      valueMin !== lastCommitted.current.lo ||
      valueMax !== lastCommitted.current.hi
    ) {
      setLocal({ lo: valueMin, hi: valueMax });
      lastCommitted.current = { lo: valueMin, hi: valueMax };
    }
  }, [valueMin, valueMax]);

  const debouncedCommit = useDebouncedCallback((lo: number, hi: number) => {
    lastCommitted.current = { lo, hi };
    onChange(lo, hi);
  }, COMMIT_DELAY_MS);

  const handleChange = (lo: number, hi: number) => {
    setLocal({ lo, hi });
    debouncedCommit(lo, hi);
  };

  const range = Math.max(max - min, 1);
  const pctLo = ((local.lo - min) / range) * 100;
  const pctHi = ((local.hi - min) / range) * 100;
  const fmt = (n: number) =>
    unit === "$" ? `$${n}` : unit ? `${n}${unit}` : String(n);
  return (
    <div>
      <div className="flex justify-between items-center mb-3.5 text-[12px] text-ink-soft font-mono">
        <span>{fmt(local.lo)}</span>
        <span>
          {fmt(local.hi)}
          {local.hi === max ? "+" : ""}
        </span>
      </div>
      <div className="relative h-8">
        <div
          aria-hidden
          className="absolute left-0 right-0 top-3.5 h-1 bg-cream-warm rounded-full"
        />
        <div
          aria-hidden
          className="absolute top-3.5 h-1 bg-terra rounded-full"
          style={{ left: `${pctLo}%`, right: `${100 - pctHi}%` }}
        />
        <input
          type="range"
          min={min}
          max={max}
          step={step}
          value={local.lo}
          onChange={(e) =>
            handleChange(
              Math.min(Number(e.target.value), local.hi - step),
              local.hi,
            )
          }
          aria-label="Minimum"
          className="terra-range absolute inset-x-0 top-0 h-8 w-full"
        />
        <input
          type="range"
          min={min}
          max={max}
          step={step}
          value={local.hi}
          onChange={(e) =>
            handleChange(
              local.lo,
              Math.max(Number(e.target.value), local.lo + step),
            )
          }
          aria-label="Maximum"
          className="terra-range absolute inset-x-0 top-0 h-8 w-full"
        />
      </div>
    </div>
  );
}
