// Drizzle returns decimal(10,2) columns as plain strings like "28.00".
// These helpers normalize that into a number and back into a localized
// currency string. Centralized so the next pass (multi-currency, locale
// switching) is a single edit.

const USD = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
});

export function parsePrice(input: string | number | null | undefined): number {
  if (input === null || input === undefined) return 0;
  if (typeof input === "number") return input;
  const cleaned = input.replace(/[^\d.-]/g, "");
  const n = Number.parseFloat(cleaned);
  return Number.isFinite(n) ? n : 0;
}

export function formatPrice(input: string | number | null | undefined): string {
  return USD.format(parsePrice(input));
}
