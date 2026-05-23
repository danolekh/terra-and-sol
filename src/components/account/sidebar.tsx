import * as React from "react";
import { Link, useRouter } from "@tanstack/react-router";
import type { CurrentUser } from "#/lib/auth/server";
import { signOutFn } from "#/lib/auth/server";
import { clearFavoritesOnSignOut } from "#/lib/favorites/store";
import { UserCard } from "./user-card";
import { cn } from "#/lib/utils";

export type AccountSection =
  | "overview"
  | "orders"
  | "favourites"
  | "addresses"
  | "settings";

type Counts = {
  orders: number;
  favourites: number;
  addresses: number;
  ordersSince: string; // "Oct 2023"
};

type Props = {
  section: AccountSection;
  user: CurrentUser;
  city?: string;
  counts: Counts;
};

type NavItem = {
  id: AccountSection;
  label: string;
  sub: string;
};

export function AccountSidebar({ section, user, city, counts }: Props) {
  const router = useRouter();
  const [pending, setPending] = React.useState(false);

  const nav: readonly NavItem[] = [
    { id: "overview", label: "Overview", sub: "Your Atelier at a glance" },
    {
      id: "orders",
      label: "Orders",
      sub:
        counts.orders === 0
          ? "No orders yet"
          : `${counts.orders} since ${counts.ordersSince}`,
    },
    {
      id: "favourites",
      label: "Favourites",
      sub:
        counts.favourites === 0
          ? "Nothing saved yet"
          : `${counts.favourites} piece${counts.favourites === 1 ? "" : "s"} saved`,
    },
    {
      id: "addresses",
      label: "Addresses",
      sub: counts.addresses === 0 ? "None on file" : `${counts.addresses} on file`,
    },
    { id: "settings", label: "Settings", sub: "Profile & preferences" },
  ];

  async function onSignOut() {
    setPending(true);
    try {
      await signOutFn();
      clearFavoritesOnSignOut();
      await router.invalidate();
      router.navigate({ to: "/" });
    } finally {
      setPending(false);
    }
  }

  return (
    <nav className="sticky top-6 flex flex-col gap-7 max-lg:static">
      <UserCard user={user} city={city} />

      <ul className="m-0 flex list-none flex-col p-0">
        {nav.map((it, i) => {
          const active = it.id === section;
          return (
            <li key={it.id}>
              <Link
                to="/account"
                search={{ section: it.id }}
                resetScroll={false}
                className={cn(
                  "grid grid-cols-[auto_1fr_auto] items-center gap-3.5 w-full py-4.5 text-left",
                  "border-b border-line",
                  i === 0 && "border-t",
                )}
              >
                <span
                  aria-hidden
                  className={cn(
                    "size-1.5 rounded-full transition-colors",
                    active
                      ? "bg-terra border-0"
                      : "bg-transparent border border-line",
                  )}
                />
                <span className="flex flex-col gap-0.5">
                  <span
                    className={cn(
                      "font-display text-[22px] tracking-[-0.01em] font-medium",
                      active ? "italic text-navy" : "text-ink-soft",
                    )}
                  >
                    {it.label}
                  </span>
                  <span className="text-[11px] text-ink-soft/75">
                    {it.sub}
                  </span>
                </span>
                <span
                  className={cn(
                    "font-mono text-[10px] text-ink-soft",
                    active ? "opacity-100" : "opacity-40",
                  )}
                  aria-hidden
                >
                  →
                </span>
              </Link>
            </li>
          );
        })}
      </ul>

      <button
        type="button"
        onClick={onSignOut}
        disabled={pending}
        className="self-start py-2 font-mono text-[11px] font-semibold uppercase tracking-[0.18em] text-ink-soft hover:text-terra transition-colors disabled:opacity-50"
      >
        {pending ? "Signing out…" : "Sign out"}
      </button>
    </nav>
  );
}
