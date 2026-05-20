import type { ArtisanImage } from "#/lib/loaders";

// Simple 3-column grid for now; a lightbox can come later. Clicking an
// image opens the asset URL in a new tab.
export function ArtisanGallery({ gallery }: { gallery: ArtisanImage[] }) {
  if (gallery.length === 0) return null;

  return (
    <section className="bg-cream-page py-20 max-md:py-14 border-t border-line">
      <div className="mx-auto max-w-[1440px] px-14 max-md:px-6">
        <div className="eyebrow mb-3">Gallery</div>
        <h2 className="font-display text-navy text-[36px] leading-tight mb-8 tracking-[-0.015em] max-md:text-3xl">
          From the atelier.
        </h2>
        <div className="grid grid-cols-3 gap-4 max-lg:grid-cols-2 max-md:grid-cols-1">
          {gallery.map((img) => (
            <a
              key={img.id}
              href={img.src}
              target="_blank"
              rel="noreferrer"
              className="block relative aspect-square overflow-hidden bg-cream-warm card-hover"
            >
              <img
                src={img.src}
                srcSet={img.srcSet || undefined}
                sizes="(max-width: 768px) 100vw, 33vw"
                width={img.width}
                height={img.height}
                alt={img.alt}
                loading="lazy"
                decoding="async"
                style={{
                  backgroundImage: img.blurDataUri
                    ? `url(${img.blurDataUri})`
                    : undefined,
                  backgroundColor: img.dominantColorHex ?? undefined,
                  backgroundSize: "cover",
                }}
                className="h-full w-full object-cover"
              />
            </a>
          ))}
        </div>
      </div>
    </section>
  );
}
