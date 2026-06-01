import type { ArtisanImage } from "#/lib/loaders";
import { PhotoProvider, PhotoView } from "react-photo-view";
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

        <PhotoProvider maskOpacity={0.85}>
          <div className="grid grid-cols-3 gap-4 max-lg:grid-cols-2 max-md:grid-cols-1">
            {bento.map((img, i) => (
              <GalleryTile key={img.id} img={img} className={BENTO_CELLS[i]} />
            ))}
          </div>

          {overflow.length > 0 && (
            <div className="mt-4 grid grid-cols-3 gap-4 max-lg:grid-cols-2 max-md:grid-cols-1">
              {overflow.map((img) => (
                <GalleryTile key={img.id} img={img} className="aspect-square" />
              ))}
            </div>
          )}
        </PhotoProvider>
      </div>
    </section>
  );
}

function GalleryTile({
  img,
  className,
}: {
  img: ArtisanImage;
  className?: string;
}) {
  return (
    <PhotoView
      src={img.src}
      width={img.width}
      height={img.height}
      overlay={img.caption ? <LightboxCaption text={img.caption} /> : undefined}
    >
      <button
        type="button"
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
    </PhotoView>
  );
}

/** Caption rendered over the image inside the react-photo-view viewer. */
export function LightboxCaption({ text }: { text: string }) {
  return (
    <div className="pointer-events-none absolute inset-x-0 bottom-0 flex justify-center px-6 pb-8">
      <span className="max-w-[60ch] text-center font-mono text-[12px] tracking-[0.08em] text-cream/80">
        {text}
      </span>
    </div>
  );
}
