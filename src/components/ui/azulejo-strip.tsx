import { cn } from "#/lib/utils";

const STRIP_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 48" width="96" height="48"><rect width="96" height="48" fill="#14365B"/><g fill="#F4ECD9"><path d="M0 0 L18 0 Q18 18 0 18 Z" opacity="0.85"/><path d="M96 0 L78 0 Q78 18 96 18 Z" opacity="0.85"/><path d="M0 48 L18 48 Q18 30 0 30 Z" opacity="0.85"/><path d="M96 48 L78 48 Q78 30 96 30 Z" opacity="0.85"/><path d="M48 6 L60 24 L48 42 L36 24 Z" fill="none" stroke="#F4ECD9" stroke-width="1.4"/><circle cx="48" cy="24" r="4"/><ellipse cx="48" cy="0" rx="3" ry="5"/><ellipse cx="48" cy="48" rx="3" ry="5"/><ellipse cx="14" cy="24" rx="5" ry="3" opacity="0.7"/><ellipse cx="82" cy="24" rx="5" ry="3" opacity="0.7"/></g><g fill="#BC8A3E"><circle cx="24" cy="12" r="1.5"/><circle cx="72" cy="12" r="1.5"/><circle cx="24" cy="36" r="1.5"/><circle cx="72" cy="36" r="1.5"/></g></svg>`;

const TILE_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 96" width="96" height="96"><rect width="96" height="96" fill="#F4ECD9"/><g fill="#14365B"><path d="M0 0 L18 0 Q18 18 0 18 Z" opacity="0.85"/><path d="M96 0 L78 0 Q78 18 96 18 Z" opacity="0.85"/><path d="M0 96 L18 96 Q18 78 0 78 Z" opacity="0.85"/><path d="M96 96 L78 96 Q78 78 96 78 Z" opacity="0.85"/><path d="M18 18 L48 48 L78 18 L48 6 Z" opacity="0.16"/><path d="M18 78 L48 48 L78 78 L48 90 Z" opacity="0.16"/><path d="M48 30 L66 48 L48 66 L30 48 Z" fill="none" stroke="#14365B" stroke-width="1.4"/><circle cx="48" cy="48" r="6" fill="#14365B"/><circle cx="48" cy="48" r="2.4" fill="#F4ECD9"/><ellipse cx="48" cy="14" rx="3" ry="6" opacity="0.8"/><ellipse cx="48" cy="82" rx="3" ry="6" opacity="0.8"/><ellipse cx="14" cy="48" rx="6" ry="3" opacity="0.8"/><ellipse cx="82" cy="48" rx="6" ry="3" opacity="0.8"/></g><g fill="#BC8A3E"><circle cx="24" cy="24" r="1.6"/><circle cx="72" cy="24" r="1.6"/><circle cx="24" cy="72" r="1.6"/><circle cx="72" cy="72" r="1.6"/></g></svg>`;

export const AZULEJO_STRIP_URL = `url("data:image/svg+xml;utf8,${encodeURIComponent(STRIP_SVG)}")`;
export const AZULEJO_TILE_URL = `url("data:image/svg+xml;utf8,${encodeURIComponent(TILE_SVG)}")`;

export function AzulejoStrip({ className }: { className?: string }) {
  return (
    <div
      className={cn("h-12 bg-repeat-x", className)}
      style={{
        backgroundImage: AZULEJO_STRIP_URL,
        backgroundSize: "auto 48px",
      }}
      aria-hidden
    />
  );
}

export function AzulejoTileBackground({
  className,
  size = 96,
  opacity = 1,
}: {
  className?: string;
  size?: number;
  opacity?: number;
}) {
  return (
    <div
      className={cn("absolute inset-0", className)}
      style={{
        backgroundImage: AZULEJO_TILE_URL,
        backgroundSize: `${size}px ${size}px`,
        backgroundRepeat: "repeat",
        opacity,
      }}
      aria-hidden
    />
  );
}
