/**
 * Manifest schema and writer for artisan seeding.
 *
 * Parallel to scripts/lib/seed-manifest.ts but distinct on purpose: artisans
 * have no variant axes (no filters), use a different role set, and live at
 * artisans/manifest.json instead of products/<category>/manifest.json.
 *
 * The ingest path (scripts/ingest-images.ts and the upload-server queue)
 * reads this manifest when the "artisans" scope is requested.
 */

import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { z } from "zod";

export const ARTISANS_ROOT = "artisans";

/**
 * Roles used on artisan images. Distinct from product roles because the
 * artisan page lays them out in named slots (hero portrait, studio band,
 * process strip, gallery grid).
 */
export const ARTISAN_IMAGE_ROLES = [
  "portrait",
  "studio",
  "process",
  "gallery",
] as const;
export type ArtisanImageRole = (typeof ARTISAN_IMAGE_ROLES)[number];

const artisanImageSlotSchema = z.object({
  slot_id: z.string().regex(/^[a-z0-9][a-z0-9-]*$/, "slot_id must be lowercase kebab-case"),
  role: z.enum(ARTISAN_IMAGE_ROLES),
  position: z.number().int().nonnegative().default(0),
  alt_text: z.string().min(1),
  prompt: z.string().min(1),
});

const artisanEntrySchema = z.object({
  slug: z.string().min(1),
  name: z.string().min(1),
  images: z.array(artisanImageSlotSchema),
});

export const artisanManifestSchema = z.object({
  subject_type: z.literal("artisan"),
  ai_model_default: z.string().nullable().default(null),
  ai_seed_default: z.string().nullable().default(null),
  artisans: z.array(artisanEntrySchema),
});

export type ArtisanImageSlot = z.infer<typeof artisanImageSlotSchema>;
export type ArtisanManifestEntry = z.infer<typeof artisanEntrySchema>;
export type ArtisanManifest = z.infer<typeof artisanManifestSchema>;

export function artisanManifestPath(): string {
  return resolve(ARTISANS_ROOT, "manifest.json");
}

export function artisanDir(artisanSlug: string): string {
  return resolve(ARTISANS_ROOT, artisanSlug);
}

/**
 * Writes the artisan manifest to artisans/manifest.json and creates a
 * per-artisan subdirectory for each entry. Validates the schema and rejects
 * duplicate slot_ids within an artisan (they would collide on filename).
 */
export function writeArtisanManifest(manifest: ArtisanManifest): string {
  const parsed = artisanManifestSchema.parse(manifest);

  for (const a of parsed.artisans) {
    const seen = new Set<string>();
    for (const img of a.images) {
      if (seen.has(img.slot_id)) {
        throw new Error(`Duplicate slot_id "${img.slot_id}" in artisan "${a.slug}"`);
      }
      seen.add(img.slot_id);
    }
  }

  const path = artisanManifestPath();
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, JSON.stringify(parsed, null, 2) + "\n", "utf8");

  for (const a of parsed.artisans) {
    mkdirSync(artisanDir(a.slug), { recursive: true });
  }

  return path;
}

export function readArtisanManifest(): ArtisanManifest {
  const raw = readFileSync(artisanManifestPath(), "utf8");
  return artisanManifestSchema.parse(JSON.parse(raw));
}
