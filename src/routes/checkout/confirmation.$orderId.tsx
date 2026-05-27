import { createFileRoute, redirect } from "@tanstack/react-router";
import { getCurrentUser } from "#/lib/auth/server";
import { getOrderForConfirmation } from "#/lib/checkout/server";
import { ConfirmationView } from "#/components/checkout/confirmation-view";
import { buildTitle } from "#/lib/seo";

export const Route = createFileRoute("/checkout/confirmation/$orderId")({
  head: () => ({
    meta: [
      { title: buildTitle("Order Confirmation") },
      { name: "robots", content: "noindex, nofollow" },
    ],
  }),
  beforeLoad: async () => {
    const user = await getCurrentUser();
    if (!user) {
      throw redirect({
        to: "/sign-in",
        search: { mode: "signin", redirect: "/" },
      });
    }
    return { user };
  },
  loader: async ({ context, params }) => {
    const order = await getOrderForConfirmation({
      data: { orderId: params.orderId },
    });
    if (!order || order.status !== "paid") {
      throw redirect({ to: "/" });
    }
    return { user: context.user, order };
  },
  component: ConfirmationRoute,
});

function ConfirmationRoute() {
  const { user, order } = Route.useLoaderData();
  return <ConfirmationView user={user} order={order} />;
}
