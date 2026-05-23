import type { AssetVariant } from "#/db/schema";

/**
 * Resolve a `media_assets.storage_key` (a relative path like
 * `products/<slug>/<uuid>.png`) to a full URL. Driven by the
 * MEDIA_BASE_URL env var so prod can swap MinIO for R2/CDN without code
 * changes.
 *
 * Reads `process.env.MEDIA_BASE_URL` rather than importing `env` from
 * `cloudflare:workers` — the latter is only resolvable in the SSR Vite
 * environment, but this file ends up in the client import graph via the
 * `loaders/*` barrel. With `nodejs_compat` enabled and the binding
 * declared in `wrangler.jsonc` `vars`, the worker exposes the value via
 * `process.env` at runtime. The client bundle never actually calls these
 * functions (they're only invoked inside `createServerFn` handlers), so
 * the empty-string fallback is harmless there.
 */
function baseUrl(): string {
  return process.env.MEDIA_BASE_URL ?? "";
}

export function mediaUrl(storageKey: string): string {
  return `${baseUrl()}/${storageKey}`;
}

/**
 * Resolve a variant's storage key (already namespaced by the upload server)
 * to a full URL. Variants follow the `<stem>_w<width>.webp` convention but
 * the URL helper doesn't care — we just prepend the base.
 */
export function variantUrl(variant: AssetVariant): string {
  return `${baseUrl()}/${variant.key}`;
}

/**
 * Build a `srcset` string from the variants array, e.g.
 *   "https://.../foo_w240.webp 240w, https://.../foo_w480.webp 480w, ..."
 *
 * Returns "" when no variants exist (legacy assets); callers should treat
 * an empty string as "no srcset, just use src".
 */
export function imageSrcSet(variants: AssetVariant[]): string {
  if (variants.length === 0) return "";
  return variants
    .slice()
    .sort((a, b) => a.width - b.width)
    .map((v) => `${variantUrl(v)} ${v.width}w`)
    .join(", ");
}

/**
 * Pick the variant URL to use as the `src` attribute. The browser uses
 * `srcset` for the actual decision; `src` is the fallback for old browsers
 * and the value the preload tag matches against. We pick the smallest
 * variant >= `preferredWidth`, or the original if no variants exist.
 */
export function defaultSrc(
  storageKey: string,
  variants: AssetVariant[],
  preferredWidth: number,
): string {
  if (variants.length === 0) return mediaUrl(storageKey);
  const sorted = variants.slice().sort((a, b) => a.width - b.width);
  const pick = sorted.find((v) => v.width >= preferredWidth) ?? sorted[sorted.length - 1];
  return variantUrl(pick);
}
