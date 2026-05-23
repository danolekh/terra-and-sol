import * as React from "react";

// Same module-level event-emitter pattern as the cart drawer. Search and
// cart each get their own store so closing one doesn't touch the other.

let open = false;
const listeners = new Set<() => void>();

function emit() {
  for (const fn of listeners) fn();
}

function subscribe(fn: () => void) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function openSearchDrawer() {
  if (open) return;
  open = true;
  emit();
}

export function closeSearchDrawer() {
  if (!open) return;
  open = false;
  emit();
}

export function setSearchDrawerOpen(next: boolean) {
  if (open === next) return;
  open = next;
  emit();
}

export function useSearchDrawerOpen(): boolean {
  return React.useSyncExternalStore(
    subscribe,
    () => open,
    () => false,
  );
}

// Test-only: expose the internal subscribe + current open snapshot so the
// store can be exercised without rendering a React tree.
export const __testInternals = {
  subscribe,
  getOpen: () => open,
};
