import * as React from "react";

// Drawer open/close state lives outside React state so any module can
// trigger it — header CartButton, PLP quick-add, PDP add-to-cart.
// Two stores in cart land: this one tracks the open boolean; the data
// store in `#/lib/cart/store` tracks the cart payload itself.

let open = false;
const listeners = new Set<() => void>();

function emit() {
  for (const fn of listeners) fn();
}

function subscribe(fn: () => void) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function openCartDrawer() {
  if (open) return;
  open = true;
  emit();
}

export function closeCartDrawer() {
  if (!open) return;
  open = false;
  emit();
}

export function setCartDrawerOpen(next: boolean) {
  if (open === next) return;
  open = next;
  emit();
}

export function useCartDrawerOpen(): boolean {
  return React.useSyncExternalStore(
    subscribe,
    () => open,
    () => false,
  );
}
