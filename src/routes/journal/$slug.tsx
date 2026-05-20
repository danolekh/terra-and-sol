import { createFileRoute } from "@tanstack/react-router";
import {
  Breadcrumb,
  BreadcrumbList,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbSeparator,
  BreadcrumbPage,
} from "#/components/ui/breadcrumb";
import { ToImplementNotice } from "#/components/ui/to-implement-notice";

export const Route = createFileRoute("/journal/$slug")({
  component: JournalArticle,
});

function JournalArticle() {
  const { slug } = Route.useParams();
  const title = slug
    .split("-")
    .map((s) => s[0]?.toUpperCase() + s.slice(1))
    .join(" ");

  return (
    <main className="min-h-screen bg-cream-page">
      <div className="mx-auto max-w-[1440px] px-14 pt-5 pb-2 max-md:px-6">
        <Breadcrumb>
          <BreadcrumbList>
            <BreadcrumbItem>
              <BreadcrumbLink to="/">Home</BreadcrumbLink>
            </BreadcrumbItem>
            <BreadcrumbSeparator />
            <BreadcrumbItem>
              <BreadcrumbLink to="/journal">Journal</BreadcrumbLink>
            </BreadcrumbItem>
            <BreadcrumbSeparator />
            <BreadcrumbItem>
              <BreadcrumbPage>{title}</BreadcrumbPage>
            </BreadcrumbItem>
          </BreadcrumbList>
        </Breadcrumb>
      </div>

      <section className="mx-auto max-w-[920px] px-14 pt-12 pb-20 max-md:px-6">
        <div className="eyebrow mb-3.5">Journal entry</div>
        <h1 className="font-display text-navy text-[56px] tracking-[-0.02em] leading-[1.05] mb-8 max-md:text-[36px]">
          {title}
        </h1>
        <div className="aspect-[16/9] bg-cream-warm mb-10" />
        <ToImplementNotice title="To implement · Journal article">
          Article body, byline, related posts, and rich-text rendering will
          arrive with the journal schema in a follow-up pass.
        </ToImplementNotice>
      </section>
    </main>
  );
}
