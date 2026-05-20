/**
 * Backfill the drizzle `__drizzle_migrations` tracking table.
 *
 * Symptom this fixes: `npm run db:migrate` fails on an already-applied
 * DDL statement (e.g. `enum label "portrait" already exists`,
 * `relation "artisans" already exists`). This happens when the schema
 * was previously applied via `drizzle-kit push` — push doesn't write
 * to the migrations tracking table, so `drizzle-kit migrate` thinks
 * the migrations are still pending and tries to re-apply them.
 *
 * What this does:
 *   - Reads every local migration directory under ./drizzle.
 *   - Computes its hash the same way drizzle does (sha256 of the
 *     migration.sql file).
 *   - Queries `drizzle.__drizzle_migrations` to find which migrations
 *     are already recorded.
 *   - In `--dry-run` mode (default): prints what it would change.
 *   - With `--apply`: inserts rows for missing migrations *up to but
 *     not including* the target argument (or up to but not including
 *     the most-recent one if no target is given). The remaining,
 *     newer migration(s) will then be applied normally by
 *     `npm run db:migrate`.
 *
 * Usage:
 *   npm run db:backfill-migrations -- --dry-run
 *   npm run db:backfill-migrations -- --apply
 *   npm run db:backfill-migrations -- --apply --through 20260520114402_white_golden_guardian
 *
 * Safe to re-run: only inserts rows that are missing.
 */

import { config } from "dotenv";
import * as fs from "node:fs";
import * as path from "node:path";
import * as crypto from "node:crypto";
import { Client } from "pg";

config({ path: [".env.local", ".env"] });

type LocalMigration = {
  name: string;
  hash: string;
  folderMillis: number;
};

function formatToMillis(folderDate: string): number {
  // Drizzle name shape: 20260520114402_some_name -> 2026-05-20T11:44:02Z
  const y = folderDate.slice(0, 4);
  const mo = folderDate.slice(4, 6);
  const d = folderDate.slice(6, 8);
  const h = folderDate.slice(8, 10);
  const mi = folderDate.slice(10, 12);
  const s = folderDate.slice(12, 14);
  return Date.parse(`${y}-${mo}-${d}T${h}:${mi}:${s}Z`);
}

function readLocalMigrations(folder: string): LocalMigration[] {
  const entries = fs
    .readdirSync(folder, { withFileTypes: true })
    .filter((e) => e.isDirectory())
    .map((e) => e.name)
    .sort();
  const out: LocalMigration[] = [];
  for (const name of entries) {
    const sqlPath = path.join(folder, name, "migration.sql");
    if (!fs.existsSync(sqlPath)) continue;
    const sql = fs.readFileSync(sqlPath, "utf8");
    const hash = crypto.createHash("sha256").update(sql).digest("hex");
    out.push({
      name,
      hash,
      folderMillis: formatToMillis(name.slice(0, 14)),
    });
  }
  return out;
}

async function main() {
  const args = process.argv.slice(2);
  const dryRun = !args.includes("--apply");
  const throughIdx = args.indexOf("--through");
  const through = throughIdx >= 0 ? args[throughIdx + 1] : undefined;

  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not set");
  const client = new Client({ connectionString: url });
  await client.connect();
  try {
    await client.query(`CREATE SCHEMA IF NOT EXISTS "drizzle"`);
    await client.query(`
      CREATE TABLE IF NOT EXISTS "drizzle"."__drizzle_migrations" (
        id SERIAL PRIMARY KEY,
        hash text NOT NULL,
        created_at bigint,
        name text,
        applied_at timestamp with time zone DEFAULT now()
      )
    `);

    const local = readLocalMigrations("./drizzle");
    const dbRows = (
      await client.query<{ hash: string; name: string | null }>(
        `select hash, name from "drizzle"."__drizzle_migrations"`,
      )
    ).rows;
    const dbHashes = new Set(dbRows.map((r) => r.hash));

    const cutoffIdx = through
      ? local.findIndex((m) => m.name === through)
      : local.length - 2;
    if (through && cutoffIdx < 0) {
      console.error(`--through "${through}" not found among local migrations`);
      process.exitCode = 1;
      return;
    }

    const toBackfill = local.filter(
      (m, i) => !dbHashes.has(m.hash) && i <= cutoffIdx,
    );
    const willRunNormally = local.filter(
      (m, i) => !dbHashes.has(m.hash) && i > cutoffIdx,
    );

    console.log(`Local migrations: ${local.length}`);
    console.log(`Already recorded: ${dbHashes.size}`);
    console.log(`To mark as applied (DDL assumed in place):`);
    for (const m of toBackfill) console.log(`  + ${m.name}`);
    console.log(`To leave for db:migrate to run:`);
    for (const m of willRunNormally) console.log(`  - ${m.name}`);

    if (dryRun) {
      console.log(`\n(dry-run — pass --apply to insert the rows)`);
      return;
    }

    for (const m of toBackfill) {
      await client.query(
        `insert into "drizzle"."__drizzle_migrations"
           ("hash", "created_at", "name")
         values ($1, $2, $3)`,
        [m.hash, m.folderMillis, m.name],
      );
    }
    console.log(`\n✓ backfilled ${toBackfill.length} migration(s)`);
    if (willRunNormally.length > 0) {
      console.log(`Now run \`npm run db:migrate\` to apply the remaining ones.`);
    } else {
      console.log(`Nothing left to apply.`);
    }
  } finally {
    await client.end();
  }
}

main().catch((err) => {
  console.error("Backfill failed:", err);
  process.exitCode = 1;
});
