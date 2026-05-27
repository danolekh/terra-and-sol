import { createFileRoute, notFound } from "@tanstack/react-router";
import { StaticPage } from "#/components/static-page";
import { getStaticPage } from "#/lib/content/static-pages";
import { siteImages } from "#/lib/site-images.gen";
import { seo, ogImage } from "#/lib/seo";

export const Route = createFileRoute("/faq")({
  loader: () => {
    const page = getStaticPage("faq");
    if (!page) throw notFound();
    return page;
  },
  head: ({ loaderData }) =>
    seo({
      title: loaderData?.title ?? "FAQ",
      description: loaderData?.description,
      path: "/faq",
      image: ogImage("og-faq"),
    }),
  component: FaqRoute,
});

function FaqRoute() {
  const page = Route.useLoaderData();
  return <StaticPage {...page} heroImage={siteImages["faq-hero"]} />;
}
