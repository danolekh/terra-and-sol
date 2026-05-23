import { createRouter as createTanStackRouter } from '@tanstack/react-router'
import { routeTree } from './routeTree.gen'

export function getRouter() {
  const router = createTanStackRouter({
    routeTree,
    scrollRestoration: true,
    // Key by full URL so revisiting a URL (forward Link click, breadcrumb,
    // back/forward, refresh) restores its last scroll position. Default is
    // the per-entry history key, which misses forward navigations.
    getScrollRestorationKey: (location) => location.href,
    defaultPreload: 'intent',
    defaultPreloadDelay: 50,
    // Preloaded loader payloads stay fresh for 60s so that the hover-prefetch
    // is actually reused on click. With this at 0 (the old value) every
    // preload was invalidated before the click registered, so each chip
    // navigation re-fired the loader server fn (~550ms of D1 work).
    defaultPreloadStaleTime: 60_000,
    // Same TTL for any loader that ran via real navigation — keeps recent
    // collection/PDP visits cheap on back/forward.
    defaultStaleTime: 60_000,
    // Hold cached entries for 5 minutes after they unmount so back-navigation
    // within that window doesn't refetch.
    defaultGcTime: 5 * 60_000,
  })

  return router
}

declare module '@tanstack/react-router' {
  interface Register {
    router: ReturnType<typeof getRouter>
  }
}
