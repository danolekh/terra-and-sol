import {
  S3Client,
  HeadBucketCommand,
  CreateBucketCommand,
  PutObjectCommand,
  PutBucketPolicyCommand,
} from "@aws-sdk/client-s3";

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
