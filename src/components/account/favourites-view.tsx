import * as React from "react";
import type { FavoriteCard as FavoriteCardData } from "#/lib/favorites/server";
import { useFavoriteIds } from "#/lib/favorites/store";
import { SectionHeading } from "./section-heading";
import { FavCard } from "./fav-card";
import { parsePrice } from "#/lib/format";

type Sort = "recent" | "price-asc" | "price-desc";

export function FavouritesView({
  favourites,
}: {
  favourites: readonly FavoriteCardData[];
}) {
  const [sort, setSort] = React.useState<Sort>("recent");

  // Optimistic filter: if the user un-hearts a card, the store drops the
  // id locally and the grid hides the tile before the next nav refetches.
  const live = useFavoriteIds();
  const liveSet = new Set(live);
  const visible = favourites.filter((f) => liveSet.has(f.productId));

  const sorted = React.useMemo(() => {
    const out = [...visible];
    if (sort === "price-asc")
      out.sort((a, b) => parsePrice(a.price) - parsePrice(b.price));
    else if (sort === "price-desc")
      out.sort((a, b) => parsePrice(b.price) - parsePrice(a.price));
    else
      out.sort(
        (a, b) =>
          new Date(b.favoritedAt).getTime() -
          new Date(a.favoritedAt).getTime(),
      );
    return out;
  }, [visible, sort]);

  const worth = sorted.reduce((s, f) => s + parsePrice(f.price), 0);

  return (
    <div className="flex flex-col gap-7">
      <SectionHeading
        eyebrow={`${visible.length} ${visible.length === 1 ? "piece" : "pieces"} saved to your Atelier`}
        title="Favourites"
        rhs={
          visible.length > 0 ? (
            <span className="font-display italic text-[18px] text-ink-soft">
              Worth €{worth.toFixed(0)} altogether.
            </span>
          ) : undefined
        }
      />

      {visible.length > 0 && (
        <div className="flex flex-wrap items-center gap-3 border-b border-line pb-5">
          <div className="ml-auto flex items-center gap-3">
            <span className="font-mono text-[10.5px] uppercase tracking-[0.16em] text-ink-soft">
              Sort
            </span>
            <select
              value={sort}
              onChange={(e) => setSort(e.target.value as Sort)}
              className="border border-line bg-transparent px-3 py-2 font-sans text-[12px] text-navy cursor-pointer"
            >
              <option value="recent">Recently saved</option>
              <option value="price-asc">Price · low to high</option>
              <option value="price-desc">Price · high to low</option>
            </select>
          </div>
        </div>
      )}

      {sorted.length === 0 ? (
        <div className="border border-dashed border-line p-20 text-center text-ink-soft">
          <div className="font-display text-[28px] text-navy">
            Your Atelier is quiet.
          </div>
          <div className="mt-2 italic">
            Tap the heart on any piece to keep it here for later.
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-3 gap-8 max-md:grid-cols-2 max-sm:grid-cols-1">
          {sorted.map((f) => (
            <FavCard key={f.productId} fav={f} />
          ))}
        </div>
      )}
    </div>
  );
}
