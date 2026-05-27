import { createFileRoute, redirect } from "@tanstack/react-router";
import { z } from "zod";
import { Hero } from "#/components/account/hero";
import { AccountSidebar } from "#/components/account/sidebar";
import { OverviewView } from "#/components/account/overview";
import { OrdersView } from "#/components/account/orders-view";
import { FavouritesView } from "#/components/account/favourites-view";
import { AddressesView } from "#/components/account/addresses-view";
import { SettingsView } from "#/components/account/settings-view";
import { getCurrentUser } from "#/lib/auth/server";
import { getMyOrders } from "#/lib/orders/server";
import { getFavorites } from "#/lib/favorites/server";
import { getMyAddresses } from "#/lib/addresses/server";
import { getMyEmailPrefs } from "#/lib/email-prefs/server";
import { parsePrice } from "#/lib/format";
import { buildTitle } from "#/lib/seo";

const searchSchema = z.object({
  section: z
    .enum(["overview", "orders", "favourites", "addresses", "settings"])
    .default("overview")
    .catch("overview"),
});

export const Route = createFileRoute("/account")({
  validateSearch: searchSchema,
  head: () => ({
    meta: [
      { title: buildTitle("Your Atelier") },
      { name: "robots", content: "noindex, nofollow" },
    ],
  }),
  // Server-side guard so an unsigned visitor never sees the layout.
  beforeLoad: async () => {
    const user = await getCurrentUser();
    if (!user) {
      throw redirect({
        to: "/sign-in",
        search: { mode: "signin", redirect: "/account" },
      });
    }
    return { user };
  },
  loader: async ({ context }) => {
    const [orders, favorites, addresses, emailPrefs] = await Promise.all([
      getMyOrders(),
      getFavorites(),
      getMyAddresses(),
      getMyEmailPrefs(),
    ]);
    return { user: context.user, orders, favorites, addresses, emailPrefs };
  },
  component: AccountPage,
});

function AccountPage() {
  const { section } = Route.useSearch();
  const { user, orders, favorites, addresses, emailPrefs } =
    Route.useLoaderData();

  const lifetimeTotal = Math.round(
    orders.reduce((s, o) => s + parsePrice(o.total), 0),
  );
  const inTransit = orders.filter(
    (o) => o.status === "paid" || o.status === "shipped",
  ).length;
  const defaultAddress = addresses.find((a) => a.isDefault) ?? addresses[0];
  const firstOrder = orders[orders.length - 1];
  const ordersSince = firstOrder
    ? new Date(firstOrder.createdAt).toLocaleDateString(undefined, {
      month: "short",
      year: "numeric",
    })
    : "—";

  return (
    <div className="min-h-screen bg-cream-page">
      <Hero
        user={user}
        ordersCount={orders.length}
        favouritesCount={favorites.length}
        lifetimeTotal={lifetimeTotal}
        inTransitCount={inTransit}
      />


      <div className="mx-auto max-w-[1440px] px-14 pt-14 pb-24 max-md:px-6">
        <div className="grid grid-cols-[260px_1fr] gap-[72px] items-start max-lg:grid-cols-1 max-lg:gap-10">
          <AccountSidebar
            section={section}
            user={user}
            city={defaultAddress?.city}
            counts={{
              orders: orders.length,
              favourites: favorites.length,
              addresses: addresses.length,
              ordersSince,
            }}
          />
          <main className="min-w-0">
            {section === "overview" && (
              <OverviewView orders={orders} favourites={favorites} />
            )}
            {section === "orders" && <OrdersView orders={orders} />}
            {section === "favourites" && (
              <FavouritesView favourites={favorites} />
            )}
            {section === "addresses" && (
              <AddressesView addresses={addresses} />
            )}
            {section === "settings" && (
              <SettingsView user={user} emailPrefs={emailPrefs} />
            )}
          </main>
        </div>
      </div>
    </div>
  );
}
