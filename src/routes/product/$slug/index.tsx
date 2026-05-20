import * as React from "react";
import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { Heart, ArrowRight } from "lucide-react";
import { Button } from "#/components/ui/button";
import { Stars } from "#/components/ui/stars";
import { Stepper } from "#/components/ui/stepper";
import {
  Breadcrumb,
  BreadcrumbList,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbSeparator,
  BreadcrumbPage,
} from "#/components/ui/breadcrumb";
import { AzulejoTileBackground } from "#/components/ui/azulejo-strip";
import { PdpGallery } from "#/components/pdp/gallery";
import { StickyBuyBar } from "#/components/pdp/sticky-buy-bar";
import { ReviewsSection } from "#/components/pdp/reviews";
import { PairCard } from "#/components/pdp/pair-card";
import type {
  OptionState,
  PickerOptionMeta,
} from "#/components/pdp/pickers/types";
import { cn } from "#/lib/utils";
import { addToCart } from "#/lib/cart-stub";
import {
  toggleWish,
  useIsWished,
} from "#/lib/wishlist-stub";
import { getProductData, getCategoryData } from "#/lib/loaders";
import { formatPrice, parsePrice } from "#/lib/format";
import {
  attrsToRecord,
  countMatching,
  matchesAll,
  matchingAndSortedImages,
  normalizeAttrValue,
  pickImage,
  variantAttrValue,
} from "#/lib/variant-match";
import { preloadImage } from "#/lib/preload";
import { pdpSearchSchema } from "#/lib/validations/product";
import { VariantAttributesControls } from "./-variant-attributes-controls";

const PDP_MAIN_SIZES = "(max-width: 1024px) 100vw, 720px";

// TODO: pull review aggregates, artisan, edition, and stock counts from the
// schema — none of these fields exist yet. They are visual placeholders.
const PLACEHOLDER = {
  edition: "Edition of 24",
  artisanNumber: 14,
  artisanName: "Maria Ferreira",
  artisanCraft: "Fourth-generation azulejo painter",
  artisanLocation: "Algarve, Portugal",
  tagline: "Hand-thrown, signed by the maker.",
  rating: 4.9,
  reviewCount: 142,
  inStock: 9,
  details: [
    ["Material", "Earthenware, food-safe glaze"],
    ["Dimensions", "Ø 28cm × H 11cm"],
    ["Weight", "1.4 kg"],
    ["Care", "Dishwasher safe · not microwave"],
    ["Lead time", "7–10 days · ships from Lisbon"],
  ] as const,
};

export const Route = createFileRoute("/product/$slug/")({
  validateSearch: pdpSearchSchema,
  loader: async ({ params }) => {
    const product = await getProductData({ data: { slug: params.slug } });
    if (!product) throw notFound();

    const siblings = await getCategoryData({
      data: { slug: product.category.slug },
    });

    return { product, siblings: siblings?.products ?? [] };
  },
  head: ({ loaderData }) => {
    if (!loaderData) return {};
    const main = pickImage(
      loaderData.product.images,
      "hero",
      attrsToRecord(loaderData.product.frontVariant.attributes),
    );
    if (!main?.srcSet) return {};
    return {
      links: [
        {
          rel: "preload",
          as: "image",
          imagesrcset: main.srcSet,
          imagesizes: PDP_MAIN_SIZES,
          fetchpriority: "high",
        },
      ],
    };
  },
  component: PdpPage,
});

function PdpPage() {
  const { product, siblings } = Route.useLoaderData();
  const search = Route.useSearch();
  const navigate = Route.useNavigate();

  const selectableNames = React.useMemo(
    () => product.pickers.map((p) => p.attributeName),
    [product.pickers],
  );

  const selectedAttributes = React.useMemo((): Record<string, string> => {
    return selectableNames.reduce<Record<string, string>>((acc, name) => {
      const front = product.frontVariant.attributes.find(
        (attr) => attr.attributeName === name,
      )!;
      acc[name] = search[name] ?? normalizeAttrValue(front);
      return acc;
    }, {});
  }, [search, product.frontVariant.attributes, selectableNames]);

  const pickerStates = React.useMemo(() => {
    const result: Record<string, Record<string, OptionState>> = {};
    for (const picker of product.pickers) {
      const inner: Record<string, OptionState> = {};
      for (const option of picker.options) {
        const simulated = {
          ...selectedAttributes,
          [picker.attributeName]: option.value,
        };
        const available = product.variants.some((v) => matchesAll(v, simulated));
        inner[option.value] = available ? "available" : "cross-compatible";
      }
      result[picker.attributeName] = inner;
    }
    return result;
  }, [selectedAttributes, product.variants, product.pickers]);

  const selectedVariant = React.useMemo(() => {
    return (
      product.variants.find((v) => matchesAll(v, selectedAttributes)) ??
      product.frontVariant
    );
  }, [selectedAttributes, product.variants, product.frontVariant]);

  // For the size axis: map size-value → cheapest variant price given the
  // current OTHER axis selections. Powers SizeCardPicker's per-card price.
  const sizeOptionMeta = React.useMemo<
    Record<string, PickerOptionMeta>
  >(() => {
    const sizePicker = product.pickers.find(
      (p) => p.attributeName === "size",
    );
    if (!sizePicker) return {};
    const meta: Record<string, PickerOptionMeta> = {};
    for (const option of sizePicker.options) {
      const candidates = product.variants.filter((v) => {
        if (variantAttrValue(v, "size") !== option.value) return false;
        // Match other axes where possible; cross-compat falls through to
        // any variant with this size value.
        for (const [name, value] of Object.entries(selectedAttributes)) {
          if (name === "size") continue;
          if (variantAttrValue(v, name) !== value) return false;
        }
        return true;
      });
      const pool =
        candidates.length > 0
          ? candidates
          : product.variants.filter(
              (v) => variantAttrValue(v, "size") === option.value,
            );
      if (pool.length > 0) {
        const cheapest = pool
          .map((v) => parsePrice(v.price))
          .sort((a, b) => a - b)[0];
        meta[option.value] = { price: formatPrice(cheapest) };
      }
    }
    return meta;
  }, [product.pickers, product.variants, selectedAttributes]);

  const selectAttribute = (name: string, value: string) => {
    const next = { ...selectedAttributes, [name]: value };
    if (product.variants.some((v) => matchesAll(v, next))) {
      navigate({ search: next, replace: true, resetScroll: false });
      return;
    }
    const candidates = product.variants.filter(
      (v) => variantAttrValue(v, name) === value,
    );
    if (candidates.length === 0) return;
    let best = candidates[0];
    let bestScore = -1;
    for (const v of candidates) {
      const s = countMatching(v, selectedAttributes, name);
      if (s > bestScore) {
        bestScore = s;
        best = v;
      }
    }
    const resolved: Record<string, string> = {};
    const selectableSet = new Set(selectableNames);
    for (const a of best.attributes) {
      if (selectableSet.has(a.attributeName)) {
        resolved[a.attributeName] = normalizeAttrValue(a);
      }
    }
    navigate({ search: resolved, replace: true, resetScroll: false });
  };

  const visibleImages = React.useMemo(
    () => matchingAndSortedImages(product.images, selectedAttributes),
    [product.images, selectedAttributes],
  );

  const [activeImage, setActiveImage] = React.useState(0);
  const [quantity, setQuantity] = React.useState(1);
  const [openAccordion, setOpenAccordion] = React.useState<string | null>(
    "details",
  );

  const firstVisibleId = visibleImages[0]?.id;
  React.useEffect(() => {
    setActiveImage(0);
  }, [visibleImages.length, firstVisibleId]);

  const handleHoverValue = React.useCallback(
    (name: string, value: string) => {
      if (selectedAttributes[name] === value) return;
      const next = { ...selectedAttributes, [name]: value };
      const target = pickImage(product.images, "hero", next);
      if (target?.srcSet) {
        preloadImage(target.srcSet, PDP_MAIN_SIZES);
      }
    },
    [product.images, selectedAttributes],
  );

  // Sticky buy bar — show after primary buy button scrolls out of view.
  const buyRef = React.useRef<HTMLDivElement>(null);
  const [stickyVisible, setStickyVisible] = React.useState(false);
  React.useEffect(() => {
    const onScroll = () => {
      if (!buyRef.current) return;
      const r = buyRef.current.getBoundingClientRect();
      setStickyVisible(r.bottom < 0);
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    onScroll();
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  const wished = useIsWished(product.id);

  const handleAdd = () => addToCart(product.id, quantity);

  const variantSummary = Object.entries(selectedAttributes)
    .map(([, v]) => v)
    .join(" · ");

  const pairings = siblings.filter((s) => s.id !== product.id).slice(0, 4);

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
              <BreadcrumbLink
                to="/collection/$slug"
                params={{ slug: "all" }}
                search={{ sort: "featured" }}
              >
                Shop
              </BreadcrumbLink>
            </BreadcrumbItem>
            <BreadcrumbSeparator />
            <BreadcrumbItem>
              <BreadcrumbLink
                to="/collection/$slug"
                params={{ slug: product.category.slug }}
                search={{ sort: "featured" }}
              >
                {product.category.name}
              </BreadcrumbLink>
            </BreadcrumbItem>
            <BreadcrumbSeparator />
            <BreadcrumbItem>
              <BreadcrumbPage>{product.name}</BreadcrumbPage>
            </BreadcrumbItem>
          </BreadcrumbList>
        </Breadcrumb>
      </div>

      <section className="mx-auto max-w-[1440px] px-14 py-6 pb-20 max-md:px-6">
        <div className="grid grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)] gap-16 items-start max-lg:grid-cols-1 max-lg:gap-10">
          <PdpGallery
            images={visibleImages}
            activeIndex={activeImage}
            onSelect={setActiveImage}
            editionLabel={PLACEHOLDER.edition}
          />

          <div className="sticky top-7 max-lg:static">
            <div className="eyebrow mb-3">
              {PLACEHOLDER.edition} · Artisan №{PLACEHOLDER.artisanNumber}
            </div>
            <h1 className="font-display text-navy text-[52px] leading-[1.02] tracking-[-0.015em] mb-3 max-md:text-4xl">
              {product.name}
            </h1>
            <p className="font-display italic text-[19px] text-ink-soft mb-4">
              {PLACEHOLDER.tagline}
            </p>

            <div className="flex items-center gap-4 mb-7 max-md:flex-wrap">
              <span className="font-display text-[30px] text-navy">
                {formatPrice(selectedVariant.price)}{" "}
                <span className="text-[14px] text-ink-soft font-sans">USD</span>
              </span>
              <span className="w-px h-4 bg-line" aria-hidden />
              <span className="inline-flex items-center gap-1.5 text-[12px] text-ink-soft">
                <Stars n={PLACEHOLDER.rating} /> {PLACEHOLDER.rating} ·{" "}
                {PLACEHOLDER.reviewCount} reviews
              </span>
            </div>

            <div className="flex flex-col gap-6 mb-6">
              {product.pickers.map((picker) => (
                <VariantAttributesControls
                  key={picker.attributeName}
                  picker={picker}
                  selected={selectedAttributes[picker.attributeName]}
                  states={pickerStates[picker.attributeName]}
                  optionMeta={
                    picker.attributeName === "size"
                      ? sizeOptionMeta
                      : undefined
                  }
                  onChange={(value) =>
                    selectAttribute(picker.attributeName, value)
                  }
                  onHoverValue={(value) =>
                    handleHoverValue(picker.attributeName, value)
                  }
                />
              ))}
            </div>

            <div
              ref={buyRef}
              className="flex gap-3 items-stretch mb-3.5 max-md:flex-wrap"
            >
              <Stepper value={quantity} onChange={setQuantity} />
              <Button
                variant="primary"
                size="default"
                className="flex-1 min-w-0"
                onClick={handleAdd}
              >
                Add to Cart — {formatPrice(parsePrice(selectedVariant.price) * quantity)}
              </Button>
              <button
                type="button"
                onClick={() => toggleWish(product.id)}
                aria-pressed={wished}
                aria-label={wished ? "Remove from wishlist" : "Add to wishlist"}
                className={cn(
                  "w-12 border border-navy rounded-[2px] cursor-pointer flex items-center justify-center transition-colors",
                  wished ? "text-terra" : "text-navy",
                )}
              >
                <Heart
                  className="size-5"
                  fill={wished ? "currentColor" : "none"}
                />
              </button>
            </div>

            <div className="flex flex-col gap-1.5 text-[12px] text-ink-soft mb-8">
              <div className="inline-flex items-center gap-2">
                <span
                  aria-hidden
                  className="size-2 rounded-full bg-emerald-700 inline-block"
                />
                <span>
                  <strong className="text-navy font-semibold">
                    {PLACEHOLDER.inStock} in stock
                  </strong>{" "}
                  — ready to ship from {PLACEHOLDER.artisanLocation}
                </span>
              </div>
              <OrderWithin />
              <div>
                Complimentary shipping on orders over $100. 30-day artisan
                returns.
              </div>
            </div>

            {/* Artisan card — real data when joined, placeholder otherwise */}
            <ArtisanCard product={product} />


            <Accordion
              items={[
                {
                  id: "details",
                  title: "Details & Dimensions",
                  body: <DetailsList items={PLACEHOLDER.details} />,
                },
                {
                  id: "care",
                  title: "Care",
                  body: (
                    <p className="text-[13px] leading-relaxed text-ink-soft">
                      Dishwasher safe on a gentle cycle. Hand-washing recommended
                      to preserve the glaze. Not microwave safe. The cobalt may
                      darken with age — this is a feature, not a flaw.
                    </p>
                  ),
                },
                {
                  id: "ship",
                  title: "Shipping & Returns",
                  body: (
                    <p className="text-[13px] leading-relaxed text-ink-soft">
                      Ships within 7–10 days from the atelier. Air shipping
                      worldwide. Complimentary over $100. 30-day artisan
                      returns — refund or exchange.
                    </p>
                  ),
                },
              ]}
              open={openAccordion}
              onToggle={(id) =>
                setOpenAccordion((cur) => (cur === id ? null : id))
              }
            />
          </div>
        </div>
      </section>

      {/* Atelier story strip */}
      <section className="bg-navy text-cream">
        <div className="mx-auto max-w-[1440px] px-14 grid grid-cols-[1.2fr_1fr] gap-16 items-center py-22 max-lg:grid-cols-1 max-lg:gap-10 max-lg:py-14 max-md:px-6">
          <div className="relative aspect-[5/4] overflow-hidden">
            <div className="absolute inset-0 bg-navy-deep" />
            <AzulejoTileBackground opacity={0.18} size={120} />
            <div className="absolute inset-0 flex items-center justify-center text-[11px] tracking-[0.16em] uppercase text-cream/60">
              At the wheel
            </div>
          </div>
          <div>
            <div className="eyebrow text-gold-soft mb-4">From the Atelier</div>
            <h2 className="font-display text-cream text-[48px] leading-[1.05] mb-5 tracking-[-0.015em] max-md:text-3xl">
              &ldquo;I paint the same line my grandmother painted.&rdquo;
            </h2>
            <p className="text-[14.5px] leading-relaxed text-cream/85 mb-5 max-w-[460px]">
              In a tin-roofed studio outside Loulé, the Ferreira family has
              hand-painted azulejo motifs for four generations. Each bowl takes
              three hours: throwing, drying, painting, glazing, two firings.
              The cobalt is mixed by hand.
            </p>
            <span className="text-[11px] tracking-[0.16em] uppercase text-gold-soft font-bold inline-flex gap-2 items-center cursor-pointer">
              Visit the Atelier <ArrowRight className="size-3.5" />
            </span>
          </div>
        </div>
      </section>

      <ReviewsSection
        rating={PLACEHOLDER.rating}
        reviewCount={PLACEHOLDER.reviewCount}
      />

      {/* Complete the table */}
      {pairings.length > 0 && (
        <section className="bg-paper py-22 border-t border-line max-md:py-14">
          <div className="mx-auto max-w-[1440px] px-14 max-md:px-6">
            <div className="flex justify-between items-end mb-9 max-md:flex-col max-md:items-start max-md:gap-4">
              <div>
                <div className="eyebrow mb-3">
                  {(product.artisan?.name ?? PLACEHOLDER.artisanName).split(" ")[0]}{" "}
                  pairs this with
                </div>
                <h2 className="font-display text-navy text-[44px] tracking-[-0.015em] max-md:text-3xl">
                  Complete the table.
                </h2>
              </div>
              <a className="text-[11px] tracking-[0.16em] uppercase font-bold text-terra cursor-pointer">
                Shop all {product.category.name} →
              </a>
            </div>
            <div className="grid grid-cols-4 gap-6 max-lg:grid-cols-2 max-md:grid-cols-1">
              {pairings.map((p) => (
                <PairCard
                  key={p.id}
                  product={{
                    id: p.id,
                    slug: p.slug,
                    name: p.name,
                    price: p.frontVariant.price,
                    image: p.card?.src,
                    srcSet: p.card?.srcSet,
                    altText: p.card?.alt,
                    blurDataUri: p.card?.blurDataUri,
                    dominantColorHex: p.card?.dominantColorHex,
                  }}
                />
              ))}
            </div>
          </div>
        </section>
      )}

      <StickyBuyBar
        visible={stickyVisible}
        name={product.name}
        variantSummary={variantSummary}
        price={formatPrice(parsePrice(selectedVariant.price) * quantity)}
        image={visibleImages[activeImage] ?? visibleImages[0] ?? null}
        onAdd={handleAdd}
      />
    </main>
  );
}

function OrderWithin() {
  // Client-only so the dynamic countdown doesn't desync SSR / hydration.
  const [text, setText] = React.useState<string | null>(null);
  React.useEffect(() => {
    const cutoff = 17; // 5pm local
    const compute = () => {
      const now = new Date();
      const target = new Date(now);
      target.setHours(cutoff, 0, 0, 0);
      if (target.getTime() <= now.getTime()) {
        target.setDate(target.getDate() + 1);
      }
      const diff = target.getTime() - now.getTime();
      const h = Math.floor(diff / 3_600_000);
      const m = Math.floor((diff % 3_600_000) / 60_000);
      setText(`${h}h ${m}m`);
    };
    compute();
    const id = setInterval(compute, 60_000);
    return () => clearInterval(id);
  }, []);

  return (
    <div>
      Order within{" "}
      <strong className="text-navy">{text ?? "tonight"}</strong> for dispatch
      tomorrow.
    </div>
  );
}

type PdpProduct = ReturnType<typeof Route.useLoaderData>["product"];

function ArtisanCard({ product }: { product: PdpProduct }) {
  const a = product.artisan;
  if (a) {
    return (
      <Link
        to="/artisans/$slug"
        params={{ slug: a.slug }}
        className="block grid grid-cols-[64px_1fr] gap-4 items-center p-4.5 bg-paper border border-line hover:border-navy transition-colors"
      >
        <div className="size-16 relative bg-cream-warm overflow-hidden">
          {a.portrait ? (
            <img
              src={a.portrait.src}
              srcSet={a.portrait.srcSet || undefined}
              sizes="64px"
              alt={a.portrait.alt || `Portrait of ${a.name}`}
              loading="lazy"
              decoding="async"
              style={{
                backgroundImage: a.portrait.blurDataUri
                  ? `url(${a.portrait.blurDataUri})`
                  : undefined,
                backgroundColor: a.portrait.dominantColorHex ?? undefined,
                backgroundSize: "cover",
              }}
              className="h-full w-full object-cover"
            />
          ) : (
            <div className="absolute inset-0 flex items-center justify-center text-[10px] tracking-[0.12em] uppercase text-ink-soft/70">
              {a.name.split(" ")[0]}
            </div>
          )}
        </div>
        <div>
          <div className="text-[10.5px] text-terra font-bold tracking-[0.16em] uppercase mb-0.5">
            Made by hand
          </div>
          <div className="font-display text-[20px] text-navy leading-tight">
            {a.name}
          </div>
          <div className="text-[12px] text-ink-soft mt-0.5">
            {a.craft}
            {(a.city || a.countryName) &&
              ` · ${[a.city, a.countryName].filter(Boolean).join(", ")}`}
          </div>
        </div>
      </Link>
    );
  }

  // Fallback placeholder — until this product gets attached to an artisan.
  return (
    <div className="grid grid-cols-[64px_1fr] gap-4 items-center p-4.5 bg-paper border border-line">
      <div className="size-16 relative bg-cream-warm overflow-hidden flex items-center justify-center text-[10px] tracking-[0.12em] uppercase text-ink-soft/70">
        {PLACEHOLDER.artisanName.split(" ")[0]}
      </div>
      <div>
        <div className="text-[10.5px] text-terra font-bold tracking-[0.16em] uppercase mb-0.5">
          Made by hand
        </div>
        <div className="font-display text-[20px] text-navy leading-tight">
          {PLACEHOLDER.artisanName}
        </div>
        <div className="text-[12px] text-ink-soft mt-0.5">
          {PLACEHOLDER.artisanCraft} · {PLACEHOLDER.artisanLocation}
        </div>
      </div>
    </div>
  );
}

function DetailsList({
  items,
}: {
  items: readonly (readonly [string, string])[];
}) {
  return (
    <dl className="m-0 p-0">
      {items.map(([k, v]) => (
        <div
          key={k}
          className="grid grid-cols-[40%_60%] gap-4 py-2 border-b border-dotted border-line text-[13px]"
        >
          <dt className="text-ink-soft">{k}</dt>
          <dd className="text-navy m-0 font-medium">{v}</dd>
        </div>
      ))}
    </dl>
  );
}

function Accordion({
  items,
  open,
  onToggle,
}: {
  items: ReadonlyArray<{ id: string; title: string; body: React.ReactNode }>;
  open: string | null;
  onToggle: (id: string) => void;
}) {
  return (
    <div className="mt-6">
      {items.map((item) => {
        const isOpen = open === item.id;
        return (
          <div key={item.id} className="border-t border-line">
            <button
              type="button"
              onClick={() => onToggle(item.id)}
              aria-expanded={isOpen}
              className="w-full bg-transparent border-none py-4.5 flex justify-between items-center text-navy text-[14px] font-semibold tracking-[0.04em] cursor-pointer"
            >
              <span>{item.title}</span>
              <span
                className="text-lg inline-block transition-transform"
                style={{ transform: isOpen ? "rotate(45deg)" : "rotate(0)" }}
                aria-hidden
              >
                +
              </span>
            </button>
            {isOpen && <div className="pb-5">{item.body}</div>}
          </div>
        );
      })}
      <div className="border-t border-line" />
    </div>
  );
}
