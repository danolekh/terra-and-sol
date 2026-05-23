import { env } from 'cloudflare:workers'
import { createDb } from './index'

export type Db = ReturnType<typeof createDb>

// D1 is connectionless; this wrapper still exists so callers don't have
// to reach into `env` directly and so we can swap the driver again
// later without touching every call site.
//
// The `.server.ts` suffix is load-bearing: TanStack Start's
// import-protection plugin (`vite.config.ts`, `importProtection.behavior:
// "mock"`) intercepts `**/*.server.*` files in the client environment
// and replaces this module with a runtime-throwing stub, so the
// SSR-only `cloudflare:workers` import never reaches the client
// transform. The client never actually invokes withDb — `createServerFn`
// rewrites its handler body to an RPC call.
export async function withDb<T>(fn: (db: Db) => Promise<T>): Promise<T> {
  return fn(createDb(env.DB))
}
