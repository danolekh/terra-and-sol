import sharp from "sharp";
import { encode as encodeBlurhash } from "blurhash";

export type ProbedImage = {
  width: number;
  height: number;
  bytes: number;
  mimeType: string;
  ext: string;
  blurhash: string;
  dominantColorHex: string;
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

  return {
    width: meta.width,
    height: meta.height,
    bytes: buf.byteLength,
    mimeType: FORMAT_TO_MIME[meta.format] ?? `image/${meta.format}`,
    ext: FORMAT_TO_EXT[meta.format] ?? meta.format,
    blurhash,
    dominantColorHex,
  };
}
