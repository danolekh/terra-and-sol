import * as React from "react";

// In-memory wishlist stub. Toggling a heart on a product card flips the
// id in this set; the heart icon's filled state reads from useIsWished.

const wished = new Set<string>();
const listeners = new Set<() => void>();

function emit() {
  for (const fn of listeners) fn();
}

function subscribe(fn: () => void) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function toggleWish(id: string) {
  if (wished.has(id)) wished.delete(id);
  else wished.add(id);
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
