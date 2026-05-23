export type CardBrand =
  | "visa"
  | "mastercard"
  | "amex"
  | "discover"
  | "unknown";

export function detectBrand(digits: string): CardBrand {
  if (!digits) return "unknown";
  if (/^4/.test(digits)) return "visa";
  if (/^3[47]/.test(digits)) return "amex";
  if (/^(?:5[1-5]|2[2-7])/.test(digits)) return "mastercard";
  if (/^(?:6011|65|64[4-9])/.test(digits)) return "discover";
  return "unknown";
}

function digitsOnly(s: string): string {
  return s.replace(/\D/g, "");
}

export function formatCardNumber(raw: string): string {
  const digits = digitsOnly(raw);
  const brand = detectBrand(digits);
  const max = brand === "amex" ? 15 : 19;
  const trimmed = digits.slice(0, max);
  if (brand === "amex") {
    // 4-6-5
    const a = trimmed.slice(0, 4);
    const b = trimmed.slice(4, 10);
    const c = trimmed.slice(10, 15);
    return [a, b, c].filter(Boolean).join(" ");
  }
  return trimmed.replace(/(.{4})/g, "$1 ").trim();
}

export function formatExp(raw: string): string {
  let digits = digitsOnly(raw).slice(0, 4);
  if (digits.length === 1 && Number(digits) > 1) {
    digits = "0" + digits;
  }
  if (digits.length >= 2) {
    const mm = digits.slice(0, 2);
    const yy = digits.slice(2);
    return yy ? `${mm} / ${yy}` : `${mm} / `;
  }
  return digits;
}

export function formatCvc(raw: string, brand: CardBrand): string {
  const max = brand === "amex" ? 4 : 3;
  return digitsOnly(raw).slice(0, max);
}

export function isCardNumberValid(formatted: string): boolean {
  const digits = digitsOnly(formatted);
  if (digits.length < 13 || digits.length > 19) return false;
  return luhn(digits);
}

function luhn(digits: string): boolean {
  let sum = 0;
  let alt = false;
  for (let i = digits.length - 1; i >= 0; i--) {
    let n = digits.charCodeAt(i) - 48;
    if (n < 0 || n > 9) return false;
    if (alt) {
      n *= 2;
      if (n > 9) n -= 9;
    }
    sum += n;
    alt = !alt;
  }
  return sum % 10 === 0;
}

export function isExpValid(formatted: string): boolean {
  const digits = digitsOnly(formatted);
  if (digits.length !== 4) return false;
  const month = Number(digits.slice(0, 2));
  const year = 2000 + Number(digits.slice(2, 4));
  if (month < 1 || month > 12) return false;
  const now = new Date();
  const cutoff = new Date(year, month, 1);
  return cutoff > now;
}

export function isCvcValid(value: string, brand: CardBrand): boolean {
  const digits = digitsOnly(value);
  return digits.length === (brand === "amex" ? 4 : 3);
}
