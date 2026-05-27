/**
 * Ingest the "site" scope from `site/manifest.json` (manual fallback to the
 * automated `generate:images site` userscript flow).
 *
 *   store: "public" → optimize the staged image (sharp → capped-width webp)
 *     into `public/site/<slot>.webp` and regenerate `src/lib/site-images.gen.ts`.
 *   store: "r2"     → POST the staged image to /api/upload/category
 *     (→ MinIO/R2 + media_assets + category_images). Requires `npm run upload:dev`.
 *
 * Staged files live at `site/<slot>.<ext>`; each is renamed `<slot>.uploaded.<ext>`
 * after a successful ingest.
 *
 * Usage: npm run ingest:site
 */
import { config } from "dotenv";
import { renameSync } from "node:fs";
import { createDb } from "./lib/d1-db";
import { readSiteManifest, SITE_ROOT } from "./lib/seed-site-manifest";
import {
  GEN_FILE,
  metaFromExisting,
  optimizeToPublic,
  regenerateGenMap,
} from "./lib/ingest-site-core";
import {
  existingCategorySlotKeys,
  findSourceFile,
  ingestOneCategory,
  uploadedFileExists,
} from "./lib/ingest-one";

config({ path: [".env.local", ".env"] });

const UPLOAD_SERVER =
  process.env.UPLOAD_SERVER_URL ??
  `http://localhost:${process.env.UPLOAD_SERVER_PORT ?? 3001}`;

type CategoryLookup = { id: string; slug: string };

async function fetchCategories(): Promise<CategoryLookup[]> {
  const res = await fetch(`${UPLOAD_SERVER}/api/categories`);
  if (!res.ok) {
    throw new Error(`GET /api/categories failed: ${res.status} ${await res.text()}`);
  }
  return (await res.json()) as CategoryLookup[];
}

async function main(): Promise<void> {
  const manifest = readSiteManifest();
  const aiModel = manifest.ai_model_default;
  const aiSeed = manifest.ai_seed_default;

  let uploaded = 0;
  let optimized = 0;
  let alreadyDone = 0;
  let missing = 0;
  let skippedExisting = 0;
  let errors = 0;

  // --- Static slots → public/site/ -----------------------------------------
  for (const slot of manifest.images.filter((s) => s.store === "public")) {
    const source = findSourceFile(SITE_ROOT, slot.slot_id);
    if (source) {
      try {
        await optimizeToPublic(slot.slot_id, slot.width, slot.alt_text, source.path, {
          height: slot.height,
          fit: slot.fit,
        });
        const stem = source.path.slice(0, source.path.length - source.ext.length);
        renameSync(source.path, `${stem}.uploaded${source.ext}`);
        optimized += 1;
        console.log(`  ✓ ${slot.slot_id}: → public/site/${slot.slot_id}.webp`);
      } catch (err) {
        errors += 1;
        console.error(`  ✗ ${slot.slot_id}: ${(err as Error).message}`);
      }
    } else if (await metaFromExisting(slot.slot_id, slot.alt_text)) {
      alreadyDone += 1;
      console.log(`  · ${slot.slot_id}: kept existing public/site/${slot.slot_id}.webp`);
    } else {
      missing += 1;
      console.log(`  · ${slot.slot_id}: waiting for site/${slot.slot_id}.<ext>`);
    }
  }
  const count = await regenerateGenMap();
  console.log(`  → wrote ${GEN_FILE} (${count} static images)`);

  // --- Category-hero slots → upload-server → R2 + category_images ----------
  const r2Slots = manifest.images.filter((s) => s.store === "r2");
  const pendingR2 = r2Slots.filter((s) => findSourceFile(SITE_ROOT, s.slot_id));
  if (pendingR2.length > 0) {
    try {
      const health = await fetch(`${UPLOAD_SERVER}/api/health`);
      if (!health.ok) throw new Error(`status ${health.status}`);
    } catch (err) {
      console.error(
        `\nCannot reach upload server at ${UPLOAD_SERVER} (needed for ${pendingR2.length} category hero(es)). Start it with \`npm run upload:dev\`.`,
      );
      console.error(`  ${(err as Error).message}`);
      process.exit(1);
    }

    const categories = await fetchCategories();
    const idBySlug = new Map(categories.map((c) => [c.slug, c.id]));
    const { db, client } = createDb();
    await client.connect();
    try {
      for (const slot of r2Slots) {
        const categoryId = idBySlug.get(slot.categorySlug!);
        if (!categoryId) {
          console.warn(
            `  · ${slot.slot_id}: category "${slot.categorySlug}" not found in DB — run db:seed:<category> first.`,
          );
          continue;
        }
        const source = findSourceFile(SITE_ROOT, slot.slot_id);
        if (!source) {
          if (uploadedFileExists(SITE_ROOT, slot.slot_id)) {
            alreadyDone += 1;
            console.log(`  · ${slot.slot_id}: already uploaded (file marker)`);
          } else {
            missing += 1;
            console.log(`  · ${slot.slot_id}: waiting for site/${slot.slot_id}.<ext>`);
          }
          continue;
        }
        const existing = await existingCategorySlotKeys(db, categoryId);
        if (existing.has("hero|0")) {
          skippedExisting += 1;
          console.log(`  · ${slot.slot_id}: hero already in DB — leaving file as-is`);
          continue;
        }
        try {
          await ingestOneCategory({
            uploadEndpoint: UPLOAD_SERVER,
            categoryId,
            categorySlug: slot.categorySlug!,
            role: "hero",
            position: 0,
            altText: slot.alt_text,
            aiPrompt: slot.prompt,
            filePath: source.path,
            ext: source.ext,
            aiModel,
            aiSeed,
          });
          uploaded += 1;
          console.log(`  ✓ ${slot.slot_id}: uploaded category hero → R2`);
        } catch (err) {
          errors += 1;
          console.error(`  ✗ ${slot.slot_id}: ${(err as Error).message}`);
        }
      }
    } finally {
      await client.end();
    }
  } else if (r2Slots.length > 0) {
    console.log(
      `  · ${r2Slots.length} category hero slot(s) waiting for staged files (upload-server not contacted).`,
    );
  }

  console.log(
    `\nSummary: ${optimized} optimized, ${uploaded} uploaded, ${alreadyDone} already-done, ` +
      `${skippedExisting} in-DB skips, ${missing} missing, ${errors} errors`,
  );
  if (errors > 0) process.exit(1);
}

main().catch((err) => {
  console.error("ingest:site failed:", err);
  process.exit(1);
});
