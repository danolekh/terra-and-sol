import { defineConfig } from 'vite'
import { devtools } from '@tanstack/devtools-vite'

import { tanstackStart } from '@tanstack/react-start/plugin/vite'

import viteReact from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { cloudflare } from '@cloudflare/vite-plugin'
import { config as loadEnv } from 'dotenv'

import { createDb } from './src/db'
import { artisans, categories } from './src/db/schema'

// Build-time prerender: walk the DB once at config-load and return the safe
// set of routes whose content is fully determined by the DB. The TanStack
// Start plugin then runs each route's loader during `vite build` and emits
// static HTML, so the runtime Worker only handles dynamic routes (e.g.
// /product/$slug, search, cart).
async function resolveStaticPages(): Promise<Array<{ path: string }>> {
  loadEnv({ path: ['.env.local', '.env'] })
  const url = process.env.DATABASE_URL
  if (!url) {
    // No DB available (e.g. CI without secrets) — prerender just the routes
    // that don't depend on DB data.
    return [
      { path: '/' },
      { path: '/journal' },
      { path: '/artisans' },
      { path: '/collection/all' },
    ]
  }
  const { db, client } = createDb(url)
  await client.connect()
  try {
    const [cats, makers] = await Promise.all([
      db.select({ slug: categories.slug }).from(categories),
      db.select({ slug: artisans.slug }).from(artisans),
    ])
    return [
      { path: '/' },
      { path: '/journal' },
      { path: '/artisans' },
      { path: '/collection/all' },
      ...cats.map((c) => ({ path: `/collection/${c.slug}` })),
      ...makers.map((a) => ({ path: `/artisans/${a.slug}` })),
    ]
  } finally {
    await client.end()
  }
}

const pages = await resolveStaticPages()

const config = defineConfig({
  resolve: { tsconfigPaths: true },
  plugins: [
    devtools(),
    cloudflare({ viteEnvironment: { name: 'ssr' } }),
    tailwindcss(),
    tanstackStart({
      // Render the explicit `pages` list at build time. crawlLinks is off:
      // we don't want the crawler chasing decorative links (e.g.
      // /collection/hand-painted) that don't resolve to real routes, and we
      // don't want /product/$slug pages included in this round.
      prerender: {
        enabled: true,
        crawlLinks: false,
        autoSubfolderIndex: true,
      },
      pages,
    }),
    viteReact(),
  ],
})

export default config
