import { createFileRoute, notFound } from "@tanstack/react-router";
import { StaticPage } from "#/components/static-page";
import { getStaticPage } from "#/lib/content/static-pages";
import { siteImages } from "#/lib/site-images.gen";

export const Route = createFileRoute("/sustainability")({
  loader: () => {
    const page = getStaticPage("sustainability");
    if (!page) throw notFound();
    return page;
  },
  head: ({ loaderData }) => ({
    meta: [
      { title: `${loaderData?.title ?? "Sustainability"} — Terra & Sol` },
      ...(loaderData?.description
        ? [{ name: "description", content: loaderData.description }]
        : []),
    ],
  }),
  component: SustainabilityRoute,
});

function SustainabilityRoute() {
  const page = Route.useLoaderData();
  return <StaticPage {...page} heroImage={siteImages["sustainability-hero"]} />;
}
