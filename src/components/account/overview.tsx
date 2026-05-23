import { Link, useNavigate } from "@tanstack/react-router";
import type { OrderSummary } from "#/lib/orders/server";
import type { FavoriteCard } from "#/lib/favorites/server";
import { SectionHeading } from "./section-heading";
import { OrdersTable } from "./orders-table";
import { ShipmentCard } from "./shipment-card";

type Props = {
  orders: readonly OrderSummary[];
  favourites: readonly FavoriteCard[];
};

export function OverviewView({ orders, favourites }: Props) {
  const navigate = useNavigate();
  const inTransit = orders.filter(
    (o) => o.status === "paid" || o.status === "shipped",
  );
  const recent = orders.slice(0, 3);
  const recentFavs = favourites.slice(0, 4);

  const goOrders = () => navigate({ to: "/account", search: { section: "orders" } });
  const goFavs = () => navigate({ to: "/account", search: { section: "favourites" } });

  return (
    <div className="flex flex-col gap-14">
      {inTransit.length > 0 && (
        <div>
          <SectionHeading
            eyebrow="On the way"
            title="In transit"
            onMore={goOrders}
            moreLabel="All orders"
          />
          <div className="mt-5 grid grid-cols-2 gap-5 max-md:grid-cols-1">
            {inTransit.map((o) => (
              <ShipmentCard key={o.id} order={o} />
            ))}
          </div>
        </div>
      )}

      <div>
        <SectionHeading
          eyebrow="History"
          title="Recent orders"
          onMore={orders.length > 0 ? goOrders : undefined}
          moreLabel={orders.length > 0 ? `See all (${orders.length})` : undefined}
        />
        <div className="mt-5">
          <OrdersTable orders={recent} compact />
        </div>
      </div>

      <div>
        <SectionHeading
          eyebrow="Saved pieces"
          title="From your Atelier"
          onMore={favourites.length > 0 ? goFavs : undefined}
          moreLabel={favourites.length > 0 ? `See all (${favourites.length})` : undefined}
        />
        {recentFavs.length === 0 ? (
          <p className="mt-6 text-[13px] text-ink-soft">
            Nothing saved yet. Tap the heart on any piece to add it here.
          </p>
        ) : (
          <ul className="mt-5 grid grid-cols-4 gap-5 max-md:grid-cols-2">
            {recentFavs.map((f) => (
              <li key={f.productId}>
                <MiniFavCard fav={f} />
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

function MiniFavCard({ fav }: { fav: FavoriteCard }) {
  return (
    <Link
      to="/product/$slug/$sku"
      params={{ slug: fav.productSlug, sku: fav.sku.toLowerCase() }}
      className="group block"
    >
      <div className="relative aspect-[4/5] overflow-hidden bg-cream-warm">
        {fav.image ? (
          <img
            src={fav.image.src}
            srcSet={fav.image.srcSet || undefined}
            alt={fav.image.alt || fav.productName}
            loading="lazy"
            decoding="async"
            className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
            style={{
              backgroundColor: fav.image.dominantColorHex ?? undefined,
            }}
          />
        ) : null}
      </div>
      <div className="mt-3 font-display text-[16px] leading-tight text-navy">
        {fav.productName}
      </div>
      <div className="mt-1 text-[11px] text-ink-soft">€{fav.price}</div>
    </Link>
  );
}
