import * as React from "react";
import { cn } from "#/lib/utils";

type Mode = "active" | "complete" | "locked";

type Props = {
  num: string; // "01" .. "04"
  title: React.ReactNode;
  mode: Mode;
  summary?: React.ReactNode;
  onEdit?: () => void;
  children?: React.ReactNode;
};

// Wraps a step's contents. Three visual modes:
//   active   — open, full padding, terra eyebrow + 36px headline + content
//   complete — collapsed, ✓ + title + summary line, "EDIT" button at right
//   locked   — collapsed and dimmed (50% opacity), no edit affordance
export function StepCard({ num, title, mode, summary, onEdit, children }: Props) {
  if (mode === "active") {
    return (
      <section className="border border-line bg-paper px-9 pt-8 pb-9 max-md:px-6 max-md:pt-7 max-md:pb-7">
        <header className="mb-7 flex items-baseline gap-4 border-b border-line pb-5">
          <span className="font-mono text-[11px] font-semibold uppercase tracking-[0.1em] text-terra">
            {num}
          </span>
          <h2 className="font-display text-[36px] font-medium leading-none tracking-[-0.02em] text-navy max-md:text-[28px]">
            {title}
            <span className="text-terra">.</span>
          </h2>
        </header>
        {children}
      </section>
    );
  }

  return (
    <section
      className={cn(
        "grid grid-cols-[auto_1fr_auto] items-center gap-5 border border-line px-7 py-5",
        mode === "locked" && "grid-cols-[auto_1fr] opacity-50",
      )}
    >
      <span className="font-mono text-[11px] font-semibold uppercase tracking-[0.1em] text-navy">
        {mode === "complete" ? "✓  " : ""}
        {num}
      </span>
      <div className="min-w-0">
        <div className="font-display text-[22px] leading-tight text-navy">
          {title}
        </div>
        {summary && (
          <div className="mt-1 text-[12px] leading-relaxed text-ink-soft">
            {summary}
          </div>
        )}
      </div>
      {mode === "complete" && onEdit && (
        <button
          type="button"
          onClick={onEdit}
          className="cursor-pointer border-0 border-b border-navy bg-transparent pb-[3px] font-mono text-[11px] font-bold uppercase tracking-[0.16em] text-navy"
        >
          Edit
        </button>
      )}
    </section>
  );
}
