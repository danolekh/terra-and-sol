import "dotenv/config";

import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { Hono } from "hono";
import { getRequestListener } from "@hono/node-server";
import { createServer as createViteServer } from "vite";

import {
  ensureBucket,
  putObject,
  putVariants,
  S3_BUCKET,
  S3_ENDPOINT,
} from "./lib/s3";
import { generateVariants, probeImage } from "./lib/image";
import {
  listProducts,
  listProductFilters,
  getProductName,
} from "./lib/queries";
import { createProductImage, type FilterInput, type ImageRole } from "./lib/mutations";

const here = path.dirname(fileURLToPath(import.meta.url));

const PORT = Number(process.env.UPLOAD_SERVER_PORT ?? 3001);
const ROLES: ImageRole[] = ["hero", "gallery", "lifestyle", "detail", "scale", "swatch"];

// ---------------------------------------------------------------------------
// API
// ---------------------------------------------------------------------------

const api = new Hono();

api.get("/health", (c) => c.json({ ok: true, bucket: S3_BUCKET, endpoint: S3_ENDPOINT }));

api.get("/products", async (c) => {
  return c.json(await listProducts());
});

api.get("/products/:id/filters", async (c) => {
  return c.json(await listProductFilters(c.req.param("id")));
});

api.post("/upload", async (c) => {
  const form = await c.req.parseBody({ all: false });

  const productId = String(form.productId ?? "");
  const productSlug = String(form.productSlug ?? "");
  const role = String(form.role ?? "gallery") as ImageRole;
  const position = Number(form.position ?? 0);
  const altTextRaw = String(form.altText ?? "").trim();
  const aiPrompt = String(form.aiPrompt ?? "").trim() || null;
  const aiModel = String(form.aiModel ?? "").trim() || null;
  const aiSeed = String(form.aiSeed ?? "").trim() || null;

  if (!productId) return c.json({ error: "productId required" }, 400);
  if (!productSlug) return c.json({ error: "productSlug required" }, 400);
  if (!ROLES.includes(role)) return c.json({ error: `invalid role: ${role}` }, 400);
  if (!Number.isFinite(position)) return c.json({ error: "invalid position" }, 400);

  const file = form.file;
  if (!(file instanceof File)) return c.json({ error: "file required" }, 400);

  let filters: FilterInput[] = [];
  if (form.filters) {
    try {
      const parsed = JSON.parse(String(form.filters));
      if (!Array.isArray(parsed)) throw new Error("filters must be an array");
      filters = parsed.map((f: unknown) => {
        const o = f as Record<string, unknown>;
        if (typeof o.attributeName !== "string") {
          throw new Error("each filter needs attributeName");
        }
        return {
          attributeName: o.attributeName,
          valueText: typeof o.valueText === "string" ? o.valueText : null,
          valueNumeric: typeof o.valueNumeric === "string" ? o.valueNumeric : null,
          valueBoolean: typeof o.valueBoolean === "boolean" ? o.valueBoolean : null,
        };
      });
    } catch (e) {
      return c.json({ error: `filters JSON invalid: ${(e as Error).message}` }, 400);
    }
  }

  const buf = Buffer.from(await file.arrayBuffer());
  const probed = await probeImage(buf);

  // Auto-fill alt text if blank. Mirrors the client behavior so the server
  // is the single source of truth.
  let altText = altTextRaw;
  if (!altText) {
    const productName = (await getProductName(productId)) ?? productSlug;
    const summary = filters
      .map((f) => {
        const v =
          f.valueText ??
          f.valueNumeric ??
          (typeof f.valueBoolean === "boolean" ? String(f.valueBoolean) : "");
        return `${f.attributeName}: ${v}`;
      })
      .join(", ");
    altText = summary ? `${productName} — ${summary}` : productName;
  }

  const key = `products/${productSlug}/${crypto.randomUUID()}.${probed.ext}`;

  const variantDrafts = await generateVariants(buf, probed.width);
  const [, variants] = await Promise.all([
    putObject(key, buf, probed.mimeType),
    putVariants(key, variantDrafts),
  ]);

  const result = await createProductImage({
    productId,
    role,
    position,
    filters,
    asset: {
      storageKey: key,
      mimeType: probed.mimeType,
      width: probed.width,
      height: probed.height,
      bytes: probed.bytes,
      blurhash: probed.blurhash,
      blurDataUri: probed.blurDataUri,
      dominantColorHex: probed.dominantColorHex,
      variants,
      altText,
      aiPrompt,
      aiModel,
      aiSeed,
    },
  });

  return c.json({
    ...result,
    url: `${S3_ENDPOINT}/${S3_BUCKET}/${key}`,
    probe: probed,
    altText,
  });
});

const apiApp = new Hono();
apiApp.route("/api", api);
apiApp.onError((err, c) => {
  console.error("[api error]", err);
  return c.json({ error: (err as Error).message ?? "internal error" }, 500);
});

const apiListener = getRequestListener(apiApp.fetch);

// ---------------------------------------------------------------------------
// Vite middleware (serves the React SPA at /admin/upload/)
// ---------------------------------------------------------------------------

async function main() {
  await ensureBucket();

  const vite = await createViteServer({
    configFile: path.join(here, "vite.config.ts"),
    server: { middlewareMode: true },
    appType: "spa",
  });

  const server = http.createServer((req, res) => {
    const url = req.url ?? "/";

    if (url.startsWith("/api/")) {
      apiListener(req, res);
      return;
    }

    // Convenience: bare visits land on the dashboard.
    if (url === "/" || url === "/admin/upload") {
      res.statusCode = 302;
      res.setHeader("Location", "/admin/upload/");
      res.end();
      return;
    }

    vite.middlewares(req, res);
  });

  server.listen(PORT, () => {
    console.log(`[upload-server] listening on http://localhost:${PORT}/admin/upload/`);
  });
}

main().catch((err) => {
  console.error("[upload-server] failed to start:", err);
  process.exit(1);
});
