/**
 * One-shot migration: local Postgres (Docker) → local D1 SQLite file.
 *
 * Reads every table via the pg driver, converts each row's columns per the
 * dialect-difference rules (booleans → 0/1, timestamps → unix seconds,
 * dates → YYYY-MM-DD, jsonb → JSON.stringify), then bulk-inserts via
 * better-sqlite3 into the local D1 file under .wrangler/state/.
 *
 * Foreign keys are toggled OFF during the bulk load so insert order doesn't
 * have to match topology; PRAGMA foreign_key_check at the end fails the
 * script if any row points at a missing parent.
 *
 * After this succeeds, push to remote D1:
 *   wrangler d1 export terra-sol-db --local --no-schema --output=dump.sql
 *   wrangler d1 execute terra-sol-db --remote --file=dump.sql
 */
import { config as loadEnv } from "dotenv";
import { Client as PgClient } from "pg";
import Database from "better-sqlite3";
import { globSync } from "node:fs";

loadEnv({ path: [".env.local", ".env"] });

type ColType = "text" | "int" | "real" | "numeric" | "bool" | "timestamp" | "date" | "json";

type TableSpec = {
  name: string;
  cols: Array<[string, ColType]>;
};

// Conversion: pg row → array of values ready for better-sqlite3 bind.
function convertValue(raw: unknown, type: ColType): unknown {
  if (raw === null || raw === undefined) return null;
  switch (type) {
    case "text":
    case "int":
    case "real":
    case "numeric":
      return raw;
    case "bool":
      return raw ? 1 : 0;
    case "timestamp":
      // pg returns Date for timestamp/timestamptz. SQLite stores unix seconds.
      return Math.floor((raw as Date).getTime() / 1000);
    case "date":
      // pg returns Date for date columns. We store ISO YYYY-MM-DD as text.
      return (raw as Date).toISOString().slice(0, 10);
    case "json":
      // pg jsonb is auto-parsed into JS; serialize for SQLite TEXT storage.
      return JSON.stringify(raw);
  }
}

function convertRow(row: Record<string, unknown>, spec: TableSpec): unknown[] {
  return spec.cols.map(([name, type]) => convertValue(row[name], type));
}

function insertSql(spec: TableSpec): string {
  const cols = spec.cols.map(([n]) => `"${n}"`).join(", ");
  const placeholders = spec.cols.map(() => "?").join(", ");
  return `INSERT INTO "${spec.name}" (${cols}) VALUES (${placeholders})`;
}

// Insert order. FKs are off so this is for clarity / clean foreign_key_check
// reporting only.
const TABLES: TableSpec[] = [
  {
    name: "categories",
    cols: [
      ["id", "text"], ["name", "text"], ["slug", "text"],
      ["description", "text"], ["parent_id", "text"],
    ],
  },
  {
    name: "artisans",
    cols: [
      ["id", "text"], ["slug", "text"], ["name", "text"], ["craft", "text"],
      ["bio", "text"], ["story", "text"],
      ["country_code", "text"], ["country_name", "text"],
      ["region", "text"], ["city", "text"],
      ["studio_name", "text"], ["studio_blurb", "text"], ["studio_address", "text"],
      ["studio_established_year", "int"],
      ["working_since_year", "int"],
      ["with_terra_sol_since", "date"],
      ["created_at", "timestamp"],
    ],
  },
  {
    name: "users",
    cols: [
      ["id", "text"], ["email", "text"], ["password_hash", "text"],
      ["first_name", "text"], ["last_name", "text"], ["phone", "text"],
      ["created_at", "timestamp"], ["updated_at", "timestamp"],
    ],
  },
  {
    name: "media_assets",
    cols: [
      ["id", "text"], ["storage_key", "text"], ["mime_type", "text"],
      ["width", "int"], ["height", "int"], ["bytes", "int"],
      ["variants", "json"],
      ["blurhash", "text"], ["dominant_color_hex", "text"], ["blur_data_uri", "text"],
      ["alt_text", "text"], ["caption", "text"],
      ["ai_generated", "bool"], ["ai_prompt", "text"], ["ai_model", "text"], ["ai_seed", "text"],
      ["created_at", "timestamp"],
    ],
  },
  {
    name: "carts",
    cols: [
      ["id", "text"], ["created_at", "timestamp"], ["updated_at", "timestamp"],
      ["expires_at", "timestamp"],
    ],
  },
  {
    name: "attribute_values",
    cols: [
      ["id", "int"], ["attribute_name", "text"], ["value_text", "text"],
      ["parent_id", "int"], ["display_label", "text"],
      ["swatch_hex", "text"], ["display_order", "int"],
    ],
  },
  {
    name: "products",
    cols: [
      ["id", "text"], ["name", "text"], ["slug", "text"],
      ["category_id", "text"], ["artisan_id", "text"],
    ],
  },
  {
    name: "variants",
    cols: [
      ["id", "text"], ["sku", "text"], ["product_id", "text"], ["price", "numeric"],
    ],
  },
  {
    name: "category_attributes",
    cols: [
      ["id", "int"], ["category_id", "text"], ["attribute_name", "text"],
      ["display_label", "text"], ["data_type", "text"], ["unit", "text"],
      ["is_filterable", "bool"], ["display_order", "int"],
      ["scope", "text"], ["renderer_key", "text"], ["group_key", "text"],
    ],
  },
  {
    name: "product_attributes",
    cols: [
      ["id", "int"], ["product_id", "text"], ["attribute_name", "text"],
      ["value_text", "text"], ["value_numeric", "numeric"], ["value_boolean", "bool"],
    ],
  },
  {
    name: "variant_attributes",
    cols: [
      ["id", "int"], ["variant_id", "text"], ["attribute_name", "text"],
      ["value_text", "text"], ["value_numeric", "numeric"], ["value_boolean", "bool"],
    ],
  },
  {
    name: "product_images",
    cols: [
      ["id", "text"], ["product_id", "text"], ["media_asset_id", "text"],
      ["role", "text"], ["position", "int"], ["is_primary", "bool"],
      ["created_at", "timestamp"],
    ],
  },
  {
    name: "product_image_filters",
    cols: [
      ["id", "text"], ["product_image_id", "text"], ["attribute_name", "text"],
      ["value_text", "text"], ["value_numeric", "text"], ["value_boolean", "bool"],
    ],
  },
  {
    name: "artisan_images",
    cols: [
      ["id", "text"], ["artisan_id", "text"], ["media_asset_id", "text"],
      ["role", "text"], ["position", "int"], ["created_at", "timestamp"],
    ],
  },
  {
    name: "artisan_hours",
    cols: [
      ["id", "int"], ["artisan_id", "text"], ["day_of_week", "int"],
      ["opens_at", "text"], ["closes_at", "text"], ["note", "text"],
    ],
  },
  {
    name: "artisan_qa",
    cols: [
      ["id", "int"], ["artisan_id", "text"], ["position", "int"],
      ["question", "text"], ["answer", "text"],
    ],
  },
  {
    name: "category_facet_indexes",
    cols: [
      ["category_id", "text"], ["payload", "json"],
      ["product_count", "int"], ["updated_at", "timestamp"],
    ],
  },
  {
    name: "cart_items",
    cols: [
      ["id", "text"], ["cart_id", "text"], ["variant_id", "text"],
      ["quantity", "int"], ["created_at", "timestamp"], ["updated_at", "timestamp"],
    ],
  },
  {
    name: "sessions",
    cols: [
      ["id", "text"], ["user_id", "text"], ["expires_at", "timestamp"],
      ["created_at", "timestamp"],
    ],
  },
  {
    name: "reviews",
    cols: [
      ["id", "text"], ["product_id", "text"], ["user_id", "text"],
      ["rating", "int"], ["title", "text"], ["body", "text"], ["verified", "bool"],
      ["created_at", "timestamp"], ["updated_at", "timestamp"],
    ],
  },
  {
    name: "favorites",
    cols: [
      ["id", "text"], ["user_id", "text"], ["product_id", "text"],
      ["created_at", "timestamp"],
    ],
  },
  {
    name: "addresses",
    cols: [
      ["id", "text"], ["user_id", "text"], ["label", "text"], ["name", "text"],
      ["line1", "text"], ["line2", "text"], ["city", "text"], ["region", "text"],
      ["postal_code", "text"], ["country_code", "text"], ["phone", "text"],
      ["is_default", "bool"],
      ["created_at", "timestamp"], ["updated_at", "timestamp"],
    ],
  },
  {
    name: "email_preferences",
    cols: [
      ["user_id", "text"],
      ["new_arrivals", "bool"], ["workshop_tours", "bool"], ["sales_and_seconds", "bool"],
      ["updated_at", "timestamp"],
    ],
  },
  {
    name: "orders",
    cols: [
      ["id", "text"], ["user_id", "text"], ["status", "text"],
      ["subtotal", "numeric"], ["shipping_total", "numeric"], ["total", "numeric"],
      ["currency", "text"], ["email", "text"],
      ["shipping_first_name", "text"], ["shipping_last_name", "text"],
      ["shipping_line1", "text"], ["shipping_line2", "text"],
      ["shipping_city", "text"], ["shipping_region", "text"],
      ["shipping_postal_code", "text"], ["shipping_country_code", "text"],
      ["polar_session_id", "text"], ["shipping_method", "text"],
      ["placed_at", "timestamp"],
      ["created_at", "timestamp"], ["updated_at", "timestamp"],
    ],
  },
  {
    name: "order_items",
    cols: [
      ["id", "text"], ["order_id", "text"], ["variant_id", "text"],
      ["product_slug", "text"], ["product_name", "text"],
      ["variant_labels", "json"],
      ["unit_price", "numeric"], ["quantity", "int"], ["line_total", "numeric"],
      ["created_at", "timestamp"],
    ],
  },
];

function findLocalD1File(): string {
  const matches = globSync(
    ".wrangler/state/v3/d1/miniflare-D1DatabaseObject/*.sqlite",
  ).filter((p) => !p.endsWith("metadata.sqlite"));
  if (matches.length === 0) {
    throw new Error(
      "No local D1 SQLite file. Run `wrangler d1 execute terra-sol-db --local --file=drizzle/<latest>/migration.sql` first.",
    );
  }
  if (matches.length > 1) {
    throw new Error(`Ambiguous D1 file: ${matches.join(", ")}`);
  }
  return matches[0];
}

async function main(): Promise<void> {
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) throw new Error("DATABASE_URL not set");

  const pg = new PgClient({ connectionString: databaseUrl });
  await pg.connect();

  const d1Path = findLocalD1File();
  console.log(`Local D1 file: ${d1Path}`);
  const sqlite = new Database(d1Path);
  sqlite.pragma("foreign_keys = OFF");
  sqlite.pragma("journal_mode = WAL");

  let totalRows = 0;
  for (const spec of TABLES) {
    // Probe row count first so we can skip empty tables before naming
    // columns (some PG tables predate schema columns we added on the
    // sqlite side, e.g. orders.polar_session_id).
    const { rows: countRows } = await pg.query<{ c: string }>(
      `SELECT count(*)::text AS c FROM "${spec.name}"`,
    );
    if (Number(countRows[0].c) === 0) {
      console.log(`  ${spec.name}: empty, skipping`);
      continue;
    }
    const cols = spec.cols.map(([n]) => `"${n}"`).join(", ");
    const { rows } = await pg.query<Record<string, unknown>>(
      `SELECT ${cols} FROM "${spec.name}"`,
    );
    // Clear first so re-runs are idempotent.
    sqlite.prepare(`DELETE FROM "${spec.name}"`).run();
    const stmt = sqlite.prepare(insertSql(spec));
    const tx = sqlite.transaction((batch: Record<string, unknown>[]) => {
      for (const r of batch) stmt.run(convertRow(r, spec));
    });
    tx(rows);
    console.log(`  ${spec.name}: copied ${rows.length} rows`);
    totalRows += rows.length;
  }

  sqlite.pragma("foreign_keys = ON");
  const violations = sqlite.prepare("PRAGMA foreign_key_check").all();
  if (violations.length > 0) {
    console.error("FK violations detected:");
    console.error(JSON.stringify(violations, null, 2));
    process.exitCode = 1;
  } else {
    console.log(`\n✓ Copied ${totalRows} rows total. FK check passed.`);
  }

  sqlite.close();
  await pg.end();
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
