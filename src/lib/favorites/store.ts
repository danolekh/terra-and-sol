import * as React from "react";
import {
  addFavorite as addFavoriteFn,
  claimFavorites as claimFavoritesFn,
  removeFavorite as removeFavoriteFn,
} from "./server";

// Client-side favourites store. Mirrors the wishlist-stub's public surface
// (toggleWish / useIsWished / useWishCount) so existing call sites in the
// product card + PDP keep working without changes.
//
// Two backing modes:
//   - Anonymous: localStorage at key `LS_KEY` so hearts survive a refresh
//     before the visitor signs in.
//   - Signed-in: the DB. The root loader hydrates the initial set via
//     `getFavoriteIds()`; toggles call addFavorite/removeFavorite with
//     optimistic local updates + rollback on error.

const LS_KEY = "tas:favorites";

const SAFE_GET_LOCAL = (): string[] => {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(LS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x) => typeof x === "string") : [];
  } catch {
    return [];
  }
};

const SAFE_SET_LOCAL = (ids: Set<string>) => {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(LS_KEY, JSON.stringify([...ids]));
  } catch {
    // Quota exceeded or storage disabled — nothing actionable.
  }
};

const SAFE_CLEAR_LOCAL = () => {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(LS_KEY);
  } catch {
    // ignore
  }
};

let wished: Set<string> = new Set();
// Cached array snapshot for useFavoriteIds. useSyncExternalStore compares
// snapshots with Object.is, so getSnapshot() must return the same reference
// between mutations or React will re-render in an infinite loop.
let wishedArray: readonly string[] = [];
let isSignedIn = false;
const listeners = new Set<() => void>();

function refreshArray() {
  wishedArray = [...wished];
}

function emit() {
  for (const fn of listeners) fn();
}

function subscribe(fn: () => void) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

function setSet(next: Set<string>) {
  wished = next;
  refreshArray();
  if (!isSignedIn) SAFE_SET_LOCAL(wished);
  emit();
}

// Called from the root layout once per page render with the auth state +
// (when signed in) the server's product-id set. Anonymous visitors are
// hydrated from localStorage exactly once per page load.
let initialised = false;
export function hydrateFavorites(opts: { signedIn: boolean; ids: string[] }) {
  isSignedIn = opts.signedIn;
  if (initialised) return;
  initialised = true;
  if (opts.signedIn) {
    wished = new Set(opts.ids);
    SAFE_CLEAR_LOCAL();
  } else {
    wished = new Set(SAFE_GET_LOCAL());
  }
  refreshArray();
  emit();
}

// Move the visitor's anonymous wishlist into their new account, then drop
// the localStorage copy. Called from the auth form on successful sign-in
// / sign-up before the navigation away.
export async function claimAnonymousFavorites(): Promise<void> {
  const ids = SAFE_GET_LOCAL();
  if (ids.length === 0) {
    SAFE_CLEAR_LOCAL();
    return;
  }
  try {
    await claimFavoritesFn({ data: { productIds: ids } });
  } catch (err) {
    console.error("[favorites] claim failed", err);
    return;
  }
  SAFE_CLEAR_LOCAL();
}

// Reset on sign-out so the next anonymous browser session doesn't show
// the previous user's hearts.
export function clearFavoritesOnSignOut() {
  isSignedIn = false;
  initialised = false;
  wished = new Set();
  refreshArray();
  SAFE_CLEAR_LOCAL();
  emit();
}

// Optimistically mutate + reconcile with the server when authed. The
// public API is sync for the same reason cart's `toggleQuantity` returns
// a promise but callers don't await — the UI updates immediately.
export async function toggleWish(id: string): Promise<void> {
  const had = wished.has(id);
  const next = new Set(wished);
  if (had) next.delete(id);
  else next.add(id);
  const prev = wished;
  setSet(next);

  if (!isSignedIn) return;
  try {
    if (had) await removeFavoriteFn({ data: { productId: id } });
    else await addFavoriteFn({ data: { productId: id } });
  } catch (err) {
    console.error("[favorites] toggle failed; rolling back", err);
    setSet(new Set(prev));
  }
}

// Force the store to reflect a fresh server payload (e.g., after navigation
// where the favourites page invalidated and reloaded).
export function setFavoriteIds(ids: string[]) {
  wished = new Set(ids);
  refreshArray();
  emit();
}

export function useIsWished(id: string): boolean {
  return React.useSyncExternalStore(
    subscribe,
    () => wished.has(id),
    () => false,
  );
}

export function useWishCount(): number {
  return React.useSyncExternalStore(
    subscribe,
    () => wished.size,
    () => 0,
  );
}

const EMPTY_IDS: readonly string[] = [];
export function useFavoriteIds(): readonly string[] {
  return React.useSyncExternalStore(
    subscribe,
    () => wishedArray,
    () => EMPTY_IDS,
  );
}
