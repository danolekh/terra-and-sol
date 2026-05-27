/**
 * Ingest images for a category or for the artisans scope.
 *
 * Reads the appropriate manifest, finds files matching each slot_id in the
 * per-subject subdirs, and POSTs each one to the upload server with the
 * role/position/(filters/)alt-text/AI-prompt pre-filled from the manifest.
 *
 * After a successful upload the source file is renamed
 * `<slot_id>.uploaded.<ext>` so re-runs skip it. As a belt-and-suspenders
 * check, the script also queries productImages / artisanImages for an
 * existing row matching the slot before POSTing and skips silently if one
 * is found.
 *
 * Requires the upload server to be running (`npm run upload:dev`).
 *
 * Usage:
 *   npm run ingest:images <categorySlug>     # any seeded product category
 *   npm run ingest:images artisans           # the artisan scope
 */

import { config } from "dotenv";
import { createDb } from "./lib/d1-db";
import {
  existingArtisanSlotKeys,
  existingSlotKeys,
  findSourceFile,
  ingestOne,
  ingestOneArtisan,
  slotKey,
  uploadedFileExists,
} from "./lib/ingest-one";
import { productDir, readManifest } from "./lib/seed-manifest";
import {
  artisanDir,
  readArtisanManifest,
} from "./lib/seed-artisan-manifest";

config({ path: [".env.local", ".env"] });

const UPLOAD_SERVER =
  process.env.UPLOAD_SERVER_URL ??
  `http://localhost:${process.env.UPLOAD_SERVER_PORT ?? 3001}`;

const ARTISANS_SCOPE = "artisans";

type ProductLookup = { id: string; name: string; slug: string };
type ArtisanLookup = { id: string; name: string; slug: string };

async function fetchProducts(): Promise<ProductLookup[]> {
  const res = await fetch(`${UPLOAD_SERVER}/api/products`);
  if (!res.ok) {
    throw new Error(`GET /api/products failed: ${res.status} ${await res.text()}`);
  }
  return (await res.json()) as ProductLookup[];
}

async function fetchArtisans(): Promise<ArtisanLookup[]> {
  const res = await fetch(`${UPLOAD_SERVER}/api/artisans`);
  if (!res.ok) {
    throw new Error(`GET /api/artisans failed: ${res.status} ${await res.text()}`);
  }
  return (await res.json()) as ArtisanLookup[];
}

type Summary = {
  uploaded: number;
  skippedExisting: number;
  missing: number;
  alreadyDone: number;
  errors: number;
};

function emptySummary(): Summary {
  return { uploaded: 0, skippedExisting: 0, missing: 0, alreadyDone: 0, errors: 0 };
}

function printSummary(s: Summary) {
  console.log(
    `\nSummary: ${s.uploaded} uploaded, ${s.alreadyDone} already-uploaded files, ` +
      `${s.skippedExisting} already-in-DB skips, ${s.missing} missing, ${s.errors} errors`,
  );
}

async function ingestProductCategory(categorySlug: string): Promise<Summary> {
  const manifest = readManifest(categorySlug);
  const allProducts = await fetchProducts();
  const idBySlug = new Map(allProducts.map((p) => [p.slug, p.id]));

  const { db, client } = createDb(process.env.DATABASE_URL!);
  await client.connect();

  const summary = emptySummary();

  try {
    for (const product of manifest.products) {
      const productId = idBySlug.get(product.slug);
      if (!productId) {
        console.warn(
          `Product slug "${product.slug}" not found in DB — skipping. Run \`npm run db:seed:${categorySlug}\` first.`,
        );
        continue;
      }

      const dir = productDir(categorySlug, product.slug);
      const existingKeys = await existingSlotKeys(db, productId);

      console.log(`\n${product.slug}`);

      for (const slot of product.images) {
        const source = findSourceFile(dir, slot.slot_id);

        if (!source) {
          if (uploadedFileExists(dir, slot.slot_id)) {
            summary.alreadyDone += 1;
            console.log(`  · ${slot.slot_id}: already uploaded (file marker)`);
          } else {
            summary.missing += 1;
            console.log(`  · ${slot.slot_id}: waiting for file`);
          }
          continue;
        }

        const key = slotKey(slot.role, slot.filters);
        if (existingKeys.has(key)) {
          summary.skippedExisting += 1;
          console.log(
            `  · ${slot.slot_id}: already in DB (role + filters match) — leaving file as-is`,
          );
          continue;
        }

        try {
          const result = await ingestOne({
            uploadEndpoint: UPLOAD_SERVER,
            productId,
            productSlug: product.slug,
            slot,
            filePath: source.path,
            ext: source.ext,
            aiModel: manifest.ai_model_default,
            aiSeed: manifest.ai_seed_default,
          });
          existingKeys.add(key);
          summary.uploaded += 1;
          console.log(
            `  ✓ ${slot.slot_id}: uploaded → ${result.uploadedPath.split(/[\\/]/).pop()}`,
          );
        } catch (err) {
          summary.errors += 1;
          console.error(`  ✗ ${slot.slot_id}: ${(err as Error).message}`);
        }
      }
    }
  } finally {
    await client.end();
  }

  return summary;
}

async function ingestArtisans(): Promise<Summary> {
  const manifest = readArtisanManifest();
  const all = await fetchArtisans();
  const idBySlug = new Map(all.map((a) => [a.slug, a.id]));

  const { db, client } = createDb(process.env.DATABASE_URL!);
  await client.connect();

  const summary = emptySummary();

  try {
    for (const entry of manifest.artisans) {
      const artisanId = idBySlug.get(entry.slug);
      if (!artisanId) {
        console.warn(
          `Artisan slug "${entry.slug}" not found in DB — skipping. Run \`npm run db:seed:artisans\` first.`,
        );
        continue;
      }

      const dir = artisanDir(entry.slug);
      const existingKeys = await existingArtisanSlotKeys(db, artisanId);

      console.log(`\n${entry.slug}`);

      for (const slot of entry.images) {
        const source = findSourceFile(dir, slot.slot_id);

        if (!source) {
          if (uploadedFileExists(dir, slot.slot_id)) {
            summary.alreadyDone += 1;
            console.log(`  · ${slot.slot_id}: already uploaded (file marker)`);
          } else {
            summary.missing += 1;
            console.log(`  · ${slot.slot_id}: waiting for file`);
          }
          continue;
        }

        const key = `${slot.role}|${slot.position}`;
        if (existingKeys.has(key)) {
          summary.skippedExisting += 1;
          console.log(
            `  · ${slot.slot_id}: already in DB (role + position match) — leaving file as-is`,
          );
          continue;
        }

        try {
          const result = await ingestOneArtisan({
            uploadEndpoint: UPLOAD_SERVER,
            artisanId,
            artisanSlug: entry.slug,
            slot,
            filePath: source.path,
            ext: source.ext,
            aiModel: manifest.ai_model_default,
            aiSeed: manifest.ai_seed_default,
          });
          existingKeys.add(key);
          summary.uploaded += 1;
          console.log(
            `  ✓ ${slot.slot_id}: uploaded → ${result.uploadedPath.split(/[\\/]/).pop()}`,
          );
        } catch (err) {
          summary.errors += 1;
          console.error(`  ✗ ${slot.slot_id}: ${(err as Error).message}`);
        }
      }
    }
  } finally {
    await client.end();
  }

  return summary;
}

async function main() {
  const scope = process.argv[2];
  if (!scope) {
    console.error("Usage: npm run ingest:images <categorySlug | artisans>");
    process.exit(1);
  }

  try {
    const health = await fetch(`${UPLOAD_SERVER}/api/health`);
    if (!health.ok) throw new Error(`health check returned ${health.status}`);
  } catch (err) {
    console.error(
      `Cannot reach upload server at ${UPLOAD_SERVER}. Start it with \`npm run upload:dev\`.`,
    );
    console.error(`  ${(err as Error).message}`);
    process.exit(1);
  }

  const summary =
    scope === ARTISANS_SCOPE
      ? await ingestArtisans()
      : await ingestProductCategory(scope);

  printSummary(summary);

  if (summary.errors > 0) process.exit(1);
}

main().catch((err) => {
  console.error("ingest failed:", err);
  process.exit(1);
});
