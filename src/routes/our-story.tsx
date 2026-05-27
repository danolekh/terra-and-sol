import { createFileRoute, notFound } from "@tanstack/react-router";
import { StaticPage } from "#/components/static-page";
import { getStaticPage } from "#/lib/content/static-pages";
import { siteImages } from "#/lib/site-images.gen";

export const Route = createFileRoute("/our-story")({
  loader: () => {
    const page = getStaticPage("our-story");
    if (!page) throw notFound();
    return page;
  },
  head: ({ loaderData }) => ({
    meta: [
      { title: `${loaderData?.title ?? "Our Story"} — Terra & Sol` },
      ...(loaderData?.description
        ? [{ name: "description", content: loaderData.description }]
        : []),
    ],
  }),
  component: OurStoryRoute,
});

function OurStoryRoute() {
  const page = Route.useLoaderData();
  return <StaticPage {...page} heroImage={siteImages["our-story-hero"]} />;
}
