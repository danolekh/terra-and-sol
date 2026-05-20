const POPCOUNT_TABLE = (() => {
  const t = new Uint8Array(256);
  for (let i = 0; i < 256; i++) {
    let n = i;
    let c = 0;
    while (n) {
      c += n & 1;
      n >>= 1;
    }
    t[i] = c;
  }
  return t;
})();

export function byteLen(size: number): number {
  return (size + 7) >> 3;
}

export function make(size: number): Uint8Array {
  return new Uint8Array(byteLen(size));
}

export function set(bm: Uint8Array, i: number): void {
  bm[i >> 3] |= 1 << (i & 7);
}

export function get(bm: Uint8Array, i: number): boolean {
  return (bm[i >> 3] & (1 << (i & 7))) !== 0;
}

export function or(a: Uint8Array, b: Uint8Array): Uint8Array {
  const out = new Uint8Array(a.length);
  for (let i = 0; i < a.length; i++) out[i] = a[i] | b[i];
  return out;
}

export function and(a: Uint8Array, b: Uint8Array): Uint8Array {
  const out = new Uint8Array(a.length);
  for (let i = 0; i < a.length; i++) out[i] = a[i] & b[i];
  return out;
}

export function andNot(a: Uint8Array, b: Uint8Array): Uint8Array {
  const out = new Uint8Array(a.length);
  for (let i = 0; i < a.length; i++) out[i] = a[i] & ~b[i];
  return out;
}

export function popcount(bm: Uint8Array): number {
  let c = 0;
  for (let i = 0; i < bm.length; i++) c += POPCOUNT_TABLE[bm[i]];
  return c;
}

export function popcountAnd(a: Uint8Array, b: Uint8Array): number {
  let c = 0;
  for (let i = 0; i < a.length; i++) c += POPCOUNT_TABLE[a[i] & b[i]];
  return c;
}

export function full(size: number): Uint8Array {
  const out = make(size);
  for (let i = 0; i < out.length; i++) out[i] = 0xff;
  const extra = out.length * 8 - size;
  if (extra > 0) out[out.length - 1] &= 0xff >> extra;
  return out;
}

export function indicesOf(bm: Uint8Array, size: number): number[] {
  const out: number[] = [];
  for (let i = 0; i < size; i++) {
    if (bm[i >> 3] & (1 << (i & 7))) out.push(i);
  }
  return out;
}

export function toBase64(bm: Uint8Array): string {
  if (typeof Buffer !== "undefined") {
    return Buffer.from(bm).toString("base64");
  }
  let s = "";
  for (let i = 0; i < bm.length; i++) s += String.fromCharCode(bm[i]);
  return btoa(s);
}

export function fromBase64(b64: string, size: number): Uint8Array {
  const bytes = byteLen(size);
  if (typeof Buffer !== "undefined") {
    const buf = Buffer.from(b64, "base64");
    const out = new Uint8Array(bytes);
    out.set(buf.subarray(0, Math.min(bytes, buf.length)));
    return out;
  }
  const bin = atob(b64);
  const out = new Uint8Array(bytes);
  for (let i = 0; i < bytes && i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}
