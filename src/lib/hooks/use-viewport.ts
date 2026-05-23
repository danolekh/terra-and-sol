import * as React from "react";

export type Viewport = "mobile" | "tablet" | "desktop";

const LG_QUERY = "(min-width: 1024px)";
const MD_QUERY = "(min-width: 768px)";

function subscribe(callback: () => void) {
  if (typeof window === "undefined") return () => {};
  const lg = window.matchMedia(LG_QUERY);
  const md = window.matchMedia(MD_QUERY);
  lg.addEventListener("change", callback);
  md.addEventListener("change", callback);
  return () => {
    lg.removeEventListener("change", callback);
    md.removeEventListener("change", callback);
  };
}

function getSnapshot(): Viewport {
  if (typeof window === "undefined") return "desktop";
  if (window.matchMedia(LG_QUERY).matches) return "desktop";
  if (window.matchMedia(MD_QUERY).matches) return "tablet";
  return "mobile";
}

// SSR snapshot returns "desktop" — matches the larger client pool and keeps
// the inline sidebar as the default first-paint surface. Mobile/tablet
// re-render after hydration; the same SSR-then-client pattern already applies
// to the filters-open cookie in CollectionListing.
function getServerSnapshot(): Viewport {
  return "desktop";
}

export function useViewport(): Viewport {
  return React.useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
}
