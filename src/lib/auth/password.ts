import { scrypt } from "@noble/hashes/scrypt.js";

// Cloudflare Workers can't load native bcrypt/argon2 addons, so we use
// scrypt from @noble/hashes — pure JS, audited, and supported by the
// Workers runtime. The encoded form is `scrypt$N$r$p$<salt-b64>$<hash-b64>`
// so we can re-tune the work factor later without breaking existing rows.

const N = 1 << 14; // 16384 — ~30ms on Workers, comfortably under the CPU budget
const R = 8;
const P = 1;
const DK_LEN = 32;
const SALT_LEN = 16;

function toB64(bytes: Uint8Array): string {
  let s = "";
  for (let i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]);
  return btoa(s);
}

function fromB64(b64: string): Uint8Array {
  const s = atob(b64);
  const out = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
  return out;
}

export async function hashPassword(plain: string): Promise<string> {
  const salt = crypto.getRandomValues(new Uint8Array(SALT_LEN));
  const hash = scrypt(plain, salt, { N, r: R, p: P, dkLen: DK_LEN });
  return `scrypt$${N}$${R}$${P}$${toB64(salt)}$${toB64(hash)}`;
}

// Constant-time equality over two byte arrays. Returns false immediately
// for length mismatch — fine because length isn't secret here (it's pinned
// by DK_LEN), and the prefix check rejects rows with different schemes.
function timingSafeEqual(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i];
  return diff === 0;
}

export async function verifyPassword(
  plain: string,
  encoded: string,
): Promise<boolean> {
  const parts = encoded.split("$");
  if (parts.length !== 6 || parts[0] !== "scrypt") return false;
  const n = Number(parts[1]);
  const r = Number(parts[2]);
  const p = Number(parts[3]);
  if (!Number.isFinite(n) || !Number.isFinite(r) || !Number.isFinite(p)) {
    return false;
  }
  const salt = fromB64(parts[4]);
  const expected = fromB64(parts[5]);
  const actual = scrypt(plain, salt, { N: n, r, p, dkLen: expected.length });
  return timingSafeEqual(actual, expected);
}
