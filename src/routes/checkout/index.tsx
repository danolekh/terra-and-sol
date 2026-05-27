import { createFileRoute, redirect } from "@tanstack/react-router";
import { getCurrentUser } from "#/lib/auth/server";
import { getCart } from "#/lib/cart/server";
import { getMyAddresses } from "#/lib/addresses/server";
import { isMockMode } from "#/lib/checkout/server";
import { CheckoutPage } from "#/components/checkout/checkout-page";
import { buildTitle } from "#/lib/seo";

export const Route = createFileRoute("/checkout/")({
  head: () => ({
    meta: [
      { title: buildTitle("Checkout") },
      { name: "robots", content: "noindex, nofollow" },
    ],
  }),
  beforeLoad: async () => {
    const user = await getCurrentUser();
    if (!user) {
      throw redirect({
        to: "/sign-in",
        search: { mode: "signin", redirect: "/checkout" },
      });
    }
    return { user };
  },
  loader: async ({ context }) => {
    const [cart, addresses] = await Promise.all([
      getCart(),
      getMyAddresses(),
    ]);
    if (cart.items.length === 0) {
      throw redirect({ to: "/" });
    }
    return {
      user: context.user,
      cart,
      addresses,
      showDemoBanner: isMockMode(),
    };
  },
  component: CheckoutRoute,
});

function CheckoutRoute() {
  const { user, cart, addresses, showDemoBanner } = Route.useLoaderData();
  return (
    <CheckoutPage
      user={user}
      initialCart={cart}
      addresses={addresses}
      showDemoBanner={showDemoBanner}
    />
  );
}
