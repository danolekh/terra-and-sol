import {
  deleteCookie,
  getCookie,
  setCookie,
} from "@tanstack/react-start/server";

// Authenticated session id lives in an httpOnly cookie. Server-only
// helpers — every read/write happens inside a `createServerFn` handler.

export const SESSION_COOKIE = "session_id";
export const SESSION_TTL_SECONDS = 60 * 60 * 24 * 30; // 30 days

export function readSessionIdCookie(): string | undefined {
  return getCookie(SESSION_COOKIE);
}

export function writeSessionIdCookie(id: string) {
  setCookie(SESSION_COOKIE, id, {
    path: "/",
    maxAge: SESSION_TTL_SECONDS,
    httpOnly: true,
    sameSite: "lax",
    secure: import.meta.env.PROD,
  });
}

export function clearSessionIdCookie() {
  deleteCookie(SESSION_COOKIE, { path: "/" });
}
