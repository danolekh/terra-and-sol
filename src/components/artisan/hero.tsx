import type { ArtisanImage } from "#/lib/loaders";

export interface ArtisanHeroProps {
  name: string;
  craft: string;
  city: string | null;
  countryName: string;
  workingSinceYear: number;
  withTerraSolSince: string; // ISO date "2024-09-01"
  portrait: ArtisanImage | null;
}

export function ArtisanHero({
  name,
  craft,
  city,
  countryName,
  workingSinceYear,
  withTerraSolSince,
  portrait,
}: ArtisanHeroProps) {
  const joinedLabel = formatMonthYear(withTerraSolSince);
  return (
    <section className="mx-auto max-w-[1440px] px-14 pt-10 pb-16 max-md:px-6">
      <div className="grid grid-cols-[1fr_1.2fr] gap-14 items-center max-lg:grid-cols-1">
        <div className="relative aspect-[4/5] bg-cream-warm overflow-hidden">
          {portrait ? (
            <img
              src={portrait.src}
              srcSet={portrait.srcSet || undefined}
              sizes="(max-width: 1024px) 100vw, 640px"
              width={portrait.width}
              height={portrait.height}
              alt={portrait.alt || `Portrait of ${name}`}
              loading="eager"
              decoding="async"
              style={{
                backgroundImage: portrait.blurDataUri
                  ? `url(${portrait.blurDataUri})`
                  : undefined,
                backgroundColor: portrait.dominantColorHex ?? undefined,
                backgroundSize: "cover",
              }}
              className="h-full w-full object-cover"
            />
          ) : (
            <div className="absolute inset-0 flex items-center justify-center text-[11px] tracking-[0.16em] uppercase text-ink-soft/70">
              Portrait · {name}
            </div>
          )}
        </div>
        <div>
          <div className="eyebrow mb-3">{craft}</div>
          <h1 className="font-display text-navy text-[64px] tracking-[-0.02em] leading-[1.02] mb-3 max-md:text-[40px]">
            {name}
          </h1>
          {(city || countryName) && (
            <p className="font-display italic text-[19px] text-ink-soft mb-7">
              {[city, countryName].filter(Boolean).join(", ")}
            </p>
          )}
          <div className="grid grid-cols-2 gap-6 max-w-[440px] max-md:grid-cols-1">
            <Stat label="Working since" value={String(workingSinceYear)} />
            <Stat label="With Terra & Sol" value={joinedLabel} />
          </div>
        </div>
      </div>
    </section>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="border-t border-line pt-3">
      <div className="eyebrow mb-1.5">{label}</div>
      <div className="font-display text-[28px] text-navy leading-tight">
        {value}
      </div>
    </div>
  );
}

function formatMonthYear(iso: string): string {
  // "2024-09-01" → "Sep 2024"
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString("en-US", { month: "short", year: "numeric" });
}
