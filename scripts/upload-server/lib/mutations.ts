import { randomUUID } from "node:crypto";
import {
  artisanImages,
  categoryImages,
  mediaAssets,
  productImages,
  productImageFilters,
  type AssetVariant,
} from "#/db/schema";
import { db } from "./db";

export type ImageRole = "hero" | "gallery" | "lifestyle" | "detail" | "scale" | "swatch";
export type ArtisanImageRole = "portrait" | "studio" | "process" | "gallery";

export type FilterInput = {
  attributeName: string;
  valueText?: string | null;
  valueNumeric?: string | null;
  valueBoolean?: boolean | null;
};

export type CreateImageInput = {
  productId: string;
  role: ImageRole;
  position: number;
  filters: FilterInput[];
  asset: {
    storageKey: string;
    mimeType: string;
    width: number;
    height: number;
    bytes: number;
    blurhash: string;
    blurDataUri: string;
    dominantColorHex: string;
    variants: AssetVariant[];
    altText: string;
    aiPrompt: string | null;
    aiModel: string | null;
    aiSeed: string | null;
  };
};

export type CreateImageResult = {
  imageId: string;
  mediaAssetId: string;
  storageKey: string;
};

export async function createProductImage(
  input: CreateImageInput,
): Promise<CreateImageResult> {
  const aiGenerated = Boolean(
    input.asset.aiPrompt || input.asset.aiModel || input.asset.aiSeed,
  );

  return db.transaction(async (tx) => {
    const mediaAssetId = randomUUID();
    await tx.insert(mediaAssets).values({
      id: mediaAssetId,
      storageKey: input.asset.storageKey,
      mimeType: input.asset.mimeType,
      width: input.asset.width,
      height: input.asset.height,
      bytes: input.asset.bytes,
      blurhash: input.asset.blurhash,
      blurDataUri: input.asset.blurDataUri,
      dominantColorHex: input.asset.dominantColorHex,
      variants: input.asset.variants,
      altText: input.asset.altText,
      aiGenerated,
      aiPrompt: input.asset.aiPrompt,
      aiModel: input.asset.aiModel,
      aiSeed: input.asset.aiSeed,
    });

    const imageId = randomUUID();
    await tx.insert(productImages).values({
      id: imageId,
      productId: input.productId,
      mediaAssetId,
      role: input.role,
      position: input.position,
    });

    if (input.filters.length > 0) {
      await tx.insert(productImageFilters).values(
        input.filters.map((f) => ({
          id: randomUUID(),
          productImageId: imageId,
          attributeName: f.attributeName,
          valueText: f.valueText ?? null,
          valueNumeric: f.valueNumeric ?? null,
          valueBoolean: f.valueBoolean ?? null,
        })),
      );
    }

    return { imageId, mediaAssetId, storageKey: input.asset.storageKey };
  });
}

// ---------------------------------------------------------------------------
// Artisan images
// ---------------------------------------------------------------------------

export type CreateArtisanImageInput = {
  artisanId: string;
  role: ArtisanImageRole;
  position: number;
  asset: CreateImageInput["asset"];
};

/**
 * Inserts a media_asset and an artisan_images row pointing to it. Mirrors
 * createProductImage but writes to the artisan side of the schema. No
 * filters — artisans have no variant axes.
 */
export async function createArtisanImage(
  input: CreateArtisanImageInput,
): Promise<CreateImageResult> {
  const aiGenerated = Boolean(
    input.asset.aiPrompt || input.asset.aiModel || input.asset.aiSeed,
  );

  return db.transaction(async (tx) => {
    const mediaAssetId = randomUUID();
    await tx.insert(mediaAssets).values({
      id: mediaAssetId,
      storageKey: input.asset.storageKey,
      mimeType: input.asset.mimeType,
      width: input.asset.width,
      height: input.asset.height,
      bytes: input.asset.bytes,
      blurhash: input.asset.blurhash,
      blurDataUri: input.asset.blurDataUri,
      dominantColorHex: input.asset.dominantColorHex,
      variants: input.asset.variants,
      altText: input.asset.altText,
      aiGenerated,
      aiPrompt: input.asset.aiPrompt,
      aiModel: input.asset.aiModel,
      aiSeed: input.asset.aiSeed,
    });

    const imageId = randomUUID();
    await tx.insert(artisanImages).values({
      id: imageId,
      artisanId: input.artisanId,
      mediaAssetId,
      role: input.role,
      position: input.position,
    });

    return { imageId, mediaAssetId, storageKey: input.asset.storageKey };
  });
}

// ---------------------------------------------------------------------------
// Category images (collection-page heroes)
// ---------------------------------------------------------------------------

export type CreateCategoryImageInput = {
  categoryId: string;
  role: ImageRole; // typically "hero"
  position: number;
  asset: CreateImageInput["asset"];
};

/**
 * Inserts a media_asset and a category_images row pointing to it. Mirrors
 * createArtisanImage but writes to the category side. No filters.
 */
export async function createCategoryImage(
  input: CreateCategoryImageInput,
): Promise<CreateImageResult> {
  const aiGenerated = Boolean(
    input.asset.aiPrompt || input.asset.aiModel || input.asset.aiSeed,
  );

  return db.transaction(async (tx) => {
    const mediaAssetId = randomUUID();
    await tx.insert(mediaAssets).values({
      id: mediaAssetId,
      storageKey: input.asset.storageKey,
      mimeType: input.asset.mimeType,
      width: input.asset.width,
      height: input.asset.height,
      bytes: input.asset.bytes,
      blurhash: input.asset.blurhash,
      blurDataUri: input.asset.blurDataUri,
      dominantColorHex: input.asset.dominantColorHex,
      variants: input.asset.variants,
      altText: input.asset.altText,
      aiGenerated,
      aiPrompt: input.asset.aiPrompt,
      aiModel: input.asset.aiModel,
      aiSeed: input.asset.aiSeed,
    });

    const imageId = randomUUID();
    await tx.insert(categoryImages).values({
      id: imageId,
      categoryId: input.categoryId,
      mediaAssetId,
      role: input.role,
      position: input.position,
    });

    return { imageId, mediaAssetId, storageKey: input.asset.storageKey };
  });
}
