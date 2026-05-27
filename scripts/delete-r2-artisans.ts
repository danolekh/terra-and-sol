/**
 * Delete every object under the `artisans/` prefix in the prod R2 bucket.
 *
 * Pairs with `scripts/sync-minio-to-r2.ts`: after a local artisan-image
 * re-ingest the MinIO objects get fresh UUID keys, so the old artisan objects
 * in R2 become orphans. Run this to clear them, then run sync-minio-to-r2 to
 * push the fresh ones.
 *
 * Only touches `artisans/*` — product objects (different prefix) are left
 * alone.
 *
 * Usage: tsx scripts/delete-r2-artisans.ts
 */
import { config as loadEnv } from "dotenv";
import {
  S3Client,
  ListObjectsV2Command,
  DeleteObjectsCommand,
} from "@aws-sdk/client-s3";

loadEnv({ path: [".env.local", ".env"] });

function need(name: string): string {
  const v = process.env[name];
  if (!v) throw new Error(`${name} not set in .env`);
  return v;
}

const ARTISAN_KEY_PREFIX = "artisans/";
const DEST_BUCKET = need("R2_BUCKET");

const r2 = new S3Client({
  endpoint: need("R2_ENDPOINT"),
  region: "auto",
  credentials: {
    accessKeyId: need("R2_ACCESS_KEY_ID"),
    secretAccessKey: need("R2_SECRET_ACCESS_KEY"),
  },
});

async function main(): Promise<void> {
  const keys: string[] = [];
  let token: string | undefined;
  do {
    const resp = await r2.send(
      new ListObjectsV2Command({
        Bucket: DEST_BUCKET,
        Prefix: ARTISAN_KEY_PREFIX,
        ContinuationToken: token,
      }),
    );
    for (const o of resp.Contents ?? []) {
      if (o.Key) keys.push(o.Key);
    }
    token = resp.IsTruncated ? resp.NextContinuationToken : undefined;
  } while (token);

  if (keys.length === 0) {
    console.log("R2: nothing under artisans/ to delete");
    return;
  }

  for (let i = 0; i < keys.length; i += 1000) {
    const batch = keys.slice(i, i + 1000);
    await r2.send(
      new DeleteObjectsCommand({
        Bucket: DEST_BUCKET,
        Delete: { Objects: batch.map((Key) => ({ Key })), Quiet: true },
      }),
    );
    console.log(`  deleted ${Math.min(i + 1000, keys.length)}/${keys.length}`);
  }
  console.log(`R2: deleted ${keys.length} objects under artisans/`);
}

main().catch((err) => {
  console.error("delete-r2-artisans failed:", err);
  process.exitCode = 1;
});
