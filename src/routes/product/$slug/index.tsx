import * as React from 'react'
import { createFileRoute, Link, notFound } from '@tanstack/react-router'
import useEmblaCarousel from 'embla-carousel-react'
import {
  Heart,
  Minus,
  Plus,
  Check,
  Hand,
  Award,
  Leaf,
} from 'lucide-react'
import { Header } from '#/components/header'
import { Button } from '#/components/ui/button'
import { cn } from '#/lib/utils'
import { getProductData, type ProductImage } from '#/lib/loaders'
import {
  attrsToRecord,
  countMatching,
  matchesAll,
  matchingAndSortedImages,
  normalizeAttrValue,
  pickImage,
  variantAttrValue,
} from '#/lib/variant-match'
import { preloadImage } from '#/lib/preload'
import { pdpSearchSchema } from '#/lib/validations/product'
import {
  VariantAttributesControls,
  SELECTABLE_ATTRIBUTES,
  type SelectableAttribute,
} from './-variant-attributes-controls'

const PDP_MAIN_SIZES = "(max-width: 1024px) 100vw, 720px"

export const Route = createFileRoute('/product/$slug/')({
  validateSearch: pdpSearchSchema,
  loader: async ({ params }) => {
    const product = await getProductData({ data: { slug: params.slug } });

    if (!product) throw notFound();

    return product
  },
  head: ({ loaderData }) => {
    if (!loaderData) return {};
    const main = pickImage(
      loaderData.images,
      "hero",
      attrsToRecord(loaderData.frontVariant.attributes),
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
})

const PRODUCT = {
  description:
    'Each bowl is shaped and painted by hand in Southern Portugal, where generations of artisans keep the rhythm of the land alive in their craft. Subtle variations in brushwork and glaze make every piece beautifully one of a kind.',
  accordions: [
    { title: 'Materials & Care', body: 'Stoneware. Dishwasher and microwave safe. Hand-wash recommended for hand-painted detail longevity.' },
    { title: 'Shipping & Returns', body: 'Ships in 3–5 business days. Complimentary 30-day returns on unused items.' },
    { title: "The Artisan's Story", body: 'Crafted by a fourth-generation pottery family in Alentejo, where the kiln has been firing since 1923.' },
    { title: 'Dimensions', body: '26 cm diameter × 11 cm height. Approximately 1.1 kg.' },
    { title: 'Sustainability Promise', body: 'Locally sourced clay, kiln-fired with renewable energy, and zero plastic packaging.' },
  ],
}

function PdpPage() {
  const product = Route.useLoaderData();
  const search = Route.useSearch();
  const navigate = Route.useNavigate();

  const selectableNames = React.useMemo<SelectableAttribute[]>(
    () =>
      SELECTABLE_ATTRIBUTES.filter((name) =>
        product.frontVariant.attributes.some((a) => a.attributeName === name),
      ),
    [product.frontVariant.attributes],
  )

  const selectedAttributes = React.useMemo((): Record<string, string> => {
    return selectableNames.reduce<Record<string, string>>((acc, name) => {
      const front = product.frontVariant.attributes.find(attr => attr.attributeName === name)!;
      acc[name] = search[name] ?? normalizeAttrValue(front);
      return acc;
    }, {})
  }, [search, product.frontVariant.attributes, selectableNames])

  const attributeNamesToOptions = React.useMemo(() => {
    const result: Record<string, { value: string; state: 'available' | 'cross-compatible' }[]> = {};

    for (const name of selectableNames) {
      const seen = new Set<string>();
      const values: string[] = [];
      for (const variant of product.variants) {
        const v = variantAttrValue(variant, name);
        if (v !== undefined && !seen.has(v)) {
          seen.add(v);
          values.push(v);
        }
      }
      result[name] = values.map((value) => {
        const simulated = { ...selectedAttributes, [name]: value };
        const available = product.variants.some((v) => matchesAll(v, simulated));
        return { value, state: available ? 'available' as const : 'cross-compatible' as const };
      })
    }
    return result;
  }, [selectedAttributes, product.variants, selectableNames])

  const selectedVariant = React.useMemo(() => {
    return product.variants.find((v) => matchesAll(v, selectedAttributes)) ?? product.frontVariant;
  }, [selectedAttributes, product.variants, product.frontVariant])

  const selectAttribute = (name: SelectableAttribute, value: string) => {
    const next = { ...selectedAttributes, [name]: value }

    if (product.variants.some((v) => matchesAll(v, next))) {
      navigate({ search: next, replace: true, resetScroll: false })
      return
    }
    const candidates = product.variants.filter((v) => variantAttrValue(v, name) === value)
    if (candidates.length === 0) return
    let best = candidates[0]
    let bestScore = -1
    for (const v of candidates) {
      const s = countMatching(v, selectedAttributes, name)
      if (s > bestScore) {
        bestScore = s
        best = v
      }
    }
    const resolved: Record<string, string> = {}
    for (const a of best.attributes) {
      if ((SELECTABLE_ATTRIBUTES as readonly string[]).includes(a.attributeName)) {
        resolved[a.attributeName] = normalizeAttrValue(a)
      }
    }
    navigate({ search: resolved, replace: true, resetScroll: false })
  }

  const visibleImages = React.useMemo(
    () => matchingAndSortedImages(product.images, selectedAttributes),
    [product.images, selectedAttributes],
  )

  const [activeImage, setActiveImage] = React.useState(0)
  const [quantity, setQuantity] = React.useState(1)

  const firstVisibleId = visibleImages[0]?.id
  React.useEffect(() => {
    setActiveImage(0)
  }, [visibleImages.length, firstVisibleId])

  // Hover prefetch: pre-warm the image the variant pill would swap us to.
  const handleHoverValue = React.useCallback(
    (name: SelectableAttribute, value: string) => {
      if (selectedAttributes[name] === value) return
      const next = { ...selectedAttributes, [name]: value }
      const target = pickImage(product.images, "hero", next)
      if (target?.srcSet) {
        preloadImage(target.srcSet, PDP_MAIN_SIZES)
      }
    },
    [product.images, selectedAttributes],
  )

  return (
    <main className="relative min-h-screen bg-white">
      <Header />
      <div className="mx-auto max-w-7xl px-4 pt-32 pb-16">

        <section className="mt-6 grid grid-cols-12 gap-12">
          <div className="col-span-7">
            <ImageGallery
              images={visibleImages}
              activeIndex={activeImage}
              onSelect={setActiveImage}
            />
          </div>

          <div className="col-span-5 flex flex-col gap-6">
            <Breadcrumbs productName={product.name} category={product.category} />
            <div>
              <p className="text-xs uppercase tracking-widest text-terracotta">
                {product.category.name}
              </p>
              <h1 className="mt-2 font-cormorant text-5xl leading-tight text-foreground">
                {product.name}
              </h1>
              <div className="mt-3 flex items-center gap-4">
                <span className="text-xl text-terracotta">{selectedVariant.price}</span>
                <span className="text-xs uppercase tracking-widest text-muted-foreground">
                  SKU {selectedVariant.sku}
                </span>
              </div>
            </div>

            <p className="text-sm leading-relaxed text-muted-foreground">
              {PRODUCT.description}
            </p>

            <Divider />

            {
              selectableNames.map((name) => (
                <VariantAttributesControls
                  key={name}
                  attributeName={name}
                  options={attributeNamesToOptions[name]}
                  onChange={(value) => selectAttribute(name, value)}
                  onHoverValue={(value) => handleHoverValue(name, value)}
                  value={selectedAttributes[name]}
                />
              ))
            }

            <StockIndicator />

            <QuantityAndAddToCart quantity={quantity} onQuantityChange={setQuantity} />

            <WishlistLink />

            <Accordions items={PRODUCT.accordions} />

            <TrustBadges />
          </div>
        </section>
      </div>
    </main>
  )
}

function Breadcrumbs({
  productName,
  category,
}: {
  productName: string
  category: { name: string; slug: string }
}) {
  return (
    <nav className="flex items-center gap-2 text-xs uppercase tracking-widest text-muted-foreground">
      <Link to="/" className="hover:text-foreground">
        Shop
      </Link>
      <span>/</span>
      <Link
        to="/collection/$slug"
        params={{ slug: category.slug }}
        search={{ sort: 'featured' }}
        className="hover:text-foreground"
      >
        {category.name}
      </Link>
      <span>/</span>
      <span className="text-foreground">{productName}</span>
    </nav>
  )
}

function imageBackgroundStyle(img: ProductImage): React.CSSProperties {
  return {
    backgroundImage: img.blurDataUri ? `url(${img.blurDataUri})` : undefined,
    backgroundColor: img.dominantColorHex ?? undefined,
    backgroundSize: 'cover',
  }
}

function ImageGallery({
  images,
  activeIndex,
  onSelect,
}: {
  images: readonly ProductImage[]
  activeIndex: number
  onSelect: (index: number) => void
}) {
  const [thumbsRef, thumbsApi] = useEmblaCarousel({
    axis: 'y',
    containScroll: 'keepSnaps',
    dragFree: true,
  })

  const handleThumbClick = (index: number) => {
    onSelect(index)
    thumbsApi?.scrollTo(index)
  }

  if (images.length === 0) {
    return (
      <div className="grid grid-cols-[80px_1fr] gap-4">
        <div className="h-[640px]" />
        <div
          className="aspect-[4/5] w-full rounded-2xl bg-gradient-to-br from-stone-100 to-stone-300"
          role="img"
          aria-label="Product image coming soon"
        />
      </div>
    )
  }

  const active = images[activeIndex] ?? images[0]

  return (
    <div className="grid grid-cols-[80px_1fr] gap-4">
      <div className="overflow-hidden h-160" ref={thumbsRef}>
        <div className="flex flex-col items-center p-2 gap-3">
          {images.map((img, i) => (
            <button
              key={img.id}
              type="button"
              onClick={() => handleThumbClick(i)}
              aria-label={`View ${img.alt}`}
              className={cn(
                'aspect-square w-16 overflow-hidden rounded-lg transition-all',
                activeIndex === i
                  ? 'ring-2 ring-foreground ring-offset-2'
                  : 'opacity-80 hover:opacity-100',
              )}
              style={imageBackgroundStyle(img)}
            >
              <img
                src={img.src}
                width={64}
                height={64}
                alt={img.alt}
                loading="lazy"
                decoding="async"
                className="h-full w-full object-cover"
              />
            </button>
          ))}
        </div>
      </div>
      <div
        className="aspect-4/5 w-full overflow-hidden rounded-2xl"
        style={imageBackgroundStyle(active)}
      >
        <img
          src={active.src}
          srcSet={active.srcSet || undefined}
          sizes={active.srcSet ? PDP_MAIN_SIZES : undefined}
          width={active.width}
          height={active.height}
          alt={active.alt}
          loading="eager"
          fetchPriority="high"
          decoding="async"
          className="h-full w-full object-cover"
        />
      </div>
    </div>
  )
}

function StockIndicator() {
  return (
    <div className="flex items-center gap-2 text-sm text-foreground/80">
      <Check className="size-4 text-emerald-700" />
      <span>In stock and ready to ship</span>
    </div>
  )
}

function QuantityAndAddToCart({
  quantity,
  onQuantityChange,
}: {
  quantity: number
  onQuantityChange: (q: number) => void
}) {
  return (
    <div className="flex items-stretch gap-3">
      <div className="flex items-center gap-1 rounded-lg border border-border px-2">
        <Button
          variant="ghost"
          size="icon-sm"
          onClick={() => onQuantityChange(Math.max(1, quantity - 1))}
          aria-label="Decrease quantity"
        >
          <Minus />
        </Button>
        <span className="min-w-6 text-center text-sm tabular-nums">
          {quantity}
        </span>
        <Button
          variant="ghost"
          size="icon-sm"
          onClick={() => onQuantityChange(quantity + 1)}
          aria-label="Increase quantity"
        >
          <Plus />
        </Button>
      </div>
      <Button variant="action" size="action" className="flex-1">
        Add to Cart
      </Button>
    </div>
  )
}

function WishlistLink() {
  return (
    <button
      type="button"
      className="inline-flex items-center gap-2 self-start text-sm text-foreground/70 hover:text-foreground"
    >
      <Heart className="size-4" />
      <span>Add to Wishlist</span>
    </button>
  )
}

function Accordions({ items }: { items: typeof PRODUCT.accordions }) {
  return (
    <div className="border-t border-border">
      {items.map((item) => (
        <details
          key={item.title}
          className="group border-b border-border py-4"
        >
          <summary className="flex cursor-pointer list-none items-center justify-between text-sm text-foreground">
            <span>{item.title}</span>
            <Plus className="size-4 transition-transform group-open:hidden" />
            <Minus className="hidden size-4 group-open:block" />
          </summary>
          <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
            {item.body}
          </p>
        </details>
      ))}
    </div>
  )
}

function TrustBadges() {
  const badges = [
    { icon: Hand, label: 'Handmade' },
    { icon: Award, label: 'Heritage Craft' },
    { icon: Leaf, label: 'Sustainable Materials' },
  ]
  return (
    <div className="grid grid-cols-3 gap-4 pt-6">
      {badges.map(({ icon: Icon, label }) => (
        <div
          key={label}
          className="flex flex-col items-center gap-2 text-center"
        >
          <Icon className="size-6 text-foreground/60" />
          <span className="text-xs uppercase tracking-widest text-muted-foreground">
            {label}
          </span>
        </div>
      ))}
    </div>
  )
}

function Divider() {
  return <div className="h-px w-full bg-border" />
}
