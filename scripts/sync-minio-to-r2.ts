/**
 * One-shot media migration: local MinIO → Cloudflare R2.
 *
 * Both endpoints are S3-compatible. Reads MinIO via the existing S3_* env
 * vars, writes R2 via the R2_* env vars the user created via dashboard.
 *
 * Idempotent: skips keys that already exist in R2 (HEAD check) unless run
 * with --force.
 */
import { config as loadEnv } from "dotenv";
import {
  S3Client,
  ListObjectsV2Command,
  GetObjectCommand,
  PutObjectCommand,
  HeadObjectCommand,
  NoSuchKey,
} from "@aws-sdk/client-s3";

loadEnv({ path: [".env.local", ".env"] });

function need(name: string): string {
  const v = process.env[name];
  if (!v) throw new Error(`${name} not set in .env`);
  return v;
}

const force = process.argv.includes("--force");

const SOURCE_BUCKET = need("S3_BUCKET");
const DEST_BUCKET = need("R2_BUCKET");

const minio = new S3Client({
  endpoint: need("S3_ENDPOINT"),
  region: need("S3_REGION"),
  credentials: {
    accessKeyId: need("S3_ACCESS_KEY"),
    secretAccessKey: need("S3_SECRET_KEY"),
  },
  forcePathStyle: true, // MinIO requires path-style addressing
});

const r2 = new S3Client({
  endpoint: need("R2_ENDPOINT"),
  region: "auto", // R2 is region-less
  credentials: {
    accessKeyId: need("R2_ACCESS_KEY_ID"),
    secretAccessKey: need("R2_SECRET_ACCESS_KEY"),
  },
});

type ObjMeta = { key: string; size: number };

async function listAllObjects(): Promise<ObjMeta[]> {
  const out: ObjMeta[] = [];
  let token: string | undefined;
  do {
    const resp = await minio.send(
      new ListObjectsV2Command({
        Bucket: SOURCE_BUCKET,
        ContinuationToken: token,
      }),
    );
    for (const o of resp.Contents ?? []) {
      if (o.Key && o.Size != null) {
        out.push({ key: o.Key, size: o.Size });
      }
    }
    token = resp.IsTruncated ? resp.NextContinuationToken : undefined;
  } while (token);
  return out;
}

async function existsInR2(key: string): Promise<boolean> {
  try {
    await r2.send(new HeadObjectCommand({ Bucket: DEST_BUCKET, Key: key }));
    return true;
  } catch (err: unknown) {
    if (err instanceof NoSuchKey) return false;
    // Some S3 implementations return 404 wrapped as a generic error.
    if (typeof err === "object" && err !== null) {
      const e = err as { name?: string; $metadata?: { httpStatusCode?: number } };
      if (e.name === "NotFound" || e.$metadata?.httpStatusCode === 404) return false;
    }
    throw err;
  }
}

async function copyOne(obj: ObjMeta): Promise<"copied" | "skipped"> {
  if (!force && (await existsInR2(obj.key))) return "skipped";
  const got = await minio.send(
    new GetObjectCommand({ Bucket: SOURCE_BUCKET, Key: obj.key }),
  );
  const body = got.Body;
  if (!body) throw new Error(`empty body for ${obj.key}`);
  const bytes = await body.transformToByteArray();
  await r2.send(
    new PutObjectCommand({
      Bucket: DEST_BUCKET,
      Key: obj.key,
      Body: bytes,
      ContentType: got.ContentType,
      ContentLength: bytes.byteLength,
      CacheControl: "public, max-age=31536000, immutable",
    }),
  );
  return "copied";
}

async function runParallel<T>(
  items: T[],
  concurrency: number,
  worker: (item: T, index: number) => Promise<void>,
): Promise<void> {
  let next = 0;
  const lanes = Array.from({ length: concurrency }, async () => {
    while (true) {
      const i = next++;
      if (i >= items.length) return;
      await worker(items[i], i);
    }
  });
  await Promise.all(lanes);
}

async function main(): Promise<void> {
  console.log("listing MinIO objects...");
  const objects = await listAllObjects();
  const totalBytes = objects.reduce((s, o) => s + o.size, 0);
  console.log(
    `found ${objects.length} objects, ${(totalBytes / 1024 / 1024).toFixed(1)} MiB total`,
  );

  let copied = 0;
  let skipped = 0;
  let failed = 0;
  const start = Date.now();

  await runParallel(objects, 12, async (obj, i) => {
    try {
      const result = await copyOne(obj);
      if (result === "copied") copied++;
      else skipped++;
      if ((i + 1) % 50 === 0 || i === objects.length - 1) {
        const elapsed = ((Date.now() - start) / 1000).toFixed(1);
        console.log(
          `  [${i + 1}/${objects.length}]  copied=${copied} skipped=${skipped} failed=${failed}  ${elapsed}s`,
        );
      }
    } catch (err) {
      failed++;
      console.error(`  ! ${obj.key}: ${(err as Error).message}`);
    }
  });

  const elapsed = ((Date.now() - start) / 1000).toFixed(1);
  console.log(
    `\nDone in ${elapsed}s. copied=${copied} skipped=${skipped} failed=${failed}`,
  );
  if (failed > 0) process.exitCode = 1;
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
