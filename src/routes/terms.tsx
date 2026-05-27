import { createFileRoute, notFound } from "@tanstack/react-router";
import { StaticPage } from "#/components/static-page";
import { getStaticPage } from "#/lib/content/static-pages";
import { seo } from "#/lib/seo";

export const Route = createFileRoute("/terms")({
  loader: () => {
    const page = getStaticPage("terms");
    if (!page) throw notFound();
    return page;
  },
  head: ({ loaderData }) =>
    seo({
      title: loaderData?.title ?? "Terms & Conditions",
      description: loaderData?.description,
      path: "/terms",
    }),
  component: TermsRoute,
});

function TermsRoute() {
  const page = Route.useLoaderData();
  return <StaticPage {...page} />;
}
