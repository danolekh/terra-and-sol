/**
 * Manifest schema + writer for the "site" scope — non-product, non-artisan
 * imagery (home page, editorial page heroes, auth/misc) plus the per-category
 * collection heroes.
 *
 * Two storage targets per slot (the hybrid the project uses):
 *   - store: "public" → optimized into `public/site/<slot>.webp`, served as a
 *     static Worker asset. Fixed page chrome with no dynamic-data backing.
 *   - store: "r2"     → uploaded to MinIO/R2 + media_assets + category_images,
 *     keyed to a category (collection heroes). `categorySlug` is required.
 *
 * `scripts/seed-site.ts` writes this manifest; `scripts/ingest-site.ts` reads
 * it and dispatches per `store`.
 */

import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { z } from "zod";

export const SITE_ROOT = "site";

const siteImageSlotSchema = z
  .object({
    slot_id: z
      .string()
      .regex(/^[a-z0-9][a-z0-9-]*$/, "slot_id must be lowercase kebab-case"),
    store: z.enum(["public", "r2"]),
    /** Required when store === "r2": the category slug this hero belongs to. */
    categorySlug: z.string().optional(),
    /** Cap width (px) for the optimized output / largest variant. */
    width: z.number().int().positive().default(1920),
    /**
     * Optional fixed height (px). When set, the output is cropped to exactly
     * width × height (used for OG/social cards at 1200×630). When omitted, the
     * image keeps its aspect ratio, capped at `width`.
     */
    height: z.number().int().positive().optional(),
    /** Resize strategy when `height` is set. "cover" crops; "inside" letterboxes. */
    fit: z.enum(["cover", "inside"]).default("cover"),
    alt_text: z.string().min(1),
    prompt: z.string().min(1),
  })
  .refine((s) => s.store !== "r2" || !!s.categorySlug, {
    message: 'store "r2" requires categorySlug',
  });

export const siteManifestSchema = z.object({
  subject_type: z.literal("site"),
  ai_model_default: z.string().nullable().default(null),
  ai_seed_default: z.string().nullable().default(null),
  images: z.array(siteImageSlotSchema),
});

export type SiteImageSlot = z.infer<typeof siteImageSlotSchema>;
export type SiteManifest = z.infer<typeof siteManifestSchema>;

export function siteManifestPath(): string {
  return resolve(SITE_ROOT, "manifest.json");
}

export function writeSiteManifest(manifest: SiteManifest): string {
  const parsed = siteManifestSchema.parse(manifest);

  const seen = new Set<string>();
  for (const img of parsed.images) {
    if (seen.has(img.slot_id)) {
      throw new Error(`Duplicate slot_id "${img.slot_id}" in site manifest`);
    }
    seen.add(img.slot_id);
  }

  const path = siteManifestPath();
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, JSON.stringify(parsed, null, 2) + "\n", "utf8");
  mkdirSync(resolve(SITE_ROOT), { recursive: true }); // staging dir for generated files
  return path;
}

export function readSiteManifest(): SiteManifest {
  const raw = readFileSync(siteManifestPath(), "utf8");
  return siteManifestSchema.parse(JSON.parse(raw));
}
