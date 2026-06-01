import * as React from "react";
import {
  HeadContent,
  Link,
  Outlet,
  Scripts,
  createRootRoute,
} from "@tanstack/react-router";
import { TanStackRouterDevtoolsPanel } from "@tanstack/react-router-devtools";
import { TanStackDevtools } from "@tanstack/react-devtools";

import appCss from "../styles.css?url";
import photoViewCss from "react-photo-view/dist/react-photo-view.css?url";
import { Header } from "#/components/header";
import { SiteImage } from "#/components/ui/site-image";
import { SiteFooter } from "#/components/footer";
import { CartDrawer } from "#/components/cart/cart-drawer";
import { SearchDrawer } from "#/components/search/search-drawer";
import { getHeaderData } from "#/lib/loaders";
import { getCart } from "#/lib/cart/server";
import { hydrateCart } from "#/lib/cart/store";
import { getCurrentUser } from "#/lib/auth/server";
import { getFavoriteIds } from "#/lib/favorites/server";
import { hydrateFavorites } from "#/lib/favorites/store";
import { SITE_NAME, DEFAULT_DESCRIPTION, absUrl } from "#/lib/seo";

export const Route = createRootRoute({
  loader: async () => {
    const [header, cart, user, favoriteIds] = await Promise.all([
      getHeaderData(),
      getCart(),
      getCurrentUser(),
      getFavoriteIds(),
    ]);
    return { header, cart, user, favoriteIds };
  },
  head: () => {
    // Sitewide defaults. Per-route head() overrides these by the same meta key
    // (TanStack dedupes meta by name/property, deeper routes win). Canonical and
    // image dimensions are intentionally NOT set here — routes own those.
    const defaultOg = absUrl("/site/og-default.webp");
    return {
      meta: [
        { charSet: "utf-8" },
        { name: "viewport", content: "width=device-width, initial-scale=1" },
        { title: SITE_NAME },
        { name: "description", content: DEFAULT_DESCRIPTION },
        { name: "theme-color", content: "#14365B" },
        { property: "og:site_name", content: SITE_NAME },
        { property: "og:type", content: "website" },
        { property: "og:image", content: defaultOg },
        { name: "twitter:card", content: "summary_large_image" },
        { name: "twitter:image", content: defaultOg },
      ],
      links: [
        { rel: "stylesheet", href: appCss },
        { rel: "stylesheet", href: photoViewCss },
        { rel: "icon", href: "/favicon.svg", type: "image/svg+xml" },
        {
          rel: "alternate icon",
          href: "/favicon-32.png",
          sizes: "32x32",
          type: "image/png",
        },
        { rel: "apple-touch-icon", href: "/apple-touch-icon.png" },
        { rel: "manifest", href: "/site.webmanifest" },
        { rel: "preconnect", href: "https://fonts.googleapis.com" },
        {
          rel: "preconnect",
          href: "https://fonts.gstatic.com",
          crossOrigin: "anonymous",
        },
        {
          rel: "stylesheet",
          href:
            "https://fonts.googleapis.com/css2?family=Cormorant+Garamond:ital,wght@0,400;0,500;0,600;1,500&family=Manrope:wght@400;500;600;700&family=JetBrains+Mono:wght@400;500&display=swap",
        },
      ],
    };
  },
  shellComponent: RootDocument,
  component: RootLayout,
  notFoundComponent: NotFound,
});

function NotFound() {
  return (
    <main className="mx-auto max-w-[1440px] px-14 py-24 max-md:px-6">
      <div className="mx-auto max-w-[620px] text-center">
        <div className="relative mx-auto mb-10 aspect-[3/2] max-w-[420px] overflow-hidden rounded-sm">
          <SiteImage
            slot="not-found"
            className="absolute inset-0 h-full w-full object-cover"
            fallback={<div className="absolute inset-0 bg-cream-warm" />}
          />
        </div>
        <div className="eyebrow mb-3">404</div>
        <h1 className="font-display text-navy text-[44px] tracking-[-0.02em] leading-tight mb-4">
          This page wandered off.
        </h1>
        <p className="text-ink-soft mb-8 leading-relaxed">
          The piece you&apos;re looking for isn&apos;t here. Let&apos;s get you
          back to the collection.
        </p>
        <Link
          to="/collection/$slug"
          params={{ slug: "all" }}
          search={{ sort: "featured" }}
          className="text-[11px] tracking-[0.16em] uppercase font-semibold text-terra"
        >
          Back to the collection →
        </Link>
      </div>
    </main>
  );
}

function RootLayout() {
  const { header, cart, user, favoriteIds } = Route.useLoaderData();
  // Hydrate cart + favourites stores once on first paint. For favourites
  // we pass the auth flag so the store knows whether it owns the
  // localStorage fallback or the DB-backed set.
  const hydrated = React.useRef(false);
  if (!hydrated.current) {
    hydrateCart(cart);
    hydrateFavorites({ signedIn: !!user, ids: favoriteIds });
    hydrated.current = true;
  }
  return (
    <>
      <Header data={header} user={user} />
      <Outlet />
      <SiteFooter />
      <CartDrawer />
      <SearchDrawer />
    </>
  );
}

function RootDocument({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <head>
        <HeadContent />
      </head>
      <body>
        <div className="root">{children}</div>
        <TanStackDevtools
          config={{ position: "bottom-right" }}
          plugins={[
            {
              name: "Tanstack Router",
              render: <TanStackRouterDevtoolsPanel />,
            },
          ]}
        />
        <Scripts />
      </body>
    </html>
  );
}
