import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import { relations } from "#/db/relations";
import * as schema from "#/db/schema";

function env(name: string): string {
  const v = process.env[name];
  if (!v) throw new Error(`Missing env var: ${name}`);
  return v;
}

// Persistent pool for the upload server's lifetime. Cheaper than tearing down
// a Client per request like the workerd path does.
const pool = new Pool({ connectionString: env("DATABASE_URL"), max: 4 });

export const db = drizzle({ client: pool, schema, relations });
export type Db = typeof db;
