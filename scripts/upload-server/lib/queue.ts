/**
 * In-memory queue powering the userscript-driven image-generation pipeline.
 *
 * `start(categorySlug)` rebuilds the queue from the appropriate manifest,
 * skipping slots that already have a `.uploaded.<ext>` marker file or a
 * matching row in the DB. Orphan files (mid-flight crashes) get ingested
 * inline. Remaining slots are ordered by subjectSlug then position so the
 * userscript can batch all of subject A before moving on to subject B (one
 * ChatGPT conversation per subject). The first slot of each subject is
 * flagged `isNewProduct: true`.
 *
 * The queue dispatches on subjectType: products use the existing
 * scripts/lib/seed-manifest.ts + ingestOne path; artisans use the parallel
 * scripts/lib/seed-artisan-manifest.ts + ingestOneArtisan path. The wire
 * format stays the same — `categorySlug = "artisans"` is the magic value
 * the userscript uses to opt into the artisan side.
 *
 * Claims have a 5-minute TTL — a tab that crashes silently releases its slot
 * back to pending without needing a heartbeat.
 *
 * State lives only in-memory. The durable source of truth is the
 * `.uploaded.<ext>` file on disk + the productImages / artisanImages DB rows.
 * Crash-restart just calls `start` again and the queue rebuilds from those.
 */

import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { artisans, categories, products } from "#/db/schema";
import {
  existingArtisanSlotKeys,
  existingCategorySlotKeys,
  existingSlotKeys,
  findSourceFile,
  ingestOne,
  ingestOneArtisan,
  ingestOneCategory,
  slotKey,
  uploadedFileExists,
} from "../../lib/ingest-one";
import {
  type ImageSlot,
  productDir,
  readManifest,
} from "../../lib/seed-manifest";
import {
  type ArtisanImageSlot,
  artisanDir,
  readArtisanManifest,
} from "../../lib/seed-artisan-manifest";
import {
  type SiteImageSlot,
  readSiteManifest,
  SITE_ROOT,
} from "../../lib/seed-site-manifest";
import { ingestStaticSlot } from "../../lib/ingest-site-core";
import { db } from "./db";

const CLAIM_TTL_MS = 5 * 60 * 1000;
const ARTISANS_SCOPE = "artisans";
const SITE_SCOPE = "site";

function uploadEndpoint(): string {
  return (
    process.env.UPLOAD_SERVER_URL ??
    `http://localhost:${process.env.UPLOAD_SERVER_PORT ?? 3001}`
  );
}

export type SubjectType = "product" | "artisan" | "site";

/**
 * `productSlug` and `productId` are polymorphic identifiers: for product
 * subjects they refer to the product; for artisan subjects they refer to the
 * artisan. The names are kept for wire-compatibility with the userscript
 * which sends `productSlug` in every request.
 */
export type QueueItem = {
  productSlug: string;
  productId: string;
  slot: ImageSlot | ArtisanImageSlot | SiteImageSlot;
  isNewProduct: boolean;
  index: number; // 1-based position in the original pending list
};

type Claim = { at: number; item: QueueItem };

export type Failure = {
  productSlug: string;
  slotId: string;
  reason: string;
  at: number;
};

type CategoryState = {
  categorySlug: string;
  subjectType: SubjectType;
  aiModelDefault: string | null;
  aiSeedDefault: string | null;
  total: number;
  doneOnStart: number;
  pending: QueueItem[];
  claimed: Map<string, Claim>;
  failed: Failure[];
  startedAt: number;
};

const itemKey = (productSlug: string, slotId: string) =>
  `${productSlug}/${slotId}`;

function extFromMime(mime: string): string {
  if (mime === "image/png") return ".png";
  if (mime === "image/jpeg" || mime === "image/jpg") return ".jpg";
  if (mime === "image/webp") return ".webp";
  return ".png";
}

/** Stable "already done" key for an artisan slot. (role, position) is unique within an artisan. */
function artisanSlotKey(role: string, position: number): string {
  return `${role}|${position}`;
}

class Queue {
  private states = new Map<string, CategoryState>();

  async start(
    categorySlug: string,
  ): Promise<{ total: number; remaining: number; done: number; failed: number }> {
    if (categorySlug === ARTISANS_SCOPE) return this.startArtisans();
    if (categorySlug === SITE_SCOPE) return this.startSite();
    return this.startProducts(categorySlug);
  }

  private async startProducts(
    categorySlug: string,
  ): Promise<{ total: number; remaining: number; done: number; failed: number }> {
    const manifest = readManifest(categorySlug);

    const productRows = await db
      .select({ id: products.id, slug: products.slug })
      .from(products);
    const idBySlug = new Map(productRows.map((r) => [r.slug, r.id]));

    let doneOnStart = 0;
    const orphanFailures: Failure[] = [];

    const itemsByProduct: Array<{
      productSlug: string;
      productId: string;
      slots: ImageSlot[];
    }> = [];

    for (const product of manifest.products) {
      const productId = idBySlug.get(product.slug);
      if (!productId) continue;

      const dir = productDir(categorySlug, product.slug);
      const existingKeys = await existingSlotKeys(db, productId);

      const productCandidates: ImageSlot[] = [];

      for (const slot of product.images) {
        if (uploadedFileExists(dir, slot.slot_id)) {
          doneOnStart += 1;
          continue;
        }

        if (existingKeys.has(slotKey(slot.role, slot.filters))) {
          doneOnStart += 1;
          continue;
        }

        const source = findSourceFile(dir, slot.slot_id);
        if (source) {
          try {
            await ingestOne({
              uploadEndpoint: uploadEndpoint(),
              productId,
              productSlug: product.slug,
              slot,
              filePath: source.path,
              ext: source.ext,
              aiModel: manifest.ai_model_default,
              aiSeed: manifest.ai_seed_default,
            });
            existingKeys.add(slotKey(slot.role, slot.filters));
            doneOnStart += 1;
            continue;
          } catch (err) {
            orphanFailures.push({
              productSlug: product.slug,
              slotId: slot.slot_id,
              reason: `orphan-ingest-failed: ${(err as Error).message}`,
              at: Date.now(),
            });
          }
        }

        productCandidates.push(slot);
      }

      if (productCandidates.length > 0) {
        itemsByProduct.push({
          productSlug: product.slug,
          productId,
          slots: productCandidates,
        });
      }
    }

    const pending = buildPendingList(itemsByProduct);
    const total = doneOnStart + pending.length + orphanFailures.length;

    this.states.set(categorySlug, {
      categorySlug,
      subjectType: "product",
      aiModelDefault: manifest.ai_model_default,
      aiSeedDefault: manifest.ai_seed_default,
      total,
      doneOnStart,
      pending,
      claimed: new Map(),
      failed: orphanFailures,
      startedAt: Date.now(),
    });

    return {
      total,
      remaining: pending.length,
      done: doneOnStart,
      failed: orphanFailures.length,
    };
  }

  private async startArtisans(): Promise<{
    total: number;
    remaining: number;
    done: number;
    failed: number;
  }> {
    const manifest = readArtisanManifest();

    const artisanRows = await db
      .select({ id: artisans.id, slug: artisans.slug })
      .from(artisans);
    const idBySlug = new Map(artisanRows.map((r) => [r.slug, r.id]));

    let doneOnStart = 0;
    const orphanFailures: Failure[] = [];

    const itemsByArtisan: Array<{
      productSlug: string;
      productId: string;
      slots: ArtisanImageSlot[];
    }> = [];

    for (const entry of manifest.artisans) {
      const artisanId = idBySlug.get(entry.slug);
      if (!artisanId) continue;

      const dir = artisanDir(entry.slug);
      const existingKeys = await existingArtisanSlotKeys(db, artisanId);

      const candidates: ArtisanImageSlot[] = [];

      for (const slot of entry.images) {
        if (uploadedFileExists(dir, slot.slot_id)) {
          doneOnStart += 1;
          continue;
        }

        if (existingKeys.has(artisanSlotKey(slot.role, slot.position))) {
          doneOnStart += 1;
          continue;
        }

        const source = findSourceFile(dir, slot.slot_id);
        if (source) {
          try {
            await ingestOneArtisan({
              uploadEndpoint: uploadEndpoint(),
              artisanId,
              artisanSlug: entry.slug,
              slot,
              filePath: source.path,
              ext: source.ext,
              aiModel: manifest.ai_model_default,
              aiSeed: manifest.ai_seed_default,
            });
            existingKeys.add(artisanSlotKey(slot.role, slot.position));
            doneOnStart += 1;
            continue;
          } catch (err) {
            orphanFailures.push({
              productSlug: entry.slug,
              slotId: slot.slot_id,
              reason: `orphan-ingest-failed: ${(err as Error).message}`,
              at: Date.now(),
            });
          }
        }

        candidates.push(slot);
      }

      if (candidates.length > 0) {
        itemsByArtisan.push({
          productSlug: entry.slug,
          productId: artisanId,
          slots: candidates,
        });
      }
    }

    const pending = buildPendingList(itemsByArtisan);
    const total = doneOnStart + pending.length + orphanFailures.length;

    this.states.set(ARTISANS_SCOPE, {
      categorySlug: ARTISANS_SCOPE,
      subjectType: "artisan",
      aiModelDefault: manifest.ai_model_default,
      aiSeedDefault: manifest.ai_seed_default,
      total,
      doneOnStart,
      pending,
      claimed: new Map(),
      failed: orphanFailures,
      startedAt: Date.now(),
    });

    return {
      total,
      remaining: pending.length,
      done: doneOnStart,
      failed: orphanFailures.length,
    };
  }

  private async startSite(): Promise<{
    total: number;
    remaining: number;
    done: number;
    failed: number;
  }> {
    const manifest = readSiteManifest();

    const categoryRows = await db
      .select({ id: categories.id, slug: categories.slug })
      .from(categories);
    const idBySlug = new Map(categoryRows.map((r) => [r.slug, r.id]));

    let doneOnStart = 0;
    const orphanFailures: Failure[] = [];
    // Each site slot is its own "subject" (one ChatGPT conversation each) since
    // the editorial scenes are unrelated.
    const itemsBySlot: Array<{
      productSlug: string;
      productId: string;
      slots: SiteImageSlot[];
    }> = [];

    for (const slot of manifest.images) {
      const categoryId =
        slot.store === "r2" ? idBySlug.get(slot.categorySlug ?? "") : undefined;
      if (slot.store === "r2" && !categoryId) {
        orphanFailures.push({
          productSlug: slot.slot_id,
          slotId: slot.slot_id,
          reason: `category "${slot.categorySlug}" not seeded`,
          at: Date.now(),
        });
        continue;
      }

      if (uploadedFileExists(SITE_ROOT, slot.slot_id)) {
        doneOnStart += 1;
        continue;
      }
      if (
        slot.store === "r2" &&
        categoryId &&
        (await existingCategorySlotKeys(db, categoryId)).has("hero|0")
      ) {
        doneOnStart += 1;
        continue;
      }

      const source = findSourceFile(SITE_ROOT, slot.slot_id);
      if (source) {
        try {
          if (slot.store === "public") {
            await ingestStaticSlot(
              slot.slot_id,
              slot.width,
              slot.alt_text,
              source.path,
              source.ext,
              { height: slot.height, fit: slot.fit },
            );
          } else {
            await ingestOneCategory({
              uploadEndpoint: uploadEndpoint(),
              categoryId: categoryId!,
              categorySlug: slot.categorySlug!,
              role: "hero",
              position: 0,
              altText: slot.alt_text,
              aiPrompt: slot.prompt,
              filePath: source.path,
              ext: source.ext,
              aiModel: manifest.ai_model_default,
              aiSeed: manifest.ai_seed_default,
            });
          }
          doneOnStart += 1;
          continue;
        } catch (err) {
          orphanFailures.push({
            productSlug: slot.slot_id,
            slotId: slot.slot_id,
            reason: `orphan-ingest-failed: ${(err as Error).message}`,
            at: Date.now(),
          });
        }
      }

      itemsBySlot.push({
        productSlug: slot.slot_id,
        productId: categoryId ?? "",
        slots: [slot],
      });
    }

    const pending = buildPendingList(itemsBySlot);
    const total = doneOnStart + pending.length + orphanFailures.length;

    this.states.set(SITE_SCOPE, {
      categorySlug: SITE_SCOPE,
      subjectType: "site",
      aiModelDefault: manifest.ai_model_default,
      aiSeedDefault: manifest.ai_seed_default,
      total,
      doneOnStart,
      pending,
      claimed: new Map(),
      failed: orphanFailures,
      startedAt: Date.now(),
    });

    return {
      total,
      remaining: pending.length,
      done: doneOnStart,
      failed: orphanFailures.length,
    };
  }

  next(
    categorySlug: string,
  ): { item: QueueItem; total: number } | null {
    const state = this.states.get(categorySlug);
    if (!state) {
      throw new Error(
        `Queue not started for category "${categorySlug}". Call POST /api/queue/start first.`,
      );
    }

    const now = Date.now();
    for (const [k, claim] of state.claimed) {
      if (now - claim.at > CLAIM_TTL_MS) {
        state.claimed.delete(k);
        state.pending.unshift(claim.item);
      }
    }

    const item = state.pending.shift();
    if (!item) return null;

    state.claimed.set(itemKey(item.productSlug, item.slot.slot_id), {
      at: now,
      item,
    });
    return { item, total: state.total };
  }

  async complete(
    categorySlug: string,
    productSlug: string,
    slotId: string,
    fileBuffer: Buffer,
    mimeType: string,
  ): Promise<{ imageId: string }> {
    const state = this.states.get(categorySlug);
    if (!state) {
      throw new Error(`Queue not started for category "${categorySlug}".`);
    }

    const key = itemKey(productSlug, slotId);
    const claim = state.claimed.get(key);
    if (!claim) {
      throw new Error(
        `Slot ${key} is not currently claimed (TTL expired or never claimed).`,
      );
    }

    const ext = extFromMime(mimeType);
    const dir =
      state.subjectType === "artisan"
        ? artisanDir(productSlug)
        : state.subjectType === "site"
          ? SITE_ROOT
          : productDir(categorySlug, productSlug);
    mkdirSync(dir, { recursive: true });
    const filePath = join(dir, `${slotId}${ext}`);
    writeFileSync(filePath, fileBuffer);

    try {
      let imageId = "";
      if (state.subjectType === "site") {
        const slot = claim.item.slot as SiteImageSlot;
        if (slot.store === "public") {
          await ingestStaticSlot(
            slot.slot_id,
            slot.width,
            slot.alt_text,
            filePath,
            ext,
            { height: slot.height, fit: slot.fit },
          );
        } else {
          const r = await ingestOneCategory({
            uploadEndpoint: uploadEndpoint(),
            categoryId: claim.item.productId,
            categorySlug: slot.categorySlug!,
            role: "hero",
            position: 0,
            altText: slot.alt_text,
            aiPrompt: slot.prompt,
            filePath,
            ext,
            aiModel: state.aiModelDefault,
            aiSeed: state.aiSeedDefault,
          });
          imageId = (r.response as { imageId?: string }).imageId ?? "";
        }
      } else if (state.subjectType === "artisan") {
        const r = await ingestOneArtisan({
          uploadEndpoint: uploadEndpoint(),
          artisanId: claim.item.productId,
          artisanSlug: productSlug,
          slot: claim.item.slot as ArtisanImageSlot,
          filePath,
          ext,
          aiModel: state.aiModelDefault,
          aiSeed: state.aiSeedDefault,
        });
        imageId = (r.response as { imageId?: string }).imageId ?? "";
      } else {
        const r = await ingestOne({
          uploadEndpoint: uploadEndpoint(),
          productId: claim.item.productId,
          productSlug,
          slot: claim.item.slot as ImageSlot,
          filePath,
          ext,
          aiModel: state.aiModelDefault,
          aiSeed: state.aiSeedDefault,
        });
        imageId = (r.response as { imageId?: string }).imageId ?? "";
      }
      state.claimed.delete(key);
      return { imageId };
    } catch (err) {
      state.claimed.delete(key);
      state.failed.push({
        productSlug,
        slotId,
        reason: `ingest-error: ${(err as Error).message}`,
        at: Date.now(),
      });
      throw err;
    }
  }

  fail(
    categorySlug: string,
    productSlug: string,
    slotId: string,
    reason: string,
  ): void {
    const state = this.states.get(categorySlug);
    if (!state) {
      throw new Error(`Queue not started for category "${categorySlug}".`);
    }
    state.claimed.delete(itemKey(productSlug, slotId));
    state.failed.push({ productSlug, slotId, reason, at: Date.now() });
  }

  status(categorySlug: string): {
    total: number;
    done: number;
    remaining: number;
    inFlight: number;
    failed: Failure[];
    doneOnStart: number;
    startedAt: number | null;
  } {
    const state = this.states.get(categorySlug);
    if (!state) {
      return {
        total: 0,
        done: 0,
        remaining: 0,
        inFlight: 0,
        failed: [],
        doneOnStart: 0,
        startedAt: null,
      };
    }
    const inFlight = state.claimed.size;
    const remaining = state.pending.length;
    const done = state.total - remaining - inFlight - state.failed.length;
    return {
      total: state.total,
      done,
      remaining,
      inFlight,
      failed: state.failed.slice(),
      doneOnStart: state.doneOnStart,
      startedAt: state.startedAt,
    };
  }

  stop(categorySlug: string): void {
    this.states.delete(categorySlug);
  }
}

function buildPendingList(
  itemsBySubject: Array<{
    productSlug: string;
    productId: string;
    slots: Array<ImageSlot | ArtisanImageSlot | SiteImageSlot>;
  }>,
): QueueItem[] {
  const pending: QueueItem[] = [];
  let index = 0;
  for (const { productSlug, productId, slots } of itemsBySubject) {
    for (let i = 0; i < slots.length; i++) {
      index += 1;
      pending.push({
        productSlug,
        productId,
        slot: slots[i],
        isNewProduct: i === 0,
        index,
      });
    }
  }
  return pending;
}

export const queue = new Queue();
