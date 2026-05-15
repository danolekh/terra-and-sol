/**
 * Append a `<link rel="preload" as="image">` to <head>. The browser de-dupes
 * by resolved URL so calling this multiple times for the same image is a
 * no-op after the first.
 *
 * Used on hover to pre-warm images the user is about to see (collection
 * card → PDP hero, PDP variant pill → would-be main).
 */
export function preloadImage(srcSet: string, sizes: string): void {
  if (typeof document === "undefined") return;
  if (!srcSet) return;
  const link = document.createElement("link");
  link.rel = "preload";
  link.as = "image";
  // React's typings don't surface these as standard props on HTMLLinkElement
  // in every version. Setting via setAttribute works in every browser that
  // supports the API (Chromium, Firefox 89+, Safari 17+).
  link.setAttribute("imagesrcset", srcSet);
  link.setAttribute("imagesizes", sizes);
  document.head.appendChild(link);
}
