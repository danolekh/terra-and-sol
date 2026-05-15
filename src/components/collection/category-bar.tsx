import { SlidersHorizontal, ChevronDown } from "lucide-react";
import { Select } from "@base-ui/react/select";
import { Button } from "#/components/ui/button";
import { cn } from "@/lib/utils";
import { Separator } from "@base-ui/react/separator";
import type { CollectionPageSortValue } from "#/lib/validations/collection";

export interface CategoryBarProps {
  activeCategory: string;
  onCategoryChange: (category: string) => void;
  sort: CollectionPageSortValue;
  onSortChange: (sort: CollectionPageSortValue) => void;
}

const CATEGORIES = [{
  title: "All Pieces",
  slug: "all",
}, {
  title: "Bowls",
  slug: "bowls",
}, {
  title: "Plates",
  slug: "plates",
}, {
  title: "Vases",
  slug: "vases",
}, {
  title: "Mugs",
  slug: "mugs",
},
{ title: "Hand-Painted", slug: "hand-painted" },
{ title: "Terracotta", slug: "terracotta" },
{ title: "Whiteware", slug: "whiteware" },
];

const SORT_OPTIONS: { value: CollectionPageSortValue; label: string }[] = [
  { value: "featured", label: "Featured" },
  { value: "newest", label: "Newest" },
  { value: "price-asc", label: "Price: Low to High" },
  { value: "price-desc", label: "Price: High to Low" },
];

export function CategoryBar({
  activeCategory,
  onCategoryChange,
  sort,
  onSortChange,
}: CategoryBarProps) {
  const activeLabel =
    SORT_OPTIONS.find((o) => o.value === sort)?.label ?? "Featured";

  return (
    <div className="sticky top-0 z-10 bg-white">
      <div className="mx-auto flex max-w-7xl items-center gap-3 px-4 py-3">
        <Button variant="ghost" size="sm" className="shrink-0 gap-1.5">
          <SlidersHorizontal className="size-3.5" />
          Filter
        </Button>

        <Separator orientation="vertical" className={'h-8 w-1'} />

        <div className="flex flex-1 flex-wrap items-center gap-2">
          {CATEGORIES.map((cat) => (
            <Button
              key={cat.slug}
              variant={activeCategory === cat.slug ? "primary" : "default"}
              size="sm"
              className="rounded-full px-4 text-xs"
              onClick={() => onCategoryChange(cat.slug)}
            >
              {cat.title}
            </Button>
          ))}
        </div>

        <Select.Root
          value={sort}
          onValueChange={(v) => onSortChange(v as CollectionPageSortValue)}
        >
          <Select.Trigger className="flex shrink-0 cursor-pointer items-center gap-1.5 text-sm font-medium text-foreground outline-none">
            <span>Sort: {activeLabel}</span>
            <ChevronDown className="size-3.5" />
          </Select.Trigger>
          <Select.Portal>
            <Select.Positioner sideOffset={6} align="end">
              <Select.Popup className="z-50 min-w-44 rounded-xl border border-foreground/10 bg-white p-1.5 shadow-lg">
                {SORT_OPTIONS.map((opt) => (
                  <Select.Item
                    key={opt.value}
                    value={opt.value}
                    className={cn(
                      "cursor-pointer rounded-lg px-3 py-2 text-sm outline-none",
                      "data-[highlighted]:bg-foreground/5 data-[selected]:font-semibold",
                    )}
                  >
                    <Select.ItemText>{opt.label}</Select.ItemText>
                  </Select.Item>
                ))}
              </Select.Popup>
            </Select.Positioner>
          </Select.Portal>
        </Select.Root>
      </div>
    </div>
  );
}
