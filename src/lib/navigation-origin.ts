import * as React from "react";

// Tracks the most-recently-visited "parent" page (collection or artisan) so the
// PDP can render a breadcrumb that reflects the user's actual path and a "back"
// link that restores their filters AND scroll position.
//
// SessionStorage is per-tab and survives refresh; opening a PDP in a new tab or
// via a direct URL leaves this empty, so the PDP falls back to product.category.

export type NavigationOrigin =
  | {
      kind: "collection";
      slug: string;
      name: string;
      search: Record<string, string | string[] | boolean>;
      url: string;
      scrollY: number;
    }
  | {
      kind: "artisan";
      slug: string;
      name: string;
      url: string;
      scrollY: number;
    };

const STORAGE_KEY = "azulejo:navigation-origin";

function isValid(o: unknown): o is NavigationOrigin {
  if (typeof o !== "object" || o === null) return false;
  const r = o as Record<string, unknown>;
  if (r.kind !== "collection" && r.kind !== "artisan") return false;
  if (typeof r.slug !== "string") return false;
  if (typeof r.name !== "string") return false;
  if (typeof r.url !== "string") return false;
  if (typeof r.scrollY !== "number") return false;
  if (r.kind === "collection") {
    if (typeof r.search !== "object" || r.search === null) return false;
  }
  return true;
}

export function readNavigationOrigin(): NavigationOrigin | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.sessionStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as unknown;
    return isValid(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

export function writeNavigationOrigin(origin: NavigationOrigin): void {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.setItem(STORAGE_KEY, JSON.stringify(origin));
  } catch {
    // sessionStorage may be unavailable (privacy mode, quota); silently skip.
  }
}

export function updateOriginScrollY(scrollY: number): void {
  const current = readNavigationOrigin();
  if (!current) return;
  if (current.scrollY === scrollY) return;
  writeNavigationOrigin({ ...current, scrollY });
}

export function useNavigationOrigin(): NavigationOrigin | null {
  // Always null on SSR + first client paint to avoid hydration mismatch;
  // useEffect then swaps in the stored value (one re-render).
  const [origin, setOrigin] = React.useState<NavigationOrigin | null>(null);
  React.useEffect(() => {
    setOrigin(readNavigationOrigin());
  }, []);
  return origin;
}
