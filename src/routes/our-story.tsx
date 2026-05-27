import { createFileRoute, notFound } from "@tanstack/react-router";
import { StaticPage } from "#/components/static-page";
import { getStaticPage } from "#/lib/content/static-pages";
import { siteImages } from "#/lib/site-images.gen";
import { seo, ogImage } from "#/lib/seo";

export const Route = createFileRoute("/our-story")({
  loader: () => {
    const page = getStaticPage("our-story");
    if (!page) throw notFound();
    return page;
  },
  head: ({ loaderData }) =>
    seo({
      title: loaderData?.title ?? "Our Story",
      description: loaderData?.description,
      path: "/our-story",
      image: ogImage("og-our-story"),
    }),
  component: OurStoryRoute,
});

function OurStoryRoute() {
  const page = Route.useLoaderData();
  return <StaticPage {...page} heroImage={siteImages["our-story-hero"]} />;
}
