import { cn } from "#/lib/utils";

export function Stepper({
  value,
  onChange,
  min = 1,
  max = 99,
  className,
}: {
  value: number;
  onChange: (n: number) => void;
  min?: number;
  max?: number;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "inline-flex items-center rounded-[2px] border border-line bg-paper text-navy",
        className,
      )}
    >
      <button
        type="button"
        onClick={() => onChange(Math.max(min, value - 1))}
        aria-label="Decrease quantity"
        className="size-12 cursor-pointer text-lg leading-none transition-colors hover:text-terra disabled:opacity-40"
        disabled={value <= min}
      >
        −
      </button>
      <span className="min-w-8 text-center text-sm tabular-nums">
        {value}
      </span>
      <button
        type="button"
        onClick={() => onChange(Math.min(max, value + 1))}
        aria-label="Increase quantity"
        className="size-12 cursor-pointer text-lg leading-none transition-colors hover:text-terra disabled:opacity-40"
        disabled={value >= max}
      >
        +
      </button>
    </div>
  );
}

export function StepperSmall({
  value,
  onChange,
  min = 1,
  max = 99,
  className,
}: {
  value: number;
  onChange: (n: number) => void;
  min?: number;
  max?: number;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "inline-flex h-7 items-center rounded-full border border-line bg-paper px-1 text-navy",
        className,
      )}
    >
      <button
        type="button"
        onClick={() => onChange(Math.max(min, value - 1))}
        aria-label="Decrease quantity"
        className="size-5 cursor-pointer text-sm leading-none"
        disabled={value <= min}
      >
        −
      </button>
      <span className="min-w-6 text-center text-xs tabular-nums">
        {value}
      </span>
      <button
        type="button"
        onClick={() => onChange(Math.min(max, value + 1))}
        aria-label="Increase quantity"
        className="size-5 cursor-pointer text-sm leading-none"
        disabled={value >= max}
      >
        +
      </button>
    </div>
  );
}
