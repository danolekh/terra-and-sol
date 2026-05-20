import type { ArtisanImage } from "#/lib/loaders";
import { AzulejoTileBackground } from "#/components/ui/azulejo-strip";

export interface ArtisanStudioProps {
  studioName: string | null;
  studioBlurb: string | null;
  studioAddress: string | null;
  studioEstablishedYear: number | null;
  studio: ArtisanImage | null;
}

export function ArtisanStudio({
  studioName,
  studioBlurb,
  studioAddress,
  studioEstablishedYear,
  studio,
}: ArtisanStudioProps) {
  if (!studioName && !studio) return null;

  return (
    <section className="bg-navy text-cream">
      <div className="mx-auto max-w-[1440px] px-14 grid grid-cols-[1.2fr_1fr] gap-16 items-center py-20 max-lg:grid-cols-1 max-lg:gap-10 max-md:px-6 max-md:py-14">
        <div className="relative aspect-[5/4] overflow-hidden">
          {studio ? (
            <img
              src={studio.src}
              srcSet={studio.srcSet || undefined}
              sizes="(max-width: 1024px) 100vw, 720px"
              width={studio.width}
              height={studio.height}
              alt={studio.alt || (studioName ? `${studioName} studio` : "Studio")}
              loading="lazy"
              decoding="async"
              style={{
                backgroundImage: studio.blurDataUri
                  ? `url(${studio.blurDataUri})`
                  : undefined,
                backgroundColor: studio.dominantColorHex ?? undefined,
                backgroundSize: "cover",
              }}
              className="h-full w-full object-cover"
            />
          ) : (
            <>
              <div className="absolute inset-0 bg-navy-deep" />
              <AzulejoTileBackground opacity={0.18} size={120} />
            </>
          )}
        </div>
        <div>
          <div className="eyebrow text-gold-soft mb-4">The Studio</div>
          {studioName && (
            <h2 className="font-display text-cream text-[44px] leading-[1.05] mb-5 tracking-[-0.015em] max-md:text-3xl">
              {studioName}
            </h2>
          )}
          {studioBlurb && (
            <p className="text-[15px] leading-relaxed text-cream/85 mb-5 max-w-[460px]">
              {studioBlurb}
            </p>
          )}
          {studioEstablishedYear && (
            <div className="text-[12px] text-cream/70 tracking-[0.06em] uppercase mb-2">
              Est. {studioEstablishedYear}
            </div>
          )}
          {studioAddress && (
            <div className="text-[13px] text-cream/85 leading-relaxed">
              {studioAddress}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
