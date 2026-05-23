import { defineConfig } from "drizzle-kit";

// Drizzle-kit only needs to know the dialect to diff the schema and emit
// migration SQL — it doesn't need a live DB connection for `generate`.
// Migration application is handled by wrangler:
//   wrangler d1 migrations apply terra-sol-db --local   # local .wrangler/state DB
//   wrangler d1 migrations apply terra-sol-db --remote  # production D1
export default defineConfig({
  out: "./drizzle",
  schema: "./src/db/schema/index.ts",
  dialect: "sqlite",
});
