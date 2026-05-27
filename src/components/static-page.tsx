import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import {
  Breadcrumb,
  BreadcrumbList,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbSeparator,
  BreadcrumbPage,
} from "#/components/ui/breadcrumb";
import type { StaticPage as StaticPageData } from "#/lib/content/static-pages";
import type { SiteImage } from "#/lib/site-images.gen";

export function StaticPage({
  title,
  eyebrow,
  description,
  updatedAt,
  body,
  heroImage,
}: StaticPageData & { heroImage?: SiteImage }) {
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
              <BreadcrumbPage>{title}</BreadcrumbPage>
            </BreadcrumbItem>
          </BreadcrumbList>
        </Breadcrumb>
      </div>

      {heroImage && (
        <div className="mx-auto max-w-[1440px] px-14 pt-4 max-md:px-6">
          <div className="relative aspect-[21/9] overflow-hidden rounded-sm">
            <img
              src={heroImage.src}
              alt={heroImage.alt}
              width={heroImage.width}
              height={heroImage.height}
              sizes="(max-width: 1440px) 100vw, 1440px"
              className="h-full w-full object-cover"
              style={{
                backgroundImage: `url(${heroImage.blurDataUri})`,
                backgroundSize: "cover",
              }}
            />
          </div>
        </div>
      )}

      <section className="mx-auto max-w-[1440px] px-14 pt-8 pb-10 max-md:px-6">
        {eyebrow && <div className="eyebrow mb-3.5">{eyebrow}</div>}
        <h1 className="font-display text-navy text-[72px] tracking-[-0.025em] leading-[0.98] mb-4 max-lg:text-[52px] max-md:text-[40px]">
          {title}
        </h1>
        {description && (
          <p className="font-display text-[18px] text-ink-soft max-w-[640px] leading-relaxed">
            {description}
          </p>
        )}
      </section>

      <div className="mx-auto max-w-[760px] px-14 pb-24 max-md:px-6">
        <article className="prose-static">
          <ReactMarkdown remarkPlugins={[remarkGfm]}>{body}</ReactMarkdown>
        </article>
        {updatedAt && (
          <p className="prose-static__meta">Last updated {updatedAt}</p>
        )}
      </div>
    </main>
  );
}
