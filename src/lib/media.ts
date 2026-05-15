import { env } from "cloudflare:workers";

/**
 * Resolve a `media_assets.storage_key` (a relative path like
 * `products/<slug>/<uuid>.png`) to a full URL. Driven by the
 * MEDIA_BASE_URL env var so prod can swap MinIO for R2/CDN without code
 * changes.
 */
export function mediaUrl(storageKey: string): string {
  return `${env.MEDIA_BASE_URL}/${storageKey}`;
}
