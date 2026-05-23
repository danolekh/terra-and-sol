import { cn } from "#/lib/utils";

export type StepId = "bag" | "delivery" | "payment" | "review";

export const STEPS: ReadonlyArray<{ id: StepId; label: string; num: string }> = [
  { id: "bag", label: "Bag", num: "01" },
  { id: "delivery", label: "Delivery", num: "02" },
  { id: "payment", label: "Payment", num: "03" },
  { id: "review", label: "Review", num: "04" },
];

type Props = {
  current: StepId;
  // Step ids the user is allowed to navigate to right now (validation-gated).
  reachable: ReadonlySet<StepId>;
  onJump: (step: StepId) => void;
};

export function Stepper({ current, reachable, onJump }: Props) {
  const currentIdx = STEPS.findIndex((s) => s.id === current);
  return (
    <div className="grid grid-cols-4 border-b border-line max-md:grid-cols-2">
      {STEPS.map((s, i) => {
        const isActive = i === currentIdx;
        const isDone = i < currentIdx;
        const isReachable = reachable.has(s.id);
        return (
          <button
            key={s.id}
            type="button"
            onClick={() => isReachable && onJump(s.id)}
            disabled={!isReachable}
            className={cn(
              "relative flex items-baseline gap-3.5 border-0 bg-transparent px-0 pt-1 pb-4 text-left",
              isReachable ? "cursor-pointer" : "cursor-default",
              !isReachable && "opacity-45",
            )}
          >
            <span
              className={cn(
                "font-mono text-[11px] font-semibold tracking-[0.1em]",
                isActive ? "text-terra" : "text-ink-soft",
              )}
            >
              {isDone ? "✓" : s.num}
            </span>
            <span
              className={cn(
                "font-display text-[28px] font-medium leading-none tracking-[-0.02em]",
                isActive ? "italic text-navy" : "text-ink-soft",
              )}
            >
              {s.label}
            </span>
            {isActive && (
              <span
                aria-hidden
                className="absolute -bottom-px left-0 right-3 h-0.5 bg-terra"
              />
            )}
          </button>
        );
      })}
    </div>
  );
}
