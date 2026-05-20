import * as React from "react";
import { Link, useLocation } from "@tanstack/react-router";
import { ChevronDown, Search, ShoppingBag, User, ArrowRight } from "lucide-react";
import {
  NavigationMenu,
  NavigationMenuList,
  NavigationMenuItem,
  NavigationMenuTrigger,
  NavigationMenuContent,
  NavigationMenuIcon,
  NavigationMenuLink,
  NavigationMenuPortal,
  NavigationMenuPositioner,
  NavigationMenuPopup,
  NavigationMenuViewport,
} from "#/components/ui/navigation-menu";
import { useCartCount } from "#/lib/cart-stub";
import type { HeaderArtisan, HeaderCategory, HeaderData } from "#/lib/loaders";
import { cn } from "#/lib/utils";

export function Header({ data }: { data: HeaderData }) {
  const { pathname } = useLocation();
  const active = activeRoute(pathname);

  return (
    <header className="bg-cream-page border-b border-line">
      <NavigationMenu>
        <div className="mx-auto max-w-[1440px] grid grid-cols-[1fr_auto_1fr] items-center px-14 py-5 max-md:px-6 max-md:py-4">
          <NavigationMenuList className="justify-self-start">
            <NavigationMenuItem>
              <NavigationMenuTrigger>
                <NavLabel label="Shop" isActive={active === "shop"} />
                <NavigationMenuIcon>
                  <ChevronDown className="size-3.5" aria-hidden />
                </NavigationMenuIcon>
              </NavigationMenuTrigger>
              <NavigationMenuContent>
                <ShopPanel categories={data.categories} />
              </NavigationMenuContent>
            </NavigationMenuItem>
            <NavigationMenuItem>
              <NavigationMenuTrigger>
                <NavLabel
                  label="The Artisans"
                  isActive={active === "artisans"}
                />
                <NavigationMenuIcon>
                  <ChevronDown className="size-3.5" aria-hidden />
                </NavigationMenuIcon>
              </NavigationMenuTrigger>
              <NavigationMenuContent>
                <ArtisansPanel artisans={data.artisans} />
              </NavigationMenuContent>
            </NavigationMenuItem>
            <NavigationMenuItem>
              <Link
                to="/journal"
                className="relative inline-flex items-center px-4 py-2 text-[13px] text-navy outline-none"
              >
                <NavLabel label="Journal" isActive={active === "journal"} />
              </Link>
            </NavigationMenuItem>
          </NavigationMenuList>

          <Link to="/" className="justify-self-center" aria-label="Terra & Sol home">
            <Wordmark />
          </Link>

          <div className="justify-self-end flex items-center gap-6 text-[13px] text-navy">
            <button
              type="button"
              className="inline-flex items-center gap-1.5 cursor-pointer"
              aria-label="Search"
            >
              <Search className="size-4" /> Search
            </button>
            <button
              type="button"
              className="inline-flex items-center gap-1.5 cursor-pointer max-md:hidden"
              aria-label="Account"
            >
              <User className="size-4" /> Account
            </button>
            <CartButton />
          </div>
        </div>

        <NavigationMenuPortal>
          <NavigationMenuPositioner>
            <NavigationMenuPopup>
              <NavigationMenuViewport />
            </NavigationMenuPopup>
          </NavigationMenuPositioner>
        </NavigationMenuPortal>
      </NavigationMenu>
    </header>
  );
}

function activeRoute(
  pathname: string,
): "shop" | "artisans" | "journal" | null {
  if (pathname.startsWith("/collection") || pathname.startsWith("/product"))
    return "shop";
  if (pathname.startsWith("/artisans")) return "artisans";
  if (pathname.startsWith("/journal")) return "journal";
  return null;
}

function NavLabel({ label, isActive }: { label: string; isActive: boolean }) {
  return (
    <span
      className={cn(
        "relative inline-block",
        isActive ? "font-semibold" : "font-normal",
      )}
    >
      {label}
      {isActive && (
        <span
          aria-hidden
          className="absolute -bottom-1.5 left-0 right-0 h-0.5 bg-terra"
        />
      )}
    </span>
  );
}

function Wordmark() {
  return (
    <div className="font-display font-medium text-2xl tracking-[0.18em] uppercase text-navy flex items-center gap-2.5 max-md:text-xl">
      <span>TERRA</span>
      <span className="italic tracking-normal opacity-70 font-normal">&amp;</span>
      <span>SOL</span>
    </div>
  );
}

function CartButton() {
  const count = useCartCount();
  return (
    <button
      type="button"
      className="relative cursor-pointer p-1.5 text-navy"
      aria-label={`Cart, ${count} items`}
    >
      <ShoppingBag className="size-5" />
      {count > 0 && (
        <span className="absolute top-0 -right-0.5 bg-terra text-[#FFF7E8] text-[10px] font-bold rounded-full w-4 h-4 flex items-center justify-center">
          {count}
        </span>
      )}
    </button>
  );
}

function ShopPanel({ categories }: { categories: readonly HeaderCategory[] }) {
  return (
    <div className="w-screen">
      <div className="mx-auto max-w-[1440px] grid grid-cols-[1.4fr_1fr] gap-12 px-14 py-9 max-md:grid-cols-1 max-md:px-6 max-md:py-6">
        <PanelColumn title="Shop by Category">
          <ul className="list-none p-0 m-0 flex flex-col gap-3.5">
            {categories.map((c) => (
              <li key={c.slug} className="pb-3.5 border-b border-line">
                <NavigationMenuLink
                  closeOnClick
                  render={
                    <Link
                      to="/collection/$slug"
                      params={{ slug: c.slug }}
                      search={{ sort: "featured" }}
                    />
                  }
                  className="flex w-full justify-between items-baseline gap-6 text-inherit hover:text-terra transition-colors px-0 py-0"
                >
                  <span className="font-display text-[22px] text-navy">
                    {c.name}
                  </span>
                  {c.description && (
                    <span className="text-[11px] text-ink-soft/70">
                      {c.description}
                    </span>
                  )}
                </NavigationMenuLink>
              </li>
            ))}
          </ul>
        </PanelColumn>
        <div>
          <div className="eyebrow mb-4">This Season</div>
          <div className="relative aspect-[4/5] mb-3.5 overflow-hidden bg-cream-warm">
            <div className="absolute inset-0 flex items-center justify-center text-[10px] tracking-[0.12em] text-ink-soft/70">
              LATE-SPRING EDIT
            </div>
          </div>
          <div className="font-display text-2xl text-navy leading-tight">
            The Late-Spring Edit
          </div>
          <p className="text-[13px] text-ink-soft mt-1.5 mb-3">
            Sun-baked ceramics &amp; linens for a slower season.
          </p>
          <span className="text-[11px] tracking-[0.16em] uppercase text-terra font-semibold inline-flex gap-1.5 items-center">
            Shop the Edit <ArrowRight className="size-3.5" />
          </span>
        </div>
      </div>
    </div>
  );
}

function ArtisansPanel({
  artisans,
}: {
  artisans: readonly HeaderArtisan[];
}) {
  if (artisans.length === 0) {
    return (
      <div className="w-screen">
        <div className="mx-auto max-w-[1440px] px-14 py-9 max-md:px-6 max-md:py-6 text-[13px] text-ink-soft">
          Artisan directory coming soon.
        </div>
      </div>
    );
  }

  return (
    <div className="w-screen">
      <div className="mx-auto max-w-[1440px] grid grid-cols-4 gap-6 px-14 py-9 max-lg:grid-cols-2 max-md:grid-cols-1 max-md:px-6 max-md:py-6">
        {artisans.map((a) => (
          <NavigationMenuLink
            key={a.slug}
            closeOnClick
            render={<Link to="/artisans/$slug" params={{ slug: a.slug }} />}
            className="card-hover block px-0 py-0"
          >
            <div className="relative aspect-[4/5] mb-3 bg-cream-warm overflow-hidden">
              {a.portrait ? (
                <img
                  src={a.portrait.src}
                  srcSet={a.portrait.srcSet || undefined}
                  sizes="(max-width: 768px) 100vw, 25vw"
                  width={a.portrait.width}
                  height={a.portrait.height}
                  alt={a.portrait.alt || a.name}
                  loading="lazy"
                  decoding="async"
                  style={{
                    backgroundImage: a.portrait.blurDataUri
                      ? `url(${a.portrait.blurDataUri})`
                      : undefined,
                    backgroundColor:
                      a.portrait.dominantColorHex ?? undefined,
                    backgroundSize: "cover",
                  }}
                  className="h-full w-full object-cover"
                />
              ) : (
                <div className="absolute inset-0 flex items-center justify-center text-[10px] tracking-[0.12em] text-ink-soft/70 uppercase">
                  {a.name.split(" ")[0]}
                </div>
              )}
            </div>
            <div className="font-display text-xl text-navy">{a.name}</div>
            <div className="text-[12px] text-ink-soft mt-0.5">
              {[a.place, a.craft].filter(Boolean).join(" · ")}
            </div>
          </NavigationMenuLink>
        ))}
      </div>
    </div>
  );
}

function PanelColumn({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <div>
      <div className="eyebrow mb-4">{title}</div>
      {children}
    </div>
  );
}
