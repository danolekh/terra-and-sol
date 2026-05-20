import type { AssetVariant } from "#/db/schema";
import { defaultSrc, imageSrcSet } from "#/lib/media.server";
import type { ImageRole } from "#/lib/variant-match";

// The `src` attribute we bake at the loader. The browser actually picks
// from `srcset`/`sizes`; this is just the fallback + preload anchor.
const DEFAULT_PREFERRED_WIDTH = 720;

export const imageWith = {
  asset: true,
  filters: true,
} as const;

export type RawImage = {
  id: string;
  role: ImageRole;
  position: number;
  asset: {
    storageKey: string;
    altText: string;
    blurhash: string | null;
    blurDataUri: string | null;
    dominantColorHex: string | null;
    variants: AssetVariant[];
    width: number;
    height: number;
  };
  filters: Array<{
    attributeName: string;
    valueText: string | null;
    valueNumeric: string | null;
    valueBoolean: boolean | null;
  }>;
};

export type CardImage = {
  src: string;
  srcSet: string;
  alt: string;
  blurDataUri: string | null;
  dominantColorHex: string | null;
  width: number;
  height: number;
};

export type ProductImage = CardImage & {
  id: string;
  role: ImageRole;
  position: number;
  filters: Array<{
    attributeName: string;
    valueText: string | null;
    valueNumeric: string | null;
    valueBoolean: boolean | null;
  }>;
};

export function flattenImage(img: RawImage): ProductImage {
  const { storageKey, variants } = img.asset;
  return {
    id: img.id,
    role: img.role,
    position: img.position,
    src: defaultSrc(storageKey, variants, DEFAULT_PREFERRED_WIDTH),
    srcSet: imageSrcSet(variants),
    alt: img.asset.altText,
    blurDataUri: img.asset.blurDataUri,
    dominantColorHex: img.asset.dominantColorHex,
    width: img.asset.width,
    height: img.asset.height,
    filters: img.filters,
  };
}

export function toCardImage(img: CardImage | null): CardImage | null {
  if (!img) return null;
  return {
    src: img.src,
    srcSet: img.srcSet,
    alt: img.alt,
    blurDataUri: img.blurDataUri,
    dominantColorHex: img.dominantColorHex,
    width: img.width,
    height: img.height,
  };
}
