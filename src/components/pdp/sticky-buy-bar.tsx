import { Button } from "#/components/ui/button";
import type { ProductImage } from "#/lib/loaders";

export function StickyBuyBar({
  visible,
  name,
  variantSummary,
  price,
  image,
  onAdd,
}: {
  visible: boolean;
  name: string;
  variantSummary: string;
  price: string;
  image: ProductImage | null;
  onAdd: () => void;
}) {
  if (!visible) return null;
  return (
    <div className="fixed bottom-0 left-0 right-0 z-40 bg-paper/95 backdrop-blur border-t border-line py-3.5 px-14 max-lg:px-6 max-sm:px-4 max-sm:py-2.5 slide-up">
      <div className="max-w-[1440px] mx-auto grid grid-cols-[56px_1fr_auto] gap-5 items-center max-sm:grid-cols-[1fr_auto] max-sm:gap-3">
        <div className="size-14 relative bg-cream-warm overflow-hidden max-sm:hidden">
          {image && (
            <img
              src={image.src}
              alt={image.alt}
              className="h-full w-full object-cover"
            />
          )}
        </div>
        <div className="min-w-0">
          <div className="font-display text-[18px] text-navy leading-tight truncate max-sm:text-[15px]">
            {name}
          </div>
          <div className="text-[11px] text-ink-soft mt-0.5 truncate max-sm:hidden">
            {variantSummary}
          </div>
        </div>
        <div className="flex gap-4 items-center max-sm:gap-2">
          <span className="font-display text-[22px] text-navy max-sm:hidden">
            {price}
          </span>
          <Button
            variant="primary"
            onClick={onAdd}
            className="max-sm:px-4 max-sm:py-3 max-sm:text-[11px]"
          >
            Add to Cart
          </Button>
        </div>
      </div>
    </div>
  );
}
