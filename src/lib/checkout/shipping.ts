// Static shipping options for v1. Cost is in EUR; label/eta/sub are
// presentation copy. Real fulfillment integration would replace this with
// a per-destination quote.

export type ShippingMethodId = "standard" | "careful" | "express";

export type ShippingOption = {
  id: ShippingMethodId;
  label: string;
  eta: string;
  sub: string;
  price: number;
  priceLabel: string;
};

export const SHIPPING_OPTIONS: readonly ShippingOption[] = [
  {
    id: "standard",
    label: "Standard ground",
    eta: "Arrives in 5–7 days",
    sub: "Crated in Lisbon · CTT Expresso",
    price: 0,
    priceLabel: "Complimentary",
  },
  {
    id: "careful",
    label: "Wrapped by hand",
    eta: "Arrives in 7–9 days",
    sub: "Linen-wrapped, with a hand-written note",
    price: 12,
    priceLabel: "€12",
  },
  {
    id: "express",
    label: "Express",
    eta: "Arrives in 2–3 days",
    sub: "Two-day shipping via DHL",
    price: 28,
    priceLabel: "€28",
  },
];

export function findShippingOption(id: string): ShippingOption | undefined {
  return SHIPPING_OPTIONS.find((o) => o.id === id);
}
