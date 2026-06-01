import type { ArtisanImage } from "#/lib/loaders";
import { PhotoProvider, PhotoView } from "react-photo-view";
import { LightboxCaption } from "./gallery";

export function ArtisanProcess({ process }: { process: ArtisanImage[] }) {
  if (process.length === 0) return null;

  return (
    <section className="bg-paper py-20 max-md:py-14">
      <div className="mx-auto max-w-[1440px] px-14 max-md:px-6">
        <div className="eyebrow mb-3">The Process</div>
        <h2 className="font-display text-navy text-[36px] leading-tight mb-8 tracking-[-0.015em] max-md:text-3xl">
          How the work is made.
        </h2>
        <PhotoProvider maskOpacity={0.85}>
          <div className="grid grid-cols-3 gap-6 max-lg:grid-cols-2 max-md:grid-cols-1">
            {process.map((img) => (
              <figure key={img.id} className="m-0">
                <PhotoView
                  src={img.src}
                  width={img.width}
                  height={img.height}
                  overlay={
                    img.caption ? (
                      <LightboxCaption text={img.caption} />
                    ) : undefined
                  }
                >
                  <button
                    type="button"
                    aria-label={img.alt || "Open image preview"}
                    className="relative block aspect-[4/5] w-full overflow-hidden bg-cream-warm mb-3 cursor-pointer border-0 p-0 card-hover"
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
                  </button>
                </PhotoView>
                {img.caption && (
                  <figcaption className="text-[13px] text-ink-soft leading-relaxed">
                    {img.caption}
                  </figcaption>
                )}
              </figure>
            ))}
          </div>
        </PhotoProvider>
      </div>
    </section>
  );
}
