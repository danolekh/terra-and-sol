/**
 * Generate images for a category via the chatgpt.com userscript.
 *
 * Kicks the upload-server's queue (POST /api/queue/start), prints a
 * one-line progress display polling /api/queue/status every 2 seconds,
 * and exits when the queue is fully drained. Does NOT touch the browser;
 * the userscript (running on chatgpt.com) is what actually generates and
 * uploads images.
 *
 * Usage:
 *   npm run generate:images <categorySlug>
 *
 * Companion:
 *   - npm run upload:dev   (must be running)
 *   - userscripts/azulejo-chatgpt.user.js installed in Tampermonkey
 */

import { config } from "dotenv";

config({ path: [".env.local", ".env"] });

const UPLOAD_SERVER =
  process.env.UPLOAD_SERVER_URL ??
  `http://localhost:${process.env.UPLOAD_SERVER_PORT ?? 3001}`;

const POLL_MS = 2000;

type StatusResponse = {
  total: number;
  done: number;
  remaining: number;
  inFlight: number;
  failed: Array<{ productSlug: string; slotId: string; reason: string }>;
  doneOnStart: number;
  startedAt: number | null;
};

async function postJson<T>(path: string, body: unknown): Promise<T> {
  const res = await fetch(`${UPLOAD_SERVER}${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    throw new Error(`POST ${path} failed: ${res.status} ${await res.text()}`);
  }
  return (await res.json()) as T;
}

async function getStatus(categorySlug: string): Promise<StatusResponse> {
  const url = `${UPLOAD_SERVER}/api/queue/status?categorySlug=${encodeURIComponent(categorySlug)}`;
  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(`GET /api/queue/status failed: ${res.status} ${await res.text()}`);
  }
  return (await res.json()) as StatusResponse;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function formatProgress(s: StatusResponse): string {
  return `[ ${s.done}/${s.total} ] in-flight: ${s.inFlight}, failed: ${s.failed.length}`;
}

async function main() {
  const categorySlug = process.argv[2];
  if (!categorySlug) {
    console.error("Usage: npm run generate:images <categorySlug>");
    process.exit(1);
  }

  try {
    const health = await fetch(`${UPLOAD_SERVER}/api/health`);
    if (!health.ok) throw new Error(`status ${health.status}`);
  } catch (err) {
    console.error(
      `Cannot reach upload server at ${UPLOAD_SERVER}. Start it with \`npm run upload:dev\`.`,
    );
    console.error(`  ${(err as Error).message}`);
    process.exit(1);
  }

  const startResult = await postJson<{
    total: number;
    remaining: number;
    done: number;
    failed: number;
  }>("/api/queue/start", { categorySlug });

  console.log(
    `Queue ready: ${startResult.done}/${startResult.total} done, ${startResult.remaining} remaining` +
      (startResult.failed > 0
        ? ` (${startResult.failed} orphan-ingest failures)`
        : ""),
  );

  if (startResult.remaining === 0) {
    console.log(`Nothing to do for category "${categorySlug}".`);
    if (startResult.failed > 0) {
      const status = await getStatus(categorySlug);
      console.error("Failures:");
      for (const f of status.failed) {
        console.error(`  · ${f.productSlug}/${f.slotId}: ${f.reason}`);
      }
      process.exit(1);
    }
    return;
  }

  console.log(
    `Open https://chatgpt.com (with the Azulejo userscript installed) and click "Start".`,
  );
  console.log("");

  const useCarriageReturn = process.stdout.isTTY;
  const startedAt = Date.now();
  let last: StatusResponse | null = null;

  while (true) {
    const status = await getStatus(categorySlug);
    last = status;

    const line = formatProgress(status);
    if (useCarriageReturn) {
      process.stdout.write(`\r${line.padEnd(60)}`);
    } else {
      console.log(line);
    }

    if (status.remaining === 0 && status.inFlight === 0) {
      break;
    }
    await sleep(POLL_MS);
  }

  if (useCarriageReturn) process.stdout.write("\n");

  const elapsed = Math.round((Date.now() - startedAt) / 1000);
  console.log("");
  console.log(
    `Done in ${elapsed}s: ${last!.done} uploaded, ${last!.failed.length} failed.`,
  );

  if (last!.failed.length > 0) {
    console.error("Failures:");
    for (const f of last!.failed) {
      console.error(`  · ${f.productSlug}/${f.slotId}: ${f.reason}`);
    }
    process.exit(1);
  }
}

main().catch((err) => {
  console.error("generate-images failed:", err);
  process.exit(1);
});
