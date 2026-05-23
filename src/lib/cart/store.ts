import * as React from "react";
import {
  addCartItem as addCartItemFn,
  clearCart as clearCartFn,
  getCart as getCartFn,
  removeCartItem as removeCartItemFn,
  updateCartItem as updateCartItemFn,
  type CartPayload,
} from "#/lib/cart/server";

// Client-side cart store. Mirrors the server's `CartPayload` and keeps it
// fresh after each mutation. Uses `useSyncExternalStore` so all subscribers
// (header badge, drawer, PDP/PLP buttons) update together without prop
// drilling. No TanStack Query in this repo — we deliberately stay on the
// same pub/sub shape that the previous in-memory stub used.

const EMPTY: CartPayload = {
  id: null,
  items: [],
  itemCount: 0,
  subtotal: 0,
};

let cart: CartPayload = EMPTY;
const listeners = new Set<() => void>();

function emit() {
  for (const fn of listeners) fn();
}

function subscribe(fn: () => void) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

function snapshot(): CartPayload {
  return cart;
}

function setCart(next: CartPayload) {
  cart = next;
  emit();
}

export function hydrateCart(payload: CartPayload) {
  cart = payload;
  emit();
}

export function useCart(): CartPayload {
  return React.useSyncExternalStore(subscribe, snapshot, () => EMPTY);
}

export function useCartCount(): number {
  return React.useSyncExternalStore(
    subscribe,
    () => cart.itemCount,
    () => 0,
  );
}

// Apply an optimistic mutation that operates on an existing line. For
// `add` we can't synthesize a new line client-side (we lack the variant /
// image data) so add waits on the server payload.
function optimisticUpdate(variantId: string, nextQty: number) {
  const items =
    nextQty <= 0
      ? cart.items.filter((i) => i.variantId !== variantId)
      : cart.items.map((i) =>
          i.variantId === variantId
            ? {
                ...i,
                quantity: nextQty,
                lineTotal: (i.lineTotal / i.quantity) * nextQty,
              }
            : i,
        );
  setCart({
    ...cart,
    items,
    itemCount: items.reduce((s, i) => s + i.quantity, 0),
    subtotal: items.reduce((s, i) => s + i.lineTotal, 0),
  });
}

async function withRollback<T>(fn: () => Promise<T>): Promise<T> {
  const prev = cart;
  try {
    return await fn();
  } catch (err) {
    setCart(prev);
    console.error("[cart] mutation failed; rolled back", err);
    throw err;
  }
}

export async function refreshCart() {
  const fresh = await getCartFn();
  setCart(fresh);
}

export async function addToCart(variantId: string, quantity = 1) {
  // No optimistic synthesis (we don't have variant metadata client-side);
  // wait for the server payload so the new line lands with name + image.
  const prev = cart;
  // Bump the badge optimistically — the line itself will pop in when the
  // server returns.
  setCart({ ...cart, itemCount: cart.itemCount + quantity });
  try {
    const fresh = await addCartItemFn({
      data: { variantId, quantity },
    });
    setCart(fresh);
  } catch (err) {
    setCart(prev);
    console.error("[cart] addToCart failed; rolled back", err);
    throw err;
  }
}

export async function setCartItemQuantity(variantId: string, quantity: number) {
  optimisticUpdate(variantId, quantity);
  await withRollback(async () => {
    const fresh = await updateCartItemFn({
      data: { variantId, quantity },
    });
    setCart(fresh);
  });
}

export async function removeFromCart(variantId: string) {
  optimisticUpdate(variantId, 0);
  await withRollback(async () => {
    const fresh = await removeCartItemFn({ data: { variantId } });
    setCart(fresh);
  });
}

export async function clearCart() {
  const prev = cart;
  setCart({ ...cart, items: [], itemCount: 0, subtotal: 0 });
  try {
    const fresh = await clearCartFn();
    setCart(fresh);
  } catch (err) {
    setCart(prev);
    console.error("[cart] clearCart failed; rolled back", err);
    throw err;
  }
}
