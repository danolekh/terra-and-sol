import { createFileRoute, notFound } from "@tanstack/react-router";
import { StaticPage } from "#/components/static-page";
import { getStaticPage } from "#/lib/content/static-pages";
import { siteImages } from "#/lib/site-images.gen";
import { seo, ogImage } from "#/lib/seo";

export const Route = createFileRoute("/sustainability")({
  loader: () => {
    const page = getStaticPage("sustainability");
    if (!page) throw notFound();
    return page;
  },
  head: ({ loaderData }) =>
    seo({
      title: loaderData?.title ?? "Sustainability",
      description: loaderData?.description,
      path: "/sustainability",
      image: ogImage("og-sustainability"),
    }),
  component: SustainabilityRoute,
});

function SustainabilityRoute() {
  const page = Route.useLoaderData();
  return <StaticPage {...page} heroImage={siteImages["sustainability-hero"]} />;
}
