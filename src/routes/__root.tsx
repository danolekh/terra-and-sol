import * as React from "react";
import { HeadContent, Outlet, Scripts, createRootRoute } from "@tanstack/react-router";
import { TanStackRouterDevtoolsPanel } from "@tanstack/react-router-devtools";
import { TanStackDevtools } from "@tanstack/react-devtools";

import appCss from "../styles.css?url";
import { Header } from "#/components/header";
import { SiteFooter } from "#/components/footer";
import { CartDrawer } from "#/components/cart/cart-drawer";
import { SearchDrawer } from "#/components/search/search-drawer";
import { getHeaderData } from "#/lib/loaders";
import { getCart } from "#/lib/cart/server";
import { hydrateCart } from "#/lib/cart/store";
import { getCurrentUser } from "#/lib/auth/server";
import { getFavoriteIds } from "#/lib/favorites/server";
import { hydrateFavorites } from "#/lib/favorites/store";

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
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1" },
      { title: "Terra & Sol" },
    ],
    links: [
      { rel: "stylesheet", href: appCss },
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
  }),
  shellComponent: RootDocument,
  component: RootLayout,
});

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
