import { createFileRoute, notFound } from "@tanstack/react-router";
import { StaticPage } from "#/components/static-page";
import { getStaticPage } from "#/lib/content/static-pages";
import { seo } from "#/lib/seo";

export const Route = createFileRoute("/shipping-returns")({
  loader: () => {
    const page = getStaticPage("shipping-returns");
    if (!page) throw notFound();
    return page;
  },
  head: ({ loaderData }) =>
    seo({
      title: loaderData?.title ?? "Shipping & Returns",
      description: loaderData?.description,
      path: "/shipping-returns",
    }),
  component: ShippingReturnsRoute,
});

function ShippingReturnsRoute() {
  const page = Route.useLoaderData();
  return <StaticPage {...page} />;
}
