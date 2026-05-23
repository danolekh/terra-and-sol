import { createFileRoute, notFound } from "@tanstack/react-router";
import { StaticPage } from "#/components/static-page";
import { getStaticPage } from "#/lib/content/static-pages";

export const Route = createFileRoute("/privacy")({
  loader: () => {
    const page = getStaticPage("privacy");
    if (!page) throw notFound();
    return page;
  },
  head: ({ loaderData }) => ({
    meta: [
      { title: `${loaderData?.title ?? "Privacy Policy"} — Terra & Sol` },
      ...(loaderData?.description
        ? [{ name: "description", content: loaderData.description }]
        : []),
    ],
  }),
  component: PrivacyRoute,
});

function PrivacyRoute() {
  const page = Route.useLoaderData();
  return <StaticPage {...page} />;
}
