import * as React from "react";
import { cn } from "#/lib/utils";

const STAR_PATH = "M12 2 L14.5 9 L22 9.5 L16 14 L18 21 L12 17 L6 21 L8 14 L2 9.5 L9.5 9 Z";

export function Stars({
  n,
  size = 12,
  className,
}: {
  n: number;
  size?: number;
  className?: string;
}) {
  const gradientId = React.useId();
  const full = Math.floor(n);
  const half = n - full >= 0.5;
  return (
    <span
      className={cn("inline-flex items-center gap-0.5 text-gold", className)}
      aria-label={`${n.toFixed(1)} out of 5 stars`}
    >
      <svg width="0" height="0" className="absolute" aria-hidden>
        <defs>
          <linearGradient id={gradientId} x1="0" x2="1" y1="0" y2="0">
            <stop offset="50%" stopColor="currentColor" />
            <stop offset="50%" stopColor="transparent" />
          </linearGradient>
        </defs>
      </svg>
      {Array.from({ length: 5 }).map((_, i) => {
        const fill =
          i < full
            ? "currentColor"
            : i === full && half
              ? `url(#${gradientId})`
              : "none";
        return (
          <svg
            key={i}
            width={size}
            height={size}
            viewBox="0 0 24 24"
            fill={fill}
            stroke="currentColor"
            strokeWidth="1.4"
            aria-hidden
          >
            <path d={STAR_PATH} />
          </svg>
        );
      })}
    </span>
  );
}
