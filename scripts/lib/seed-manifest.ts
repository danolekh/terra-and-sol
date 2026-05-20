/**
 * Manifest schema and writer for category seeding.
 *
 * The manifest is the structured handoff from seed-script to image-generation
 * to ingest. Seed scripts write it post-commit; the ingest script reads it
 * to find files on disk and POST them to the upload server with the right
 * metadata (role, position, filters, alt text, AI provenance).
 *
 * See plan: products/<categorySlug>/manifest.json
 */

import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { z } from "zod";

export const PRODUCTS_ROOT = "products";

/**
 * Image roles supported by productImages.role in the DB.
 * Mirrors the ROLES enum in scripts/upload-server/index.ts. Kept in sync by
 * inspection — there is no shared constant on the server side to import.
 */
export const IMAGE_ROLES = ["hero", "gallery", "lifestyle", "detail", "scale", "swatch"] as const;
export type ImageRole = (typeof IMAGE_ROLES)[number];

const filterValueSchema = z.union([z.string(), z.number(), z.boolean()]);

const imageSlotSchema = z.object({
  slot_id: z.string().regex(/^[a-z0-9][a-z0-9-]*$/, "slot_id must be lowercase kebab-case"),
  role: z.enum(IMAGE_ROLES),
  position: z.number().int().nonnegative().default(0),
  filters: z.record(z.string(), filterValueSchema).default({}),
  alt_text: z.string().min(1),
  prompt: z.string().min(1),
});

const productSchema = z.object({
  slug: z.string().min(1),
  name: z.string().min(1),
  images: z.array(imageSlotSchema),
});

export const manifestSchema = z.object({
  category_slug: z.string().min(1),
  ai_model_default: z.string().nullable().default(null),
  ai_seed_default: z.string().nullable().default(null),
  products: z.array(productSchema),
});

export type ImageSlot = z.infer<typeof imageSlotSchema>;
export type ManifestProduct = z.infer<typeof productSchema>;
export type Manifest = z.infer<typeof manifestSchema>;

export function manifestPath(categorySlug: string): string {
  return resolve(PRODUCTS_ROOT, categorySlug, "manifest.json");
}

export function productDir(categorySlug: string, productSlug: string): string {
  return resolve(PRODUCTS_ROOT, categorySlug, productSlug);
}

/**
 * Writes the manifest to products/<categorySlug>/manifest.json and creates
 * a per-product subdirectory for each product so the user has somewhere to
 * drop generated images. Throws if the manifest doesn't satisfy the schema.
 *
 * Within each product, validates that slot_ids are unique — duplicate slot_ids
 * would collide on filename in the per-product directory.
 */
export function writeManifest(manifest: Manifest): string {
  const parsed = manifestSchema.parse(manifest);

  for (const p of parsed.products) {
    const seen = new Set<string>();
    for (const img of p.images) {
      if (seen.has(img.slot_id)) {
        throw new Error(`Duplicate slot_id "${img.slot_id}" in product "${p.slug}"`);
      }
      seen.add(img.slot_id);
    }
  }

  const path = manifestPath(parsed.category_slug);
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, JSON.stringify(parsed, null, 2) + "\n", "utf8");

  for (const p of parsed.products) {
    mkdirSync(productDir(parsed.category_slug, p.slug), { recursive: true });
  }

  return path;
}

export function readManifest(categorySlug: string): Manifest {
  const raw = readFileSync(manifestPath(categorySlug), "utf8");
  return manifestSchema.parse(JSON.parse(raw));
}
