/**
 * Shared per-slot ingest pipeline.
 *
 * Given a generated image file on disk and a manifest slot, POST it to the
 * upload-server's /api/upload endpoint with all manifest metadata filled in,
 * then rename the file to <slot_id>.uploaded.<ext> as the idempotency marker.
 *
 * Used by:
 *   - scripts/ingest-images.ts (CLI: walks manifest, finds files, uploads)
 *   - scripts/upload-server/lib/queue.ts (userscript-driven flow: blob is
 *     saved to disk first, then ingestOne is called against the saved file)
 */

import { existsSync, readdirSync, readFileSync, renameSync } from "node:fs";
import { extname, join } from "node:path";
import { eq, inArray } from "drizzle-orm";
import {
  artisanImages,
  categoryImages,
  productImageFilters,
  productImages,
} from "#/db/schema";
import type { ImageSlot } from "./seed-manifest";
import type { ArtisanImageSlot } from "./seed-artisan-manifest";

export const ACCEPTED_EXTS = [".png", ".jpg", ".jpeg", ".webp"] as const;
export type AcceptedExt = (typeof ACCEPTED_EXTS)[number];

const MIME_BY_EXT: Record<string, string> = {
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
};

/**
 * Stable key for matching a slot against an existing productImages row.
 * Filters are sorted by attributeName so insertion order doesn't matter.
 */
export function slotKey(
  role: string,
  filters: Record<string, string | number | boolean>,
): string {
  const pairs = Object.entries(filters).sort(([a], [b]) => a.localeCompare(b));
  return `${role}|${JSON.stringify(pairs)}`;
}

export function findSourceFile(
  dir: string,
  slotId: string,
): { path: string; ext: AcceptedExt } | null {
  if (!existsSync(dir)) return null;
  for (const entry of readdirSync(dir)) {
    const ext = extname(entry).toLowerCase();
    if (!ACCEPTED_EXTS.includes(ext as AcceptedExt)) continue;
    const stem = entry.slice(0, entry.length - ext.length);
    if (stem.endsWith(".uploaded")) continue;
    if (stem === slotId) {
      return { path: join(dir, entry), ext: ext as AcceptedExt };
    }
  }
  return null;
}

export function uploadedFileExists(dir: string, slotId: string): boolean {
  if (!existsSync(dir)) return false;
  return ACCEPTED_EXTS.some((ext) => existsSync(join(dir, `${slotId}.uploaded${ext}`)));
}

/**
 * Build a Set of "<role>|<sortedFilterKey>" for every existing productImage
 * on a product, so callers can dedupe before re-uploading. The `db` argument
 * is typed loosely because the CLI ingest script and the upload-server use
 * separately-instantiated drizzle clients with different generic parameters.
 */
export async function existingSlotKeys(
  db: any, // drizzle NodePgDatabase with our schema; cross-client polymorphic
  productId: string,
): Promise<Set<string>> {
  const images = (await db
    .select({ id: productImages.id, role: productImages.role })
    .from(productImages)
    .where(eq(productImages.productId, productId))) as Array<{
    id: string;
    role: string;
  }>;

  if (images.length === 0) return new Set();

  const imageIds = images.map((i) => i.id);
  const filterRows = (await db
    .select()
    .from(productImageFilters)
    .where(inArray(productImageFilters.productImageId, imageIds))) as Array<{
    productImageId: string;
    attributeName: string;
    valueText: string | null;
    valueNumeric: string | null;
    valueBoolean: boolean | null;
  }>;

  const byImageId = new Map<string, Array<[string, string | number | boolean]>>();
  for (const f of filterRows) {
    let value: string | number | boolean | null = null;
    if (f.valueText !== null) value = f.valueText;
    else if (f.valueNumeric !== null) value = Number(f.valueNumeric);
    else if (f.valueBoolean !== null) value = f.valueBoolean;
    if (value === null) continue;
    const arr = byImageId.get(f.productImageId) ?? [];
    arr.push([f.attributeName, value]);
    byImageId.set(f.productImageId, arr);
  }

  const keys = new Set<string>();
  for (const img of images) {
    const pairs = byImageId.get(img.id) ?? [];
    keys.add(slotKey(img.role, Object.fromEntries(pairs)));
  }
  return keys;
}

type FilterInput = {
  attributeName: string;
  valueText: string | null;
  valueNumeric: string | null;
  valueBoolean: boolean | null;
};

function toFilterInputs(
  filters: Record<string, string | number | boolean>,
): FilterInput[] {
  return Object.entries(filters).map(([attributeName, value]) => ({
    attributeName,
    valueText: typeof value === "string" ? value : null,
    valueNumeric: typeof value === "number" ? String(value) : null,
    valueBoolean: typeof value === "boolean" ? value : null,
  }));
}

export type IngestOneArgs = {
  uploadEndpoint: string;
  productId: string;
  productSlug: string;
  slot: ImageSlot;
  filePath: string;
  ext: string;
  aiModel: string | null;
  aiSeed: string | null;
};

export type IngestOneResult = {
  uploadedPath: string;
  response: unknown;
};

// ---------------------------------------------------------------------------
// Artisan variants — separate functions so the type signatures stay honest
// and the FormData payloads can diverge (no productId, no filters).
// ---------------------------------------------------------------------------

/**
 * Build a Set of `${role}|${position}` for every existing artisanImages row
 * on an artisan. Used by the queue + ingest CLI to skip slots already in
 * the DB.
 */
export async function existingArtisanSlotKeys(
  db: any,
  artisanId: string,
): Promise<Set<string>> {
  const rows = (await db
    .select({ role: artisanImages.role, position: artisanImages.position })
    .from(artisanImages)
    .where(eq(artisanImages.artisanId, artisanId))) as Array<{
    role: string;
    position: number;
  }>;
  const keys = new Set<string>();
  for (const r of rows) keys.add(`${r.role}|${r.position}`);
  return keys;
}

export type IngestOneArtisanArgs = {
  uploadEndpoint: string;
  artisanId: string;
  artisanSlug: string;
  slot: ArtisanImageSlot;
  filePath: string;
  ext: string;
  aiModel: string | null;
  aiSeed: string | null;
};

export async function ingestOneArtisan(
  args: IngestOneArtisanArgs,
): Promise<IngestOneResult> {
  const {
    uploadEndpoint,
    artisanId,
    artisanSlug,
    slot,
    filePath,
    ext,
    aiModel,
    aiSeed,
  } = args;

  const fileBytes = readFileSync(filePath);
  const mime = MIME_BY_EXT[ext] ?? "application/octet-stream";
  const file = new File([new Uint8Array(fileBytes)], `${slot.slot_id}${ext}`, {
    type: mime,
  });

  const form = new FormData();
  form.append("artisanId", artisanId);
  form.append("artisanSlug", artisanSlug);
  form.append("role", slot.role);
  form.append("position", String(slot.position));
  form.append("altText", slot.alt_text);
  form.append("aiPrompt", slot.prompt);
  if (aiModel) form.append("aiModel", aiModel);
  if (aiSeed) form.append("aiSeed", aiSeed);
  form.append("file", file);

  const res = await fetch(`${uploadEndpoint}/api/upload/artisan`, {
    method: "POST",
    body: form,
  });
  if (!res.ok) {
    throw new Error(
      `POST /api/upload/artisan failed: ${res.status} ${await res.text()}`,
    );
  }
  const response = await res.json();

  const stemWithDir = filePath.slice(0, filePath.length - ext.length);
  const uploadedPath = `${stemWithDir}.uploaded${ext}`;
  renameSync(filePath, uploadedPath);

  return { uploadedPath, response };
}

// ---------------------------------------------------------------------------
// Category variants — collection-page heroes (no filters, keyed by category).
// ---------------------------------------------------------------------------

/** Build a Set of `${role}|${position}` for every existing category_images row. */
export async function existingCategorySlotKeys(
  db: any,
  categoryId: string,
): Promise<Set<string>> {
  const rows = (await db
    .select({ role: categoryImages.role, position: categoryImages.position })
    .from(categoryImages)
    .where(eq(categoryImages.categoryId, categoryId))) as Array<{
    role: string;
    position: number;
  }>;
  const keys = new Set<string>();
  for (const r of rows) keys.add(`${r.role}|${r.position}`);
  return keys;
}

export type IngestOneCategoryArgs = {
  uploadEndpoint: string;
  categoryId: string;
  categorySlug: string;
  role: string;
  position: number;
  altText: string;
  aiPrompt: string;
  filePath: string;
  ext: string;
  aiModel: string | null;
  aiSeed: string | null;
};

export async function ingestOneCategory(
  args: IngestOneCategoryArgs,
): Promise<IngestOneResult> {
  const {
    uploadEndpoint,
    categoryId,
    categorySlug,
    role,
    position,
    altText,
    aiPrompt,
    filePath,
    ext,
    aiModel,
    aiSeed,
  } = args;

  const fileBytes = readFileSync(filePath);
  const mime = MIME_BY_EXT[ext] ?? "application/octet-stream";
  const file = new File([new Uint8Array(fileBytes)], `${categorySlug}${ext}`, {
    type: mime,
  });

  const form = new FormData();
  form.append("categoryId", categoryId);
  form.append("categorySlug", categorySlug);
  form.append("role", role);
  form.append("position", String(position));
  form.append("altText", altText);
  form.append("aiPrompt", aiPrompt);
  if (aiModel) form.append("aiModel", aiModel);
  if (aiSeed) form.append("aiSeed", aiSeed);
  form.append("file", file);

  const res = await fetch(`${uploadEndpoint}/api/upload/category`, {
    method: "POST",
    body: form,
  });
  if (!res.ok) {
    throw new Error(
      `POST /api/upload/category failed: ${res.status} ${await res.text()}`,
    );
  }
  const response = await res.json();

  const stemWithDir = filePath.slice(0, filePath.length - ext.length);
  const uploadedPath = `${stemWithDir}.uploaded${ext}`;
  renameSync(filePath, uploadedPath);

  return { uploadedPath, response };
}

/**
 * Reads the file at `filePath`, POSTs it to /api/upload with full manifest
 * metadata, and on success renames it to <slot_id>.uploaded.<ext>.
 *
 * Throws on upload failure. Caller is responsible for catching and reporting.
 */
export async function ingestOne(args: IngestOneArgs): Promise<IngestOneResult> {
  const {
    uploadEndpoint,
    productId,
    productSlug,
    slot,
    filePath,
    ext,
    aiModel,
    aiSeed,
  } = args;

  const fileBytes = readFileSync(filePath);
  const mime = MIME_BY_EXT[ext] ?? "application/octet-stream";
  const file = new File([new Uint8Array(fileBytes)], `${slot.slot_id}${ext}`, {
    type: mime,
  });

  const form = new FormData();
  form.append("productId", productId);
  form.append("productSlug", productSlug);
  form.append("role", slot.role);
  form.append("position", String(slot.position));
  form.append("filters", JSON.stringify(toFilterInputs(slot.filters)));
  form.append("altText", slot.alt_text);
  form.append("aiPrompt", slot.prompt);
  if (aiModel) form.append("aiModel", aiModel);
  if (aiSeed) form.append("aiSeed", aiSeed);
  form.append("file", file);

  const res = await fetch(`${uploadEndpoint}/api/upload`, {
    method: "POST",
    body: form,
  });
  if (!res.ok) {
    throw new Error(`POST /api/upload failed: ${res.status} ${await res.text()}`);
  }
  const response = await res.json();

  const stemWithDir = filePath.slice(0, filePath.length - ext.length);
  const uploadedPath = `${stemWithDir}.uploaded${ext}`;
  renameSync(filePath, uploadedPath);

  return { uploadedPath, response };
}
