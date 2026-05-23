import { getCookie, setCookie } from "@tanstack/react-start/server";
import { CART_TTL_SECONDS } from "./cart/constants";

// Anonymous cart id lives in an httpOnly cookie. Server-only helpers —
// all reads and writes happen inside `createServerFn` handlers, never
// the client.

export const CART_ID_COOKIE = "cart_id";

export function readCartIdCookie(): string | undefined {
  return getCookie(CART_ID_COOKIE);
}

export function writeCartIdCookie(id: string) {
  setCookie(CART_ID_COOKIE, id, {
    path: "/",
    maxAge: CART_TTL_SECONDS,
    httpOnly: true,
    sameSite: "lax",
    secure: import.meta.env.PROD,
  });
}
