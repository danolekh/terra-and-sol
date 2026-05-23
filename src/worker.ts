import inner from "@tanstack/react-start/server-entry";
import { getCollectionPageData } from "#/lib/loaders/collection";
import { getCategoryData, getProductData } from "#/lib/loaders/products";
import { getArtisanData, getArtisanList } from "#/lib/loaders/artisans";
import { getHeaderData } from "#/lib/loaders/header";

// Wrap the framework's worker entry so we can add edge-cache headers
// AFTER the server-fn dispatcher returns. The dispatcher hard-codes the
// outbound headers (server-functions-handler.js builds a fresh Response
// with only Content-Type + X-TSS-Serialized), so `setResponseHeader`
// inside a handler is silently dropped.
//
// Each cacheable createServerFn binding exposes its bound URL on `.url`,
// the form `/_serverFn/<stable-hash>`. We build the allowlist from those
// directly so we never have to hard-code hashes or filter by method
// alone (which would risk caching cookie-scoped fns like getCart).
const CACHEABLE_PATHS: ReadonlySet<string> = new Set([
  getCollectionPageData.url,
  getCategoryData.url,
  getProductData.url,
  getArtisanData.url,
  getArtisanList.url,
  getHeaderData.url,
]);

// max-age=0: browser never reuses from disk (the router handles
// intra-session reuse via defaultPreloadStaleTime / defaultStaleTime).
// s-maxage=300: 5 min at the edge / colo cache. SWR=24h: serve stale
// while revalidating in the background.
const PUBLIC_CACHE_CONTROL =
  "public, max-age=0, s-maxage=300, stale-while-revalidate=86400";

// The framework's RequestHandler<Register> type only knows about
// (request, opts) — but Cloudflare Workers calls fetch(request, env, ctx).
// The framework reads env via `cloudflare:workers`, so passing only
// `request` is correct at runtime and matches the published type.
type InnerFetch = (request: Request) => Promise<Response>;
const innerFetch = inner.fetch as unknown as InnerFetch;

// `caches.default` is a workerd extension; the DOM lib's CacheStorage
// type wins over `worker-configuration.d.ts` here, so cast through.
const cache = (caches as unknown as { default: Cache }).default;

export default {
  async fetch(
    request: Request,
    _env: unknown,
    ctx: ExecutionContext,
  ): Promise<Response> {
    if (request.method !== "GET") return innerFetch(request);

    const url = new URL(request.url);
    if (!CACHEABLE_PATHS.has(url.pathname)) return innerFetch(request);

    const cached = await cache.match(request);
    if (cached) return cached;

    const fresh = await innerFetch(request);
    if (fresh.status !== 200) return fresh;

    const headers = new Headers(fresh.headers);
    headers.set("Cache-Control", PUBLIC_CACHE_CONTROL);
    const tagged = new Response(fresh.body, {
      status: fresh.status,
      statusText: fresh.statusText,
      headers,
    });
    // Clone goes to the colo cache; the original streams to the user.
    ctx.waitUntil(cache.put(request, tagged.clone()));
    return tagged;
  },
};
