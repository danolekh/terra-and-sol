import * as React from "react";

// In-memory cart stub — no persistence, no drawer. Lets the header badge,
// product card "quick add", and PDP add-to-cart all share a single counter
// during the session.

type CartState = {
  items: Map<string, number>;
};

type Listener = () => void;

const state: CartState = { items: new Map() };
const listeners = new Set<Listener>();

function emit() {
  for (const fn of listeners) fn();
}

function subscribe(fn: Listener) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function addToCart(id: string, qty = 1) {
  state.items.set(id, (state.items.get(id) ?? 0) + qty);
  emit();
}

export function removeFromCart(id: string) {
  state.items.delete(id);
  emit();
}

export function clearCart() {
  state.items.clear();
  emit();
}

function getCount(): number {
  let n = 0;
  for (const v of state.items.values()) n += v;
  return n;
}

export function useCartCount(): number {
  return React.useSyncExternalStore(
    subscribe,
    getCount,
    () => 0,
  );
}
