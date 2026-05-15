/**
 * Idempotent backfill: walk every media_asset, generate any variants the
 * ladder asks for that aren't already there, and populate blur_data_uri if
 * it's empty.
 *
 * Triggered by `pnpm upload:backfill`. Safe to re-run; missing pieces fill
 * in and existing variants are left alone.
 */

import "dotenv/config";

import { eq } from "drizzle-orm";
import sharp from "sharp";

import { mediaAssets } from "#/db/schema";
import type { AssetVariant } from "#/db/schema";
import { db } from "./lib/db";
import { blurhashToDataUri } from "./lib/image";
import {
  ladderFor,
  VARIANT_FORMAT,
  VARIANT_QUALITY,
} from "./lib/image-sizes";
import {
  ensureBucket,
  getObjectBytes,
  putObject,
  variantKeyFor,
} from "./lib/s3";

type Row = {
  id: string;
  storageKey: string;
  width: number;
  variants: AssetVariant[];
  blurhash: string | null;
  blurDataUri: string | null;
};

async function processRow(row: Row, index: number, total: number): Promise<void> {
  const desired = ladderFor(row.width);
  const have = new Set(
    row.variants.filter((v) => v.format === VARIANT_FORMAT).map((v) => v.width),
  );
  const missing = desired.filter((w) => !have.has(w));
  const needsBlur = !row.blurDataUri && row.blurhash;

  if (missing.length === 0 && !needsBlur) {
    console.log(`[backfill] ${index}/${total} ${row.storageKey} — up to date`);
    return;
  }

  let original: Buffer | null = null;
  const newVariants: AssetVariant[] = [...row.variants];

  for (const w of missing) {
    try {
      original ??= await getObjectBytes(row.storageKey);
      const out = await sharp(original)
        .resize(w, undefined, { withoutEnlargement: true })
        .webp({ quality: VARIANT_QUALITY })
        .toBuffer();
      const key = variantKeyFor(row.storageKey, w);
      await putObject(key, out, "image/webp");
      newVariants.push({
        width: w,
        format: VARIANT_FORMAT,
        key,
        bytes: out.byteLength,
      });
    } catch (err) {
      console.error(
        `[backfill]   failed to generate ${w}w for ${row.storageKey}:`,
        err,
      );
    }
  }

  newVariants.sort((a, b) => a.width - b.width);

  let blurDataUri = row.blurDataUri;
  if (needsBlur && row.blurhash) {
    try {
      blurDataUri = await blurhashToDataUri(row.blurhash);
    } catch (err) {
      console.error(
        `[backfill]   failed to decode blurhash for ${row.storageKey}:`,
        err,
      );
    }
  }

  await db
    .update(mediaAssets)
    .set({ variants: newVariants, blurDataUri })
    .where(eq(mediaAssets.id, row.id));

  const blurNote = blurDataUri && !row.blurDataUri ? ", blur_data_uri filled" : "";
  console.log(
    `[backfill] ${index}/${total} ${row.storageKey} — ${missing.length} new variants${blurNote}`,
  );
}

async function main() {
  await ensureBucket();

  const rows = await db
    .select({
      id: mediaAssets.id,
      storageKey: mediaAssets.storageKey,
      width: mediaAssets.width,
      variants: mediaAssets.variants,
      blurhash: mediaAssets.blurhash,
      blurDataUri: mediaAssets.blurDataUri,
    })
    .from(mediaAssets);

  console.log(`[backfill] scanning ${rows.length} media_assets`);

  for (let i = 0; i < rows.length; i++) {
    await processRow(rows[i], i + 1, rows.length);
  }

  console.log(`[backfill] done`);
  process.exit(0);
}

main().catch((err) => {
  console.error("[backfill] failed:", err);
  process.exit(1);
});
