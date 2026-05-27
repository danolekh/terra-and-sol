import { createFileRoute, notFound } from "@tanstack/react-router";
import { StaticPage } from "#/components/static-page";
import { getStaticPage } from "#/lib/content/static-pages";
import { seo } from "#/lib/seo";

export const Route = createFileRoute("/privacy")({
  loader: () => {
    const page = getStaticPage("privacy");
    if (!page) throw notFound();
    return page;
  },
  head: ({ loaderData }) =>
    seo({
      title: loaderData?.title ?? "Privacy Policy",
      description: loaderData?.description,
      path: "/privacy",
    }),
  component: PrivacyRoute,
});

function PrivacyRoute() {
  const page = Route.useLoaderData();
  return <StaticPage {...page} />;
}
