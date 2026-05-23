import { createServerFn } from "@tanstack/react-start";
import { getCookie, setCookie } from "@tanstack/react-start/server";

// Persists the collection-page filter sidebar's open/closed state so the
// server renders the correct layout on reload and the choice survives
// navigation. Reads happen in route loaders (server-fn → cookie header);
// writes happen client-side via document.cookie to avoid a round-trip on
// every toggle.

export const FILTERS_OPEN_COOKIE = "filters-open";
const ONE_YEAR_SECONDS = 60 * 60 * 24 * 365;

export const getFiltersOpenCookie = createServerFn({ method: "GET" }).handler(
  () => getCookie(FILTERS_OPEN_COOKIE) === "1",
);

// Available if we ever need a server-side write (e.g. from a form action).
// The collection page uses the client-side helper below for instant UX.
export const setFiltersOpenCookie = createServerFn({ method: "POST" })
  .inputValidator((data: unknown) => {
    if (typeof data !== "boolean") {
      throw new Error("filters-open value must be a boolean");
    }
    return data;
  })
  .handler(({ data }) => {
    setCookie(FILTERS_OPEN_COOKIE, data ? "1" : "0", {
      path: "/",
      maxAge: ONE_YEAR_SECONDS,
      sameSite: "lax",
    });
    return null;
  });

export function writeFiltersOpenCookieClient(open: boolean) {
  if (typeof document === "undefined") return;
  document.cookie = `${FILTERS_OPEN_COOKIE}=${open ? "1" : "0"}; path=/; max-age=${ONE_YEAR_SECONDS}; samesite=lax`;
}

// Read the same cookie from `document.cookie` so the collection-page
// loader can stay cookie-free (and therefore edge-cacheable). Falls back
// to `false` during SSR / on the server.
export function readFiltersOpenCookieClient(): boolean {
  if (typeof document === "undefined") return false;
  const prefix = `${FILTERS_OPEN_COOKIE}=`;
  for (const part of document.cookie.split("; ")) {
    if (part.startsWith(prefix)) return part.slice(prefix.length) === "1";
  }
  return false;
}
