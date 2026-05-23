import * as React from "react";
import type { ArtisanImage } from "#/lib/loaders";
import { ImageLightbox } from "#/components/ui/image-lightbox";
import { cn } from "#/lib/utils";

// Bento layout for exactly 4 editorial gallery shots. If fewer arrive,
// only the matching cells render; extras (rare) tile back into a normal
// square grid below.
//
// Spec:
//   ┌──────────┬───┐
//   │    1     │ 2 │
//   ├───┬──────┴───┤
//   │ 3 │    4     │
//   └───┴──────────┘
const BENTO_CELLS = [
  "col-span-2 row-start-1 aspect-[16/9] max-lg:col-span-2 max-md:col-span-1 max-md:row-start-auto max-md:aspect-square",
  "col-span-1 row-start-1 aspect-square max-md:row-start-auto",
  "col-span-1 row-start-2 aspect-square max-md:row-start-auto",
  "col-span-2 row-start-2 aspect-[16/9] max-lg:col-span-1 max-lg:aspect-square max-md:col-span-1 max-md:row-start-auto max-md:aspect-square",
];

export function ArtisanGallery({ gallery }: { gallery: ArtisanImage[] }) {
  const [openIndex, setOpenIndex] = React.useState<number | null>(null);
  if (gallery.length === 0) return null;

  const bento = gallery.slice(0, 4);
  const overflow = gallery.slice(4);

  return (
    <section className="bg-cream-page py-20 max-md:py-14 border-t border-line">
      <div className="mx-auto max-w-[1440px] px-14 max-md:px-6">
        <div className="eyebrow mb-3">Gallery</div>
        <h2 className="font-display text-navy text-[36px] leading-tight mb-8 tracking-[-0.015em] max-md:text-3xl">
          From the atelier.
        </h2>

        <div className="grid grid-cols-3 gap-4 max-lg:grid-cols-2 max-md:grid-cols-1">
          {bento.map((img, i) => (
            <GalleryTile
              key={img.id}
              img={img}
              onClick={() => setOpenIndex(i)}
              className={BENTO_CELLS[i]}
            />
          ))}
        </div>

        {overflow.length > 0 && (
          <div className="mt-4 grid grid-cols-3 gap-4 max-lg:grid-cols-2 max-md:grid-cols-1">
            {overflow.map((img, i) => (
              <GalleryTile
                key={img.id}
                img={img}
                onClick={() => setOpenIndex(4 + i)}
                className="aspect-square"
              />
            ))}
          </div>
        )}
      </div>

      <ImageLightbox
        images={gallery}
        index={openIndex}
        onIndexChange={setOpenIndex}
      />
    </section>
  );
}

function GalleryTile({
  img,
  onClick,
  className,
}: {
  img: ArtisanImage;
  onClick: () => void;
  className?: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={img.alt || "Open image preview"}
      className={cn(
        "relative block overflow-hidden bg-cream-warm card-hover cursor-pointer border-0 p-0",
        className,
      )}
    >
      <img
        src={img.src}
        srcSet={img.srcSet || undefined}
        sizes="(max-width: 768px) 100vw, 50vw"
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
    </button>
  );
}
