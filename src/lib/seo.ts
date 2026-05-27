/**
 * SEO head helpers — the single source of truth for page metadata.
 *
 * `seo()` builds the TanStack Router `head()` `meta`/`links` arrays (title,
 * description, canonical, Open Graph, Twitter card) from per-page inputs.
 * Routes call it and spread the result, merging with any preload `links`.
 *
 * `SITE_URL` is a constant, not an env var: `head()` runs on the client during
 * navigation (where `process.env` isn't available), and canonical/OG URLs must
 * always point at the production origin regardless of where the page is
 * rendered (preview, local, prod). Change it here if the domain ever moves.
 */
import { siteImages, type SiteImage } from "#/lib/site-images.gen";

export const SITE_NAME = "Terra & Sol";

/** Canonical production origin, no trailing slash. */
export const SITE_URL = "https://azulejo.danolekh.com";

export const DEFAULT_DESCRIPTION =
  "Terra & Sol is a curated marketplace for heritage Mediterranean goods — " +
  "handmade ceramics from independent artisans, sourced with care and delivered with speed.";

/** Slot id of the sitewide fallback social image (generated into public/site/). */
export const DEFAULT_OG_SLOT = "og-default";
const DEFAULT_OG_PATH = "/site/og-default.webp";

/** Absolutize a path/URL against the site origin. Pass-through if already absolute. */
export function absUrl(pathOrUrl: string): string {
  if (/^https?:\/\//i.test(pathOrUrl)) return pathOrUrl;
  return `${SITE_URL}${pathOrUrl.startsWith("/") ? "" : "/"}${pathOrUrl}`;
}

export type OgImage = {
  url: string;
  width?: number;
  height?: number;
  alt?: string;
};

/**
 * Resolve a generated site-image slot (e.g. "og-home") to an absolute OG image,
 * falling back to the sitewide default. Safe before the image exists — returns
 * the default path, which simply 404s until the asset is generated.
 */
export function ogImage(slot: string): OgImage {
  const img: SiteImage | undefined = siteImages[slot] ?? siteImages[DEFAULT_OG_SLOT];
  if (img) {
    return { url: absUrl(img.src), width: img.width, height: img.height, alt: img.alt };
  }
  return { url: absUrl(DEFAULT_OG_PATH) };
}

type MetaTag =
  | { title: string }
  | { name: string; content: string }
  | { property: string; content: string };
type LinkTag = { rel: string; href: string };

export type SeoInput = {
  /** Page-specific title segment; omit for the bare site name (home). */
  title?: string;
  description?: string;
  /** Path for canonical + og:url, e.g. "/collection/bowls". Omit for home. */
  path?: string;
  /** An absolute URL string, or an OgImage (e.g. from `ogImage(slot)`). */
  image?: string | OgImage;
  type?: "website" | "article" | "product";
};

export function buildTitle(title?: string): string {
  return title ? `${title} — ${SITE_NAME}` : SITE_NAME;
}

/** Build the meta + links arrays for a route's `head()`. */
export function seo(input: SeoInput = {}): { meta: MetaTag[]; links: LinkTag[] } {
  const title = buildTitle(input.title);
  const description = input.description ?? DEFAULT_DESCRIPTION;
  const og: OgImage =
    typeof input.image === "string"
      ? { url: absUrl(input.image) }
      : (input.image ?? ogImage(DEFAULT_OG_SLOT));
  const url = input.path ? absUrl(input.path) : SITE_URL;

  const meta: MetaTag[] = [
    { title },
    { name: "description", content: description },

    { property: "og:title", content: title },
    { property: "og:description", content: description },
    { property: "og:type", content: input.type ?? "website" },
    { property: "og:url", content: url },
    { property: "og:site_name", content: SITE_NAME },
    { property: "og:image", content: og.url },
    ...(og.width ? [{ property: "og:image:width", content: String(og.width) }] : []),
    ...(og.height ? [{ property: "og:image:height", content: String(og.height) }] : []),
    ...(og.alt ? [{ property: "og:image:alt", content: og.alt }] : []),

    { name: "twitter:card", content: "summary_large_image" },
    { name: "twitter:title", content: title },
    { name: "twitter:description", content: description },
    { name: "twitter:image", content: og.url },
  ];

  const links: LinkTag[] = [{ rel: "canonical", href: url }];
  return { meta, links };
}
