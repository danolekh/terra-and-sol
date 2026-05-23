import type { PolarAdapter } from "./adapter";
import { MockPolarAdapter } from "./mock-adapter";
import { RealPolarAdapter } from "./real-adapter";

export type { PolarAdapter, CheckoutSessionInput, CheckoutSession, WebhookEvent } from "./adapter";

let cached: PolarAdapter | null = null;

// Read POLAR_MODE via process.env rather than importing `env` from
// `cloudflare:workers` — this file ends up in the client import graph
// (via checkout/server.ts → routes), and `cloudflare:workers` is only
// resolvable in the SSR environment. With `nodejs_compat` enabled and
// the binding declared in `wrangler.jsonc` `vars`, the worker exposes
// the value via `process.env` at runtime. The client never reaches
// `getPolarAdapter()` (it's only called inside server-fn handlers), so
// the empty-default branch is harmless there.
function readPolarMode(): "mock" | "real" {
  return (process.env.POLAR_MODE as "mock" | "real" | undefined) ?? "mock";
}

export function getPolarAdapter(): PolarAdapter {
  if (cached) return cached;
  const mode = readPolarMode();
  cached = mode === "real" ? new RealPolarAdapter() : new MockPolarAdapter();
  return cached;
}

export function isMockMode(): boolean {
  return readPolarMode() !== "real";
}
