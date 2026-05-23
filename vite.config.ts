import { defineConfig } from 'vite'
import { devtools } from '@tanstack/devtools-vite'

import { tanstackStart } from '@tanstack/react-start/plugin/vite'

import viteReact from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { cloudflare } from '@cloudflare/vite-plugin'
import Database from 'better-sqlite3'
import { globSync } from 'node:fs'

// Build-time prerender list. Walked from the local D1 sqlite file under
// .wrangler/state/ so a new product/category/artisan is picked up without
// touching this file — just re-run `scripts/pg-to-d1.ts` (or whatever
// populates the local D1) and rebuild.
//
// If the file isn't there (e.g. CI without local D1 setup), fall back to
// the non-DB pages only. Production routes not in this list are still
// served dynamically by the Worker, so a missing slug isn't a 404 — just
// a missed prerender opportunity.
function loadStaticContentPages(): Array<{ path: string }> {
  // Walks content/pages/*.md and emits a prerender entry per file. These
  // are bundled into the SSR build via import.meta.glob, so they have no
  // runtime dependency on the DB — safe to add to the unconditional list.
  return globSync('content/pages/*.md').map((file) => {
    const slug = file.replace(/^.*[\\/]/, '').replace(/\.md$/, '')
    return { path: `/${slug}` }
  })
}

function loadPrerenderPages(): Array<{ path: string }> {
  const files = globSync(
    '.wrangler/state/v3/d1/miniflare-D1DatabaseObject/*.sqlite',
  ).filter((f) => !f.endsWith('metadata.sqlite'))
  const fallback = [
    { path: '/' },
    { path: '/artisans' },
    { path: '/collection/all' },
    ...loadStaticContentPages(),
  ]
  if (files.length === 0) return fallback
  try {
    const sqlite = new Database(files[0], { readonly: true })
    const slugs = (tbl: string) =>
      sqlite
        .prepare(`SELECT slug FROM "${tbl}"`)
        .all() as Array<{ slug: string }>
    const categories = slugs('categories')
    const artisans = slugs('artisans')
    // Per-SKU PDP URLs. Join products to variants so each variant gets its
    // own prerendered HTML; the bare /product/<slug> path is handled at
    // runtime via a redirect to the front variant.
    const productVariants = sqlite
      .prepare(
        `SELECT p.slug AS slug, v.sku AS sku
         FROM products p
         INNER JOIN variants v ON v.product_id = p.id`,
      )
      .all() as Array<{ slug: string; sku: string }>
    sqlite.close()
    return [
      ...fallback,
      ...categories.map((c) => ({ path: `/collection/${c.slug}` })),
      ...artisans.map((a) => ({ path: `/artisans/${a.slug}` })),
      ...productVariants.map(({ slug, sku }) => ({
        path: `/product/${slug}/${sku.toLowerCase()}`,
      })),
    ]
  } catch {
    return fallback
  }
}

const PRERENDER_PAGES = loadPrerenderPages()
console.log(`[prerender] ${PRERENDER_PAGES.length} pages queued`)

const config = defineConfig({
  resolve: { tsconfigPaths: true },
  // `cloudflare:workers` is a virtual module attached by @cloudflare/vite-plugin
  // only to a single environment (defaults to its own). The client env never
  // gets it. Even with import-protection's `mock` behavior replacing
  // `*.server.*` imports, Rolldown still resolves bare-specifier imports
  // before plugin substitution. Alias to a throwing stub in the client env so
  // resolution succeeds; the stub's throwing accessor never actually fires
  // because the framework rewrites server-fn handler bodies to RPC calls in
  // the client bundle.
  environments: {
    client: {
      resolve: {
        alias: {
          'cloudflare:workers': '/src/lib/cloudflare-workers-client-stub.ts',
        },
      },
    },
  },
  plugins: [
    devtools(),
    // Bind the cloudflare provider to the `ssr` env so it IS the SSR env
    // (ssrIsProvider=true). Otherwise TanStack Start tries to build a
    // separate 'ssr' env that doesn't have `cloudflare:workers` and the
    // prerender step fails to resolve `import { env } from
    // 'cloudflare:workers'` in `src/db/with-db.server.ts`.
    cloudflare({ viteEnvironment: { name: 'ssr' } }),
    tailwindcss(),
    tanstackStart({
      // Render PRERENDER_PAGES at build time. crawlLinks is off: we
      // don't want the crawler chasing decorative links (e.g.
      // /collection/hand-painted) that don't resolve to real routes.
      // Auth-gated routes (/sign-in, /account, /checkout) are
      // deliberately excluded from PRERENDER_PAGES — the Worker handles
      // them dynamically so they see the request cookies.
      prerender: {
        enabled: true,
        crawlLinks: false,
        // Don't auto-discover static paths from the route tree — that
        // includes /account, /sign-in, /checkout, /dev/* which need fresh
        // session cookies at request time. Stick to the explicit list.
        autoStaticPathsDiscovery: false,
        autoSubfolderIndex: true,
        // Serialize prerender. Concurrency > 1 trips miniflare's local D1
        // implementation with "internal error" intermittently, presumably
        // due to SQLite write/read contention. Build time goes up slightly
        // but every page renders deterministically.
        concurrency: 1,
      },
      pages: PRERENDER_PAGES,
      // Server-only modules (cookie helpers, etc.) are reached from
      // mixed-environment files via createServerFn-host modules. The
      // framework rewrites those to RPC stubs at build, but the static
      // import-protection runs first and would fail the build. Switch to
      // "mock" so denied imports become runtime-throwing stubs in the
      // client bundle instead — the actual server fn handlers still run
      // server-side with the real imports.
      importProtection: {
        // `mock` (vs `error`) replaces denied imports with runtime-throwing
        // stubs in the client bundle instead of failing the build/dev.
        // The auth/cart cookie helpers and other server-only modules end up
        // in the client import graph (because they're imported at the top of
        // createServerFn host files); the framework rewrites the handler
        // bodies to RPC stubs at build, so the stubs never actually execute
        // on the client. Dev runs through the same path and benefits from
        // the same lenience.
        behavior: "mock",
      },
    }),
    viteReact(),
  ],
})

export default config
