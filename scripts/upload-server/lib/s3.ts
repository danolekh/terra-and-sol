import {
  S3Client,
  HeadBucketCommand,
  CreateBucketCommand,
  PutObjectCommand,
  PutBucketPolicyCommand,
  GetObjectCommand,
} from "@aws-sdk/client-s3";
import type { AssetVariant } from "#/db/schema";

function env(name: string): string {
  const v = process.env[name];
  if (!v) throw new Error(`Missing env var: ${name}`);
  return v;
}

export const S3_BUCKET = env("S3_BUCKET");
export const S3_ENDPOINT = env("S3_ENDPOINT");

export const s3 = new S3Client({
  endpoint: S3_ENDPOINT,
  region: env("S3_REGION"),
  forcePathStyle: true,
  credentials: {
    accessKeyId: env("S3_ACCESS_KEY"),
    secretAccessKey: env("S3_SECRET_KEY"),
  },
});

export async function ensureBucket(): Promise<void> {
  try {
    await s3.send(new HeadBucketCommand({ Bucket: S3_BUCKET }));
    console.log(`[s3] bucket "${S3_BUCKET}" already exists`);
  } catch (err: unknown) {
    const e = err as { name?: string; $metadata?: { httpStatusCode?: number } };
    const is404 =
      e?.name === "NotFound" ||
      e?.name === "NoSuchBucket" ||
      e?.$metadata?.httpStatusCode === 404;
    if (!is404) throw err;
    await s3.send(new CreateBucketCommand({ Bucket: S3_BUCKET }));
    console.log(`[s3] created bucket "${S3_BUCKET}"`);
  }

  // Make object reads anonymous so the storefront <img> tags can fetch
  // directly from MinIO. Idempotent: re-applying the same policy is fine.
  const policy = {
    Version: "2012-10-17",
    Statement: [
      {
        Sid: "PublicRead",
        Effect: "Allow",
        Principal: { AWS: ["*"] },
        Action: ["s3:GetObject"],
        Resource: [`arn:aws:s3:::${S3_BUCKET}/*`],
      },
    ],
  };
  await s3.send(
    new PutBucketPolicyCommand({
      Bucket: S3_BUCKET,
      Policy: JSON.stringify(policy),
    }),
  );
  console.log(`[s3] applied public-read policy to "${S3_BUCKET}"`);
}

export async function putObject(
  key: string,
  body: Buffer,
  contentType: string,
): Promise<void> {
  await s3.send(
    new PutObjectCommand({
      Bucket: S3_BUCKET,
      Key: key,
      Body: body,
      ContentType: contentType,
    }),
  );
}

/**
 * Resolve a sibling key for a resized variant. Naming convention:
 *   products/foo/<uuid>.png  →  products/foo/<uuid>_w240.webp
 *
 * The `_w` prefix avoids collisions with filenames already ending in
 * digits. Variants are always webp regardless of the original extension.
 */
export function variantKeyFor(originalKey: string, width: number): string {
  const lastDot = originalKey.lastIndexOf(".");
  const stem = lastDot >= 0 ? originalKey.slice(0, lastDot) : originalKey;
  return `${stem}_w${width}.webp`;
}

/**
 * Upload every variant in parallel and return the array of records ready
 * to be stored in media_assets.variants.
 */
export async function putVariants(
  originalKey: string,
  drafts: Array<{ width: number; bytes: number; format: "webp"; buffer: Buffer }>,
): Promise<AssetVariant[]> {
  const records = await Promise.all(
    drafts.map(async (d) => {
      const key = variantKeyFor(originalKey, d.width);
      await putObject(key, d.buffer, "image/webp");
      const variant: AssetVariant = {
        width: d.width,
        format: d.format,
        key,
        bytes: d.bytes,
      };
      return variant;
    }),
  );
  return records.sort((a, b) => a.width - b.width);
}

/**
 * Fetch the raw bytes of an object. Used by the backfill script to read the
 * original asset and re-encode missing variants.
 */
export async function getObjectBytes(key: string): Promise<Buffer> {
  const res = await s3.send(
    new GetObjectCommand({ Bucket: S3_BUCKET, Key: key }),
  );
  if (!res.Body) throw new Error(`empty body for ${key}`);
  // res.Body is a stream in node — collect it.
  const chunks: Buffer[] = [];
  for await (const chunk of res.Body as AsyncIterable<Buffer | Uint8Array>) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  }
  return Buffer.concat(chunks);
}
