import * as React from "react";
import useEmblaCarousel from "embla-carousel-react";
import { PhotoProvider, PhotoView } from "react-photo-view";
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
  onActiveIndexChange,
}: {
  images: readonly ProductImage[];
  /** Reports the carousel's active slide so callers (e.g. the sticky buy
   * bar) can mirror the image the shopper is currently viewing. */
  onActiveIndexChange?: (index: number) => void;
}) {
  const [selectedIndex, setSelectedIndex] = React.useState(0);

  const changeRef = React.useRef(onActiveIndexChange);
  changeRef.current = onActiveIndexChange;
  React.useEffect(() => {
    changeRef.current?.(selectedIndex);
  }, [selectedIndex]);
  const [emblaMainRef, emblaMainApi] = useEmblaCarousel({ loop: true });
  const [emblaThumbsRef, emblaThumbsApi] = useEmblaCarousel({
    containScroll: "keepSnaps",
    dragFree: true,
  });

  const onThumbClick = React.useCallback(
    (index: number) => emblaMainApi?.scrollTo(index),
    [emblaMainApi],
  );

  const onSelect = React.useCallback(() => {
    if (!emblaMainApi || !emblaThumbsApi) return;
    const index = emblaMainApi.selectedScrollSnap();
    setSelectedIndex(index);
    emblaThumbsApi.scrollTo(index);
  }, [emblaMainApi, emblaThumbsApi]);

  React.useEffect(() => {
    if (!emblaMainApi) return;
    onSelect();
    emblaMainApi.on("select", onSelect).on("reInit", onSelect);
    return () => {
      emblaMainApi.off("select", onSelect).off("reInit", onSelect);
    };
  }, [emblaMainApi, onSelect]);

  // Reset to the first image whenever the filtered set changes (e.g. the
  // shopper switches color and a different image set becomes visible).
  const firstId = images[0]?.id;
  React.useEffect(() => {
    if (!emblaMainApi) return;
    emblaMainApi.scrollTo(0, true);
    setSelectedIndex(0);
  }, [emblaMainApi, firstId, images.length]);

  if (images.length === 0) {
    return (
      <div className="flex flex-col gap-3">
        <div
          className="aspect-[4/5] w-full bg-cream-warm"
          role="img"
          aria-label="Product image coming soon"
        />
      </div>
    );
  }

  return (
    <PhotoProvider maskOpacity={0.85}>
      <div className="flex flex-col gap-3">
        {/* Main image — swipeable, looping carousel. Click to open fullscreen. */}
        <div className="overflow-hidden" ref={emblaMainRef}>
          <div className="flex">
            {images.map((img, i) => (
              <div key={img.id} className="relative min-w-0 flex-[0_0_100%]">
                <PhotoView src={img.src} width={img.width} height={img.height}>
                  <div
                    className="relative aspect-[4/5] cursor-zoom-in overflow-hidden bg-cream-warm"
                    style={imageBackgroundStyle(img)}
                  >
                    <img
                      src={img.src}
                      srcSet={img.srcSet || undefined}
                      sizes={img.srcSet ? PDP_MAIN_SIZES : undefined}
                      width={img.width}
                      height={img.height}
                      alt={img.alt}
                      loading={i === 0 ? "eager" : "lazy"}
                      fetchPriority={i === 0 ? "high" : undefined}
                      decoding="async"
                      className="h-full w-full object-cover"
                    />
                  </div>
                </PhotoView>
              </div>
            ))}
          </div>
        </div>

        {/* Thumbnails — synced, draggable strip below the main image. */}
        {images.length > 1 && (
          <div className="overflow-hidden" ref={emblaThumbsRef}>
            <div className="flex gap-2.5 max-sm:gap-2">
              {images.map((img, i) => (
                <button
                  key={img.id}
                  type="button"
                  onClick={() => onThumbClick(i)}
                  aria-label={`View ${img.alt}`}
                  aria-current={selectedIndex === i}
                  className="size-16 p-0 border-none bg-transparent cursor-pointer relative shrink-0 max-sm:size-14"
                >
                  <div
                    className={cn(
                      "absolute inset-0 transition-opacity",
                      selectedIndex === i
                        ? "opacity-100"
                        : "opacity-55 hover:opacity-80",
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
                      selectedIndex === i
                        ? "border-navy"
                        : "border-transparent",
                    )}
                  />
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </PhotoProvider>
  );
}
