import { buttonVariants } from "#/components/ui/button";
import { cn } from "@/lib/utils";

export interface CollectionHeroProps {
  title: string;
  subtitle: string;
  heroImage: string;
  ctaLabel?: string;
  ctaHref?: string;
}

export function CollectionHero({
  title,
  subtitle,
  heroImage,
  ctaLabel = "MEET THE ARTISANS →",
  ctaHref = "/",
}: CollectionHeroProps) {
  return (
    <section className="relative min-h-140 overflow-hidden px-8 pb-16 pt-40">
      <img
        src={heroImage}
        alt=""
        className="absolute right-0 top-0 h-full w-full object-cover object-left"
      />
      <div className="relative z-10 max-w-7xl mx-auto">
        <div className="flex max-w-md flex-col gap-5">
          <h1 className="font-cormorant text-5xl font-bold leading-tight text-white lg:text-6xl">
            {title}
          </h1>
          <p className="max-w-xs text-base text-white/70">{subtitle}</p>
          <a
            href={ctaHref}
            className={cn(
              buttonVariants({ variant: "action", size: "action" }),
              "w-fit bg-transparent border border-white/50 text-white hover:bg-white/10",
            )}
          >
            {ctaLabel}
          </a>
        </div>
      </div>
    </section>
  );
}
