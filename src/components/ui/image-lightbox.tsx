import * as React from "react";
import { Dialog } from "@base-ui/react/dialog";
import { ChevronLeft, ChevronRight, X } from "lucide-react";
import { cn } from "#/lib/utils";

export type LightboxImage = {
  src: string;
  srcSet?: string | null;
  alt?: string;
  caption?: string | null;
  width?: number;
  height?: number;
  blurDataUri?: string | null;
  dominantColorHex?: string | null;
};

type Props = {
  images: readonly LightboxImage[];
  // null when closed; otherwise the index of the visible image.
  index: number | null;
  onIndexChange: (next: number | null) => void;
};

export function ImageLightbox({ images, index, onIndexChange }: Props) {
  const open = index !== null;
  const total = images.length;
  const current = open ? images[index] : undefined;

  const hasPrev = open && index! > 0;
  const hasNext = open && index! < total - 1;

  React.useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "ArrowLeft" && hasPrev) {
        e.preventDefault();
        onIndexChange(index! - 1);
      } else if (e.key === "ArrowRight" && hasNext) {
        e.preventDefault();
        onIndexChange(index! + 1);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, index, hasPrev, hasNext, onIndexChange]);

  return (
    <Dialog.Root open={open} onOpenChange={(o) => !o && onIndexChange(null)}>
      <Dialog.Portal>
        <Dialog.Backdrop
          className={[
            "fixed inset-0 z-[100] bg-navy/85 backdrop-blur-sm",
            "transition-opacity duration-200 ease-out",
            "data-[starting-style]:opacity-0",
            "data-[ending-style]:opacity-0",
          ].join(" ")}
        />
        <Dialog.Popup
          className={[
            "fixed inset-0 z-[101] flex flex-col items-center justify-center outline-none",
            "transition-opacity duration-200 ease-out",
            "data-[starting-style]:opacity-0",
            "data-[ending-style]:opacity-0",
          ].join(" ")}
        >
          <Dialog.Title className="sr-only">Image preview</Dialog.Title>

          <Dialog.Close
            aria-label="Close preview"
            className="absolute top-5 right-5 z-10 inline-flex size-11 cursor-pointer items-center justify-center border border-cream/30 bg-navy/40 text-cream backdrop-blur-sm transition-colors hover:bg-terra hover:border-terra"
          >
            <X className="size-5" />
          </Dialog.Close>

          {total > 1 && (
            <div className="absolute top-6 left-1/2 -translate-x-1/2 font-mono text-[11px] uppercase tracking-[0.16em] text-cream/70">
              {(index ?? 0) + 1} / {total}
            </div>
          )}

          {current && (
            <figure className="relative flex max-h-[92vh] max-w-[92vw] flex-col items-center gap-4">
              <img
                src={current.src}
                srcSet={current.srcSet || undefined}
                sizes="92vw"
                width={current.width}
                height={current.height}
                alt={current.alt ?? ""}
                decoding="async"
                style={{
                  backgroundImage: current.blurDataUri
                    ? `url(${current.blurDataUri})`
                    : undefined,
                  backgroundColor: current.dominantColorHex ?? undefined,
                  backgroundSize: "cover",
                }}
                className="max-h-[86vh] max-w-[92vw] object-contain"
              />
              {current.caption && (
                <figcaption className="max-w-[60ch] text-center font-mono text-[12px] tracking-[0.08em] text-cream/70">
                  {current.caption}
                </figcaption>
              )}
            </figure>
          )}

          {total > 1 && (
            <>
              <NavButton
                side="left"
                disabled={!hasPrev}
                onClick={() => hasPrev && onIndexChange(index! - 1)}
                label="Previous image"
              >
                <ChevronLeft className="size-6" />
              </NavButton>
              <NavButton
                side="right"
                disabled={!hasNext}
                onClick={() => hasNext && onIndexChange(index! + 1)}
                label="Next image"
              >
                <ChevronRight className="size-6" />
              </NavButton>
            </>
          )}
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

function NavButton({
  side,
  disabled,
  onClick,
  label,
  children,
}: {
  side: "left" | "right";
  disabled: boolean;
  onClick: () => void;
  label: string;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      disabled={disabled}
      className={cn(
        "absolute top-1/2 -translate-y-1/2 inline-flex size-12 items-center justify-center border border-cream/30 bg-navy/40 text-cream backdrop-blur-sm transition-colors",
        "hover:bg-terra hover:border-terra disabled:opacity-30 disabled:cursor-not-allowed disabled:hover:bg-navy/40 disabled:hover:border-cream/30",
        !disabled && "cursor-pointer",
        side === "left" ? "left-5 max-md:left-2" : "right-5 max-md:right-2",
      )}
    >
      {children}
    </button>
  );
}
