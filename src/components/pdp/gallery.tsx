import * as React from "react";
import { cn } from "#/lib/utils";
import type { ProductImage } from "#/lib/loaders";

const PDP_MAIN_SIZES = "(max-width: 1024px) 100vw, 720px";

function imageBackgroundStyle(img: ProductImage): React.CSSProperties {
  return {
    backgroundImage: img.blurDataUri ? `url(${img.blurDataUri})` : undefined,
    backgroundColor: img.dominantColorHex ?? undefined,
    backgroundSize: "cover",
  };
}

export function PdpGallery({
  images,
  activeIndex,
  onSelect,
  editionLabel,
}: {
  images: readonly ProductImage[];
  activeIndex: number;
  onSelect: (i: number) => void;
  editionLabel?: string;
}) {
  const [zoom, setZoom] = React.useState<{ x: number; y: number } | null>(null);
  const mainRef = React.useRef<HTMLDivElement>(null);

  if (images.length === 0) {
    return (
      <div className="grid grid-cols-[64px_1fr] gap-4 max-sm:grid-cols-1">
        <div className="h-[640px] max-sm:hidden" />
        <div
          className="aspect-[4/5] w-full bg-cream-warm"
          role="img"
          aria-label="Product image coming soon"
        />
      </div>
    );
  }

  const active = images[activeIndex] ?? images[0];

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const r = mainRef.current?.getBoundingClientRect();
    if (!r) return;
    const x = ((e.clientX - r.left) / r.width) * 100;
    const y = ((e.clientY - r.top) / r.height) * 100;
    setZoom({ x, y });
  };

  return (
    <div className="grid grid-cols-[64px_1fr] gap-4 max-sm:flex max-sm:flex-col max-sm:gap-2.5">
      <div className="flex flex-col gap-2.5 max-sm:flex-row max-sm:overflow-x-auto max-sm:order-2 max-sm:gap-2 no-scrollbar">
        {images.map((img, i) => (
          <button
            key={img.id}
            type="button"
            onClick={() => onSelect(i)}
            aria-label={`View ${img.alt}`}
            className="size-16 p-0 border-none bg-transparent cursor-pointer relative shrink-0 max-sm:size-14"
          >
            <div
              className={cn(
                "absolute inset-0 transition-opacity",
                activeIndex === i ? "opacity-100" : "opacity-55 hover:opacity-80",
              )}
              style={imageBackgroundStyle(img)}
            >
              <img
                src={img.src}
                width={64}
                height={64}
                alt=""
                loading="lazy"
                decoding="async"
                className="h-full w-full object-cover"
              />
            </div>
            <div
              aria-hidden
              className={cn(
                "absolute inset-0 border",
                activeIndex === i ? "border-navy" : "border-transparent",
              )}
            />
          </button>
        ))}
      </div>

      <div
        ref={mainRef}
        onMouseMove={handleMouseMove}
        onMouseLeave={() => setZoom(null)}
        className={cn(
          "relative aspect-[4/5] overflow-hidden bg-cream-warm",
          zoom ? "cursor-zoom-in" : "cursor-default",
        )}
      >
        <div
          className="absolute inset-0"
          style={{
            transform: zoom ? "scale(1.6)" : "scale(1)",
            transformOrigin: zoom
              ? `${zoom.x}% ${zoom.y}%`
              : "center",
            transition: zoom ? "transform 40ms linear" : "transform 250ms ease",
            ...imageBackgroundStyle(active),
          }}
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

        {editionLabel && (
          <div className="absolute top-4 left-4 bg-paper/95 px-3 py-1.5 text-[10px] tracking-[0.16em] uppercase font-bold text-navy">
            {editionLabel}
          </div>
        )}

        <div className="absolute bottom-4 right-4 bg-paper/95 px-2.5 py-1.5 text-[11px] text-navy font-mono">
          {String(activeIndex + 1).padStart(2, "0")} /{" "}
          {String(images.length).padStart(2, "0")}
        </div>

        {!zoom && (
          <div className="absolute bottom-4 left-4 inline-flex items-center gap-1.5 bg-paper/95 px-3 py-1.5 text-[10px] tracking-[0.12em] uppercase font-semibold text-ink-soft">
            <span className="text-sm" aria-hidden>
              ⤢
            </span>{" "}
            Hover to zoom
          </div>
        )}
      </div>
    </div>
  );
}
