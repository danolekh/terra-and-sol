import { createFileRoute, Link } from "@tanstack/react-router";
import {
  Breadcrumb,
  BreadcrumbList,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbSeparator,
  BreadcrumbPage,
} from "#/components/ui/breadcrumb";
import { ToImplementNotice } from "#/components/ui/to-implement-notice";

export const Route = createFileRoute("/journal/")({
  component: JournalIndex,
});

const PLACEHOLDER_ENTRIES = [
  {
    slug: "cobalt-is-mixed-by-hand",
    title: "The cobalt is mixed by hand each morning.",
    excerpt:
      "A week with Maria Ferreira in Loulé, watching ten kilograms of clay become a single bowl.",
    date: "May 2026",
  },
  {
    slug: "the-late-spring-edit",
    title: "Notes on the Late-Spring Edit.",
    excerpt:
      "How we chose six pieces for May — and what each one says about the season.",
    date: "May 2026",
  },
  {
    slug: "olive-trees-of-crete",
    title: "Among the olive trees of Crete.",
    excerpt:
      "Eleni Vasilakis on a grove that has stood since the 1880s and the oil it still presses.",
    date: "Apr 2026",
  },
];

function JournalIndex() {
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
              <BreadcrumbPage>Journal</BreadcrumbPage>
            </BreadcrumbItem>
          </BreadcrumbList>
        </Breadcrumb>
      </div>

      <section className="mx-auto max-w-[1440px] px-14 pt-8 pb-12 max-md:px-6">
        <div className="eyebrow mb-3.5">The Journal</div>
        <h1 className="font-display text-navy text-[72px] tracking-[-0.025em] leading-[0.98] mb-4 max-lg:text-[52px] max-md:text-[40px]">
          Stories from the ateliers.
        </h1>
        <p className="font-display text-[16px] text-ink-soft max-w-[540px] leading-relaxed">
          Visits, profiles, and quiet observations from the makers behind every
          piece on Terra &amp; Sol.
        </p>
      </section>

      <section className="mx-auto max-w-[1440px] px-14 pb-16 max-md:px-6">
        <ToImplementNotice title="To implement · Journal">
          Journal entries are currently hardcoded for layout reference only.
          The next pass will add a schema (entries, authors, hero images,
          rich-text body) and wire a loader. For now, links below resolve to
          a stub article page.
        </ToImplementNotice>
      </section>

      <section className="mx-auto max-w-[1440px] px-14 pb-24 max-md:px-6">
        <div className="grid grid-cols-3 gap-10 max-lg:grid-cols-2 max-md:grid-cols-1">
          {PLACEHOLDER_ENTRIES.map((entry) => (
            <Link
              key={entry.slug}
              to="/journal/$slug"
              params={{ slug: entry.slug }}
              className="card-hover block"
            >
              <div className="aspect-[4/3] bg-cream-warm overflow-hidden mb-4 flex items-center justify-center text-[10px] tracking-[0.16em] uppercase text-ink-soft/70" />
              <div className="text-[10.5px] tracking-[0.16em] uppercase text-terra font-semibold mb-2">
                {entry.date}
              </div>
              <h2 className="font-display text-[28px] text-navy leading-tight mb-2">
                {entry.title}
              </h2>
              <p className="text-[13px] text-ink-soft leading-relaxed">
                {entry.excerpt}
              </p>
            </Link>
          ))}
        </div>
      </section>
    </main>
  );
}
