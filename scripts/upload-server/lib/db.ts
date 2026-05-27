import { createDb } from "../../lib/d1-db";

// The upload-server authors straight into the local D1 SQLite file (the same
// DB the dev worker reads), replacing the deprecated Postgres pool. One
// long-lived connection kept open for the server's lifetime.
//
// better-sqlite3 is synchronous, so DB work serializes; the two callers
// (ingest CLI and the chatgpt userscript queue) both POST one image at a
// time, so uploads don't overlap. createDb also installs the async-capable
// transaction wrapper that mutations.ts relies on.
export const { db } = createDb();
export type Db = typeof db;
