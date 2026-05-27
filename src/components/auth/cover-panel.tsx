import { AZULEJO_TILE_URL } from "#/components/ui/azulejo-strip";
import { SiteImage, hasSiteImage } from "#/components/ui/site-image";

export type CoverCopy = {
  coverTag: string;
  quote: string;
  quoteAttr: string;
};

// Dark navy aside that fills its grid cell on desktop. Hidden under md;
// the form panel stretches to the full width on mobile so the layout
// doesn't get stranded.
export function CoverPanel({ copy }: { copy: CoverCopy }) {
  return (
    <aside className="relative hidden min-h-[600px] overflow-hidden bg-navy md:block">
      {/* Tile-pattern fill at low opacity so the navy still reads as the
          dominant ground but the cover gets some texture. */}
      <div
        aria-hidden
        className="absolute inset-0"
        style={{
          backgroundImage: AZULEJO_TILE_URL,
          backgroundSize: "180px 180px",
          backgroundRepeat: "repeat",
          opacity: 0.18,
        }}
      />

      {/* Editorial cover photo (over the tile fill, under the labels/quote).
          Falls back to the tile texture until the image is generated. */}
      <SiteImage
        slot="auth-cover"
        sizes="(max-width: 768px) 0px, 45vw"
        className="absolute inset-0 z-[1] h-full w-full object-cover"
      />

      {/* Vertical tile strip along the inner edge to echo the design. */}
      <div
        aria-hidden
        className="absolute inset-y-0 right-0 z-[2] w-6"
        style={{
          backgroundImage: AZULEJO_TILE_URL,
          backgroundSize: "96px 96px",
          backgroundRepeat: "repeat",
          opacity: 0.85,
        }}
      />

      {/* Top label */}
      <div className="absolute left-7 top-7 z-[3] inline-flex items-center gap-2.5 font-mono text-[10.5px] uppercase tracking-[0.18em] text-gold-soft">
        <span aria-hidden className="block h-px w-7 bg-gold-soft/60" />
        <span>◆ &nbsp;Azulejo · Members</span>
      </div>

      {/* Cover label centered low — placeholder shown only until a real image lands */}
      {!hasSiteImage("auth-cover") && (
        <div className="absolute inset-x-0 top-1/2 z-[2] -translate-y-1/2 text-center font-mono text-[10.5px] uppercase tracking-[0.18em] text-cream/40">
          {copy.coverTag}
        </div>
      )}

      {/* Quote overlay */}
      <div
        className="absolute inset-x-0 bottom-0 right-6 z-[3] px-12 pb-16 pt-12 text-cream"
        style={{
          background:
            "linear-gradient(180deg, transparent, rgba(10, 31, 54, 0.88) 60%)",
        }}
      >
        <blockquote className="m-0 max-w-[480px] font-display text-[30px] font-normal italic leading-[1.3] tracking-[-0.01em] text-cream text-balance">
          {copy.quote}
        </blockquote>
        <div className="mt-4 font-mono text-[11px] uppercase tracking-[0.16em] text-gold-soft">
          — {copy.quoteAttr}
        </div>
      </div>
    </aside>
  );
}
