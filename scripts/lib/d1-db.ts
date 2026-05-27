import { drizzle } from "drizzle-orm/better-sqlite3";
import Database from "better-sqlite3";
import { globSync } from "node:fs";
import { relations } from "#/db/relations";
import * as schema from "#/db/schema";
// Type-only: the app's D1 database type. The scripts and shared helpers are
// typed against this (the worker uses D1). At runtime we hand back a
// better-sqlite3 drizzle instance — structurally the same query API, plus an
// async-capable `transaction` (see below) — so casting to it is accurate.
import type { createDb as createAppDb } from "#/db";

type AppDb = ReturnType<typeof createAppDb>;

/**
 * SQLite db factory for the CLI scripts (seed / ingest / inspect / refresh),
 * pointed at the **local D1 file** under `.wrangler/state`. This replaces the
 * deprecated Postgres path (`scripts/lib/pg-db.ts` / `pg-to-d1.ts`): scripts
 * now author directly into the same SQLite database the dev worker reads.
 *
 * The schema is `sqliteTable`, so `drizzle-orm/better-sqlite3` is the native
 * match (the old `node-postgres` driver was the actual mismatch). The argument
 * is accepted-and-ignored so existing call sites (`createDb(DATABASE_URL)`)
 * only need their import line changed.
 *
 * Returns `{ db, client }` where `client.connect()` is a no-op and
 * `client.end()` closes the file handle — mirroring the old pg interface so
 * the seed scripts' connect/end lifecycle calls keep working unchanged.
 */
export function findLocalD1File(): string {
  const matches = globSync(
    ".wrangler/state/v3/d1/miniflare-D1DatabaseObject/*.sqlite",
  ).filter((p) => !p.endsWith("metadata.sqlite"));
  if (matches.length === 0) {
    throw new Error(
      "No local D1 SQLite file. Run `wrangler d1 migrations apply terra-sol-db --local` first.",
    );
  }
  if (matches.length > 1) {
    throw new Error(`Ambiguous D1 file: ${matches.join(", ")}`);
  }
  return matches[0];
}

export function createDb(_connectionString?: string) {
  const sqlite = new Database(findLocalD1File());
  sqlite.pragma("journal_mode = WAL"); // concurrent read (dev worker) + write
  sqlite.pragma("busy_timeout = 5000");
  sqlite.pragma("foreign_keys = ON"); // app relies on FK integrity
  const db = drizzle({ client: sqlite, schema, relations });

  // better-sqlite3's native `.transaction()` rejects async callbacks
  // ("Transaction function cannot return a promise"), but every seed uses
  // `await db.transaction(async (tx) => …)`. Override with a manual
  // BEGIN/COMMIT/ROLLBACK that awaits the async body. This is safe because
  // better-sqlite3 executes each statement synchronously, so all writes land
  // between BEGIN and COMMIT; `tx` is the same connection-bound `db`. (Seeds
  // never nest transactions, so a single non-savepoint level is enough.)
  const runTx = async <T>(fn: (tx: typeof db) => Promise<T> | T): Promise<T> => {
    sqlite.exec("BEGIN");
    try {
      const result = await fn(db);
      sqlite.exec("COMMIT");
      return result;
    } catch (err) {
      sqlite.exec("ROLLBACK");
      throw err;
    }
  };
  (db as unknown as { transaction: typeof runTx }).transaction = runTx;

  const client = {
    connect: async () => {},
    end: async () => {
      sqlite.close();
    },
  };
  return { db: db as unknown as AppDb, client };
}
