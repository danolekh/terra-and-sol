import { createFileRoute, notFound } from "@tanstack/react-router";
import { StaticPage } from "#/components/static-page";
import { getStaticPage } from "#/lib/content/static-pages";

export const Route = createFileRoute("/terms")({
  loader: () => {
    const page = getStaticPage("terms");
    if (!page) throw notFound();
    return page;
  },
  head: ({ loaderData }) => ({
    meta: [
      { title: `${loaderData?.title ?? "Terms & Conditions"} — Terra & Sol` },
      ...(loaderData?.description
        ? [{ name: "description", content: loaderData.description }]
        : []),
    ],
  }),
  component: TermsRoute,
});

function TermsRoute() {
  const page = Route.useLoaderData();
  return <StaticPage {...page} />;
}
