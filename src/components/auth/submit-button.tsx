import * as React from "react";
import { ArrowRight } from "lucide-react";
import { cn } from "#/lib/utils";

type SubmitButtonProps = {
  pending?: boolean;
  pendingLabel?: string;
  children: React.ReactNode;
  className?: string;
};

// Terracotta block CTA with the editorial right-arrow icon. Mirrors the
// design's primary submit; opacity dips while a request is in flight.
export function SubmitButton({
  pending,
  pendingLabel = "Working…",
  children,
  className,
}: SubmitButtonProps) {
  return (
    <button
      type="submit"
      disabled={pending}
      className={cn(
        "mt-2 inline-flex items-center justify-center gap-3.5 whitespace-nowrap bg-terra px-6 py-[18px] text-[12px] font-bold uppercase tracking-[0.18em] text-[#FFF7E8] transition-colors",
        "hover:bg-terra-deep disabled:cursor-default disabled:opacity-70",
        className,
      )}
    >
      <span>{pending ? pendingLabel : children}</span>
      <ArrowRight className="size-4" aria-hidden />
    </button>
  );
}
