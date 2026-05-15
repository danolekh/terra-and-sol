import { randomUUID } from "node:crypto";
import {
  mediaAssets,
  productImages,
  productImageFilters,
} from "#/db/schema";
import { db } from "./db";

export type ImageRole = "hero" | "gallery" | "lifestyle" | "detail" | "scale" | "swatch";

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
    dominantColorHex: string;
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
      dominantColorHex: input.asset.dominantColorHex,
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
