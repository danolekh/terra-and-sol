/**
 * Generate the favicon / app-icon set from the hand-authored brand mark.
 *
 * Source: public/favicon.svg (edit that to change the mark).
 * Outputs (into public/): favicon-16.png, favicon-32.png, apple-touch-icon.png,
 * icon-192.png, icon-512.png, icon-512-maskable.png, and site.webmanifest.
 *
 * The SVG itself is referenced directly as the primary icon (rel="icon"
 * type="image/svg+xml" in __root.tsx); these rasters are the PNG fallbacks and
 * the PWA/app-icon set. Re-run whenever favicon.svg changes.
 *
 * Run: npm run icons
 */
import sharp from "sharp";
import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

const PUBLIC = resolve("public");
const SRC = resolve(PUBLIC, "favicon.svg");
const NAVY = "#14365B"; // brand navy — fills rounded-corner gaps on opaque icons

// Render the SVG large (high density) once, then downscale per size for crisp
// edges at every output resolution.
const svg = readFileSync(SRC);

async function emit(
  size: number,
  out: string,
  opts: { flatten?: boolean } = {},
): Promise<void> {
  let pipeline = sharp(svg, { density: 600 }).resize(size, size, { fit: "cover" });
  if (opts.flatten) pipeline = pipeline.flatten({ background: NAVY });
  const buf = await pipeline.png().toBuffer();
  writeFileSync(resolve(PUBLIC, out), buf);
  console.log(`  ✓ ${out} (${size}×${size}${opts.flatten ? ", opaque" : ""})`);
}

async function main(): Promise<void> {
  console.log("Generating icons from public/favicon.svg ...");
  // Transparent rounded-corner rasters — fine on browser tabs.
  await emit(16, "favicon-16.png");
  await emit(32, "favicon-32.png");
  await emit(192, "icon-192.png");
  await emit(512, "icon-512.png");
  // Opaque (corners filled) — iOS home screen + Android maskable safe zone.
  await emit(180, "apple-touch-icon.png", { flatten: true });
  await emit(512, "icon-512-maskable.png", { flatten: true });

  const manifest = {
    name: "Terra & Sol",
    short_name: "Terra & Sol",
    description:
      "A curated marketplace for heritage Mediterranean goods — handmade ceramics from independent artisans.",
    start_url: "/",
    display: "standalone",
    background_color: "#F7F1E1",
    theme_color: NAVY,
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
      {
        src: "/icon-512-maskable.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
  };
  writeFileSync(
    resolve(PUBLIC, "site.webmanifest"),
    JSON.stringify(manifest, null, 2) + "\n",
    "utf8",
  );
  console.log("  ✓ site.webmanifest");
}

main().catch((err) => {
  console.error("Icon generation failed:", err);
  process.exit(1);
});
