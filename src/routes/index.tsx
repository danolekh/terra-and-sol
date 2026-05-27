import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowRight } from "lucide-react";
import { Button } from "#/components/ui/button";
import {
  AzulejoTileBackground,
  AZULEJO_TILE_URL,
} from "#/components/ui/azulejo-strip";
import { SiteImage } from "#/components/ui/site-image";
import { ProductCard, type ProductCardData } from "#/components/collection/product-card";
import { getCategoryData } from "#/lib/loaders";
import { seo, ogImage } from "#/lib/seo";

export const Route = createFileRoute("/")({
  loader: async () => {
    const category = await getCategoryData({ data: { slug: "all" } });
    return { products: category?.products ?? [] };
  },
  head: () =>
    seo({
      title: "Handmade Mediterranean Ceramics",
      path: "/",
      image: ogImage("og-home"),
    }),
  component: Home,
});

function Home() {
  const { products } = Route.useLoaderData();

  const editProducts: ProductCardData[] = products.slice(0, 5).map((p) => ({
    id: p.id,
    slug: p.slug,
    name: p.name,
    price: p.frontVariant.price,
    variantId: p.variantId,
    sku: p.frontVariant.sku,
    image: p.card?.src,
    srcSet: p.card?.srcSet,
    width: p.card?.width,
    height: p.card?.height,
    altText: p.card?.alt,
    blurDataUri: p.card?.blurDataUri,
    dominantColorHex: p.card?.dominantColorHex,
    rating: p.rating,
  }));

  return (
    <main>
      {/* HERO */}
      <section className="bg-paper pt-10">
        <div className="mx-auto max-w-[1440px] px-14 max-md:px-6 grid grid-cols-[1.05fr_1fr] gap-14 items-center pb-16 max-lg:grid-cols-1 max-lg:gap-10">
          <div>
            <h1 className="font-display text-navy tracking-[-0.02em] mb-7 text-[76px] leading-[1.02] max-lg:text-[56px] max-md:text-[44px]">
              Crafted by time.
              <br />
              Delivered instantly.
            </h1>
            <div className="ornament w-[200px] mb-6">
              <FourStar />
              <span className="line" />
            </div>
            <p className="font-display text-[17px] leading-relaxed text-ink-soft max-w-[460px] mb-9">
              Terra &amp; Sol is a curated marketplace for heritage Mediterranean
              goods. From sun-baked ceramics to handwoven linens and
              extra-virgin olive oils — sourced with care, delivered with speed.
            </p>
            <Link
              to="/collection/$slug"
              params={{ slug: "all" }}
              search={{ sort: "featured" }}
              className="inline-block"
            >
              <Button variant="primary">Explore the Collection</Button>
            </Link>
          </div>
          <div className="relative aspect-square">
            <div
              className="absolute -top-2.5 -right-5 w-[360px] h-[360px] opacity-50 pointer-events-none"
              style={{
                backgroundImage: AZULEJO_TILE_URL,
                backgroundSize: "180px 180px",
                backgroundRepeat: "repeat",
                maskImage:
                  "radial-gradient(closest-side, #000 55%, transparent 75%)",
                WebkitMaskImage:
                  "radial-gradient(closest-side, #000 55%, transparent 75%)",
              }}
              aria-hidden
            />
            <SiteImage
              slot="home-hero"
              priority
              sizes="(max-width: 1024px) 100vw, 50vw"
              className="absolute inset-0 h-full w-full rounded-sm object-cover"
              fallback={<HeroPlaceholder />}
            />
          </div>
        </div>
      </section>

      {/* VALUE PROPS */}
      <section className="bg-cream-page border-y border-line">
        <div className="mx-auto max-w-[1440px] px-14 max-md:px-6 grid grid-cols-3 max-md:grid-cols-1 py-10">
          {[
            {
              icon: <HandsIcon />,
              title: "Heritage Craft.",
              body: "Sourced directly from independent Mediterranean artisans.",
            },
            {
              icon: <SunIcon />,
              title: "Sprezzatura.",
              body: "Effortless beauty — imperfect, unhurried, authentic.",
            },
            {
              icon: <WaveIcon />,
              title: "Edge Performance.",
              body: "Built on a headless architecture so you never wait.",
            },
          ].map(({ icon, title, body }, i, arr) => (
            <div
              key={title}
              className={`px-8 max-md:px-0 max-md:py-5 py-6 flex gap-4 items-start ${i < arr.length - 1 ? "border-r border-line max-md:border-r-0 max-md:border-b" : ""
                }`}
            >
              <span className="text-navy shrink-0">{icon}</span>
              <div>
                <div className="font-display text-2xl text-navy mb-1">
                  {title}
                </div>
                <div className="text-[13px] text-ink-soft leading-relaxed">
                  {body}
                </div>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* ARTISAN'S EDIT */}
      <section className="bg-cream-page py-24 max-md:py-16">
        <div className="mx-auto max-w-[1440px] px-14 max-md:px-6">
          <div className="flex justify-between items-end mb-9 max-md:flex-col max-md:items-start max-md:gap-4">
            <div>
              <div className="eyebrow mb-3">The Artisan&apos;s Edit</div>
              <h2 className="font-display text-navy text-[52px] tracking-[-0.015em] max-md:text-4xl">
                Six pieces for May.
              </h2>
            </div>
            <Link
              to="/collection/$slug"
              params={{ slug: "all" }}
              search={{ sort: "featured" }}
              className="text-[11px] tracking-[0.16em] uppercase font-semibold text-terra inline-flex items-center gap-2 hover:gap-3 transition-[gap]"
            >
              View All Collections <ArrowRight className="size-3.5" />
            </Link>
          </div>

          {editProducts.length > 0 ? (
            <div className="grid grid-cols-3 gap-4 max-md:grid-cols-1">
              {editProducts.map((p, i) => (
                <ProductCard
                  key={p.id}
                  product={p}
                  large={i === 0}
                  className={i === 0 ? "col-span-2 max-md:col-span-1" : undefined}
                />
              ))}
            </div>
          ) : (
            <p className="text-ink-soft text-[13px]">
              No products available yet — seed a category to populate this grid.
            </p>
          )}
        </div>
      </section>

      {/* STORY BLOCK */}
      <section className="relative">
        <div className="bg-navy text-cream">
          <div className="mx-auto max-w-[1440px] px-14 max-md:px-6 grid grid-cols-[1fr_1.2fr] gap-16 items-center py-20 max-lg:grid-cols-1 max-lg:gap-10">
            <div>
              <div className="eyebrow text-gold-soft mb-4">
                Rooted in Earth
              </div>
              <h2 className="font-display text-cream text-[56px] leading-[1.05] mb-7 tracking-[-0.015em] max-md:text-4xl">
                From ancient hands,
                <br />
                to your modern life.
              </h2>
              <p className="text-[15px] leading-relaxed text-cream/85 mb-7 max-w-[480px]">
                We believe the best objects carry the soul of the places they
                come from. Our ceramics are shaped by earth and fire. Our oils
                are pressed from trees that have stood for centuries. Our
                linens are woven on looms that hum with tradition. We don&apos;t
                just sell products — we share stories, craft, and connection.
              </p>
              <span className="text-[11px] tracking-[0.16em] uppercase text-gold-soft font-semibold inline-flex gap-2 items-center cursor-pointer">
                Our Story <ArrowRight className="size-3.5" />
              </span>
            </div>
            <div className="relative aspect-[5/4] overflow-hidden">
              <SiteImage
                slot="home-story"
                sizes="(max-width: 1024px) 100vw, 55vw"
                className="absolute inset-0 h-full w-full object-cover"
                fallback={
                  <>
                    <div className="absolute inset-0 bg-navy-deep" />
                    <AzulejoTileBackground opacity={0.18} size={120} />
                    <div className="absolute inset-0 flex items-center justify-center text-[11px] tracking-[0.16em] uppercase text-cream/60">
                      Mediterranean courtyard
                    </div>
                  </>
                }
              />
            </div>
          </div>
        </div>
      </section>
    </main>
  );
}

function HeroPlaceholder() {
  return (
    <div className="relative w-full h-full bg-cream-warm overflow-hidden">
      <AzulejoTileBackground opacity={0.12} size={140} />
      <div className="absolute inset-0 flex items-center justify-center text-[11px] tracking-[0.16em] uppercase text-ink-soft/70">
        Hero still · ceramic bowl on stone
      </div>
    </div>
  );
}

function FourStar() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor">
      <path d="M12 2 L14 10 L22 12 L14 14 L12 22 L10 14 L2 12 L10 10 Z" />
    </svg>
  );
}

function HandsIcon() {
  return (
    <svg
      width="32"
      height="32"
      viewBox="0 0 32 32"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.4"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M6 18 L6 24 Q6 27 9 27 L23 27 Q26 27 26 24 L26 18" />
      <path d="M10 18 L10 12 Q10 10 12 10 L20 10 Q22 10 22 12 L22 18" />
      <circle cx="16" cy="14" r="2.2" />
    </svg>
  );
}

function SunIcon() {
  const rays = [];
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4;
    rays.push(
      <line
        key={i}
        x1={16 + Math.cos(a) * 9}
        y1={16 + Math.sin(a) * 9}
        x2={16 + Math.cos(a) * 13}
        y2={16 + Math.sin(a) * 13}
      />,
    );
  }
  return (
    <svg
      width="32"
      height="32"
      viewBox="0 0 32 32"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.4"
      strokeLinecap="round"
    >
      <circle cx="16" cy="16" r="5.5" />
      {rays}
    </svg>
  );
}

function WaveIcon() {
  return (
    <svg
      width="32"
      height="32"
      viewBox="0 0 32 32"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.4"
      strokeLinecap="round"
    >
      <path d="M2 12 Q8 6 14 12 T26 12 T34 12" />
      <path d="M2 20 Q8 14 14 20 T26 20 T34 20" />
    </svg>
  );
}
