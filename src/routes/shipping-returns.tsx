import { createFileRoute, notFound } from "@tanstack/react-router";
import { StaticPage } from "#/components/static-page";
import { getStaticPage } from "#/lib/content/static-pages";

export const Route = createFileRoute("/shipping-returns")({
  loader: () => {
    const page = getStaticPage("shipping-returns");
    if (!page) throw notFound();
    return page;
  },
  head: ({ loaderData }) => ({
    meta: [
      { title: `${loaderData?.title ?? "Shipping & Returns"} — Terra & Sol` },
      ...(loaderData?.description
        ? [{ name: "description", content: loaderData.description }]
        : []),
    ],
  }),
  component: ShippingReturnsRoute,
});

function ShippingReturnsRoute() {
  const page = Route.useLoaderData();
  return <StaticPage {...page} />;
}
