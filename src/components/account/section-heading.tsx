import * as React from "react";
import { ArrowRight } from "lucide-react";

type Props = {
  eyebrow?: React.ReactNode;
  title: string;
  onMore?: () => void;
  moreLabel?: string;
  rhs?: React.ReactNode;
};

// Section header used by every panel. Eyebrow on top, 42px Cormorant
// title, optional right-hand "See all →" button or arbitrary `rhs` slot.
export function SectionHeading({
  eyebrow,
  title,
  onMore,
  moreLabel,
  rhs,
}: Props) {
  return (
    <div className="flex items-end justify-between gap-6 border-b border-line pb-[18px]">
      <div>
        {eyebrow && (
          <div className="mb-2 font-mono text-[10.5px] uppercase tracking-[0.16em] text-ink-soft">
            ◆ &nbsp;{eyebrow}
          </div>
        )}
        <h2 className="font-display text-[42px] leading-none tracking-[-0.02em] text-navy">
          {title}
        </h2>
      </div>
      {rhs && <div>{rhs}</div>}
      {onMore && (
        <button
          type="button"
          onClick={onMore}
          className="inline-flex items-center gap-2 border-b border-navy pb-1 font-bold text-[11px] uppercase tracking-[0.16em] text-navy hover:text-terra hover:border-terra whitespace-nowrap"
        >
          {moreLabel ?? "See all"} <ArrowRight className="size-3" aria-hidden />
        </button>
      )}
    </div>
  );
}
