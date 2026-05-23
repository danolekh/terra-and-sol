import { FREE_SHIPPING_THRESHOLD } from "#/lib/cart/constants";
import { findShippingOption, type ShippingMethodId } from "./shipping";

export type CartLineLike = {
  unitPrice: string | number;
  quantity: number;
};

export type OrderTotals = {
  subtotal: number;
  shipping: number;
  total: number;
};

function parsePrice(x: string | number): number {
  if (typeof x === "number") return x;
  const n = Number.parseFloat(x.replace(/[^\d.-]/g, ""));
  return Number.isFinite(n) ? n : 0;
}

// Subtotal = Σ(unitPrice * qty). Shipping uses the picked method's price,
// unless subtotal clears FREE_SHIPPING_THRESHOLD in which case shipping is
// €0 regardless. No tax in v1.
export function computeOrderTotals(
  lines: readonly CartLineLike[],
  shippingMethodId: ShippingMethodId,
): OrderTotals {
  const subtotal = lines.reduce(
    (s, l) => s + parsePrice(l.unitPrice) * l.quantity,
    0,
  );
  const baseShipping = findShippingOption(shippingMethodId)?.price ?? 0;
  const shipping = subtotal >= FREE_SHIPPING_THRESHOLD ? 0 : baseShipping;
  return { subtotal, shipping, total: subtotal + shipping };
}
