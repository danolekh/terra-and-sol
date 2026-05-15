import sharp from "sharp";
import { encode as encodeBlurhash, decode as decodeBlurhash } from "blurhash";
import { ladderFor, VARIANT_FORMAT, VARIANT_QUALITY } from "./image-sizes";

export type ProbedImage = {
  width: number;
  height: number;
  bytes: number;
  mimeType: string;
  ext: string;
  blurhash: string;
  dominantColorHex: string;
  blurDataUri: string;
};

export type VariantDraft = {
  width: number;
  bytes: number;
  format: "webp";
  buffer: Buffer;
};

const FORMAT_TO_MIME: Record<string, string> = {
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
  gif: "image/gif",
  avif: "image/avif",
  tiff: "image/tiff",
  svg: "image/svg+xml",
};

const FORMAT_TO_EXT: Record<string, string> = {
  jpeg: "jpg",
  png: "png",
  webp: "webp",
  gif: "gif",
  avif: "avif",
  tiff: "tif",
  svg: "svg",
};

const toHexByte = (n: number) =>
  Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, "0");

export async function probeImage(buf: Buffer): Promise<ProbedImage> {
  const img = sharp(buf);
  const meta = await img.metadata();
  if (!meta.width || !meta.height || !meta.format) {
    throw new Error("Unable to read image metadata (not a supported image?)");
  }
  const stats = await img.stats();

  // Downscale to ~32px on the long edge for blurhash. ensureAlpha() so we
  // always get 4 channels — blurhash.encode expects RGBA.
  const small = await sharp(buf)
    .resize(32, 32, { fit: "inside" })
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  const blurhash = encodeBlurhash(
    new Uint8ClampedArray(small.data.buffer, small.data.byteOffset, small.data.byteLength),
    small.info.width,
    small.info.height,
    4,
    3,
  );

  // Channel means → hex. stats.channels is [R, G, B, A?]. We use the first
  // three regardless of alpha.
  const [r, g, b] = stats.channels;
  const dominantColorHex = `#${toHexByte(r.mean)}${toHexByte(g.mean)}${toHexByte(b.mean)}`;

  const blurDataUri = await blurhashToDataUri(blurhash);

  return {
    width: meta.width,
    height: meta.height,
    bytes: buf.byteLength,
    mimeType: FORMAT_TO_MIME[meta.format] ?? `image/${meta.format}`,
    ext: FORMAT_TO_EXT[meta.format] ?? meta.format,
    blurhash,
    dominantColorHex,
    blurDataUri,
  };
}

/**
 * Decode a blurhash to a 32×24 PNG and base64-encode it. Used as the
 * `<img>` background while the real bytes load.
 */
export async function blurhashToDataUri(blurhash: string): Promise<string> {
  const w = 32;
  const h = 24;
  const rgba = decodeBlurhash(blurhash, w, h);
  const png = await sharp(Buffer.from(rgba), {
    raw: { width: w, height: h, channels: 4 },
  })
    .png({ compressionLevel: 9 })
    .toBuffer();
  return `data:image/png;base64,${png.toString("base64")}`;
}

/**
 * Resize the original to every ladder rung below its native width. Returns
 * webp-encoded buffers — the caller picks storage keys and uploads them.
 */
export async function generateVariants(
  original: Buffer,
  originalWidth: number,
): Promise<VariantDraft[]> {
  const widths = ladderFor(originalWidth);
  return Promise.all(
    widths.map(async (w) => {
      const out = await sharp(original)
        .resize(w, undefined, { withoutEnlargement: true })
        .webp({ quality: VARIANT_QUALITY })
        .toBuffer();
      return { width: w, bytes: out.byteLength, format: VARIANT_FORMAT, buffer: out };
    }),
  );
}
