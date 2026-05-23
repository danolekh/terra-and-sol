import * as React from "react";
import { Dialog } from "@base-ui/react/dialog";
import { Link } from "@tanstack/react-router";
import { Search, X } from "lucide-react";
import { useDebounce } from "use-debounce";
import {
  closeSearchDrawer,
  setSearchDrawerOpen,
  useSearchDrawerOpen,
} from "#/components/search/search-drawer-controller";
import { searchProducts, type SearchProductCard } from "#/lib/loaders/search";
import { formatPrice } from "#/lib/format";
import { variantSkuPath } from "#/lib/variant-match";

type SearchState =
  | { kind: "idle" }
  | { kind: "loading" }
  | { kind: "results"; products: SearchProductCard[]; q: string }
  | { kind: "empty"; q: string };

export function SearchDrawer() {
  const open = useSearchDrawerOpen();
  const [query, setQuery] = React.useState("");
  const [debounced] = useDebounce(query, 200);
  const [state, setState] = React.useState<SearchState>({ kind: "idle" });
  const inputRef = React.useRef<HTMLInputElement>(null);

  // Reset the query each time the drawer opens so a previous session's
  // text doesn't linger. Autofocus is handled by the `autoFocus` attribute
  // below — Base UI's Dialog focus trap will land on the first focusable.
  React.useEffect(() => {
    if (!open) {
      setQuery("");
      setState({ kind: "idle" });
    }
  }, [open]);

  // Clearing the input goes straight to idle without waiting for debounce,
  // so the results don't linger for 200ms after the user empties the box.
  React.useEffect(() => {
    if (!query.trim()) setState({ kind: "idle" });
  }, [query]);

  // Fire the search only after typing settles. A stale flag discards
  // out-of-order responses; AbortController on server fns isn't exposed in
  // a way we can plug in here.
  React.useEffect(() => {
    const q = debounced.trim();
    if (!q) return;
    let stale = false;
    setState({ kind: "loading" });
    searchProducts({ data: { q } })
      .then(({ products }) => {
        if (stale) return;
        if (products.length === 0) setState({ kind: "empty", q });
        else setState({ kind: "results", products, q });
      })
      .catch(() => {
        if (stale) return;
        setState({ kind: "empty", q });
      });
    return () => {
      stale = true;
    };
  }, [debounced]);

  return (
    <Dialog.Root open={open} onOpenChange={setSearchDrawerOpen}>
      <Dialog.Portal>
        <Dialog.Backdrop
          className={[
            "fixed inset-0 z-[100] bg-navy/45",
            "transition-opacity duration-300 ease-out",
            "data-[starting-style]:opacity-0",
            "data-[ending-style]:opacity-0",
          ].join(" ")}
        />
        <Dialog.Popup
          className={[
            "fixed top-0 right-0 bottom-0 z-[101] flex w-[min(520px,100vw)] flex-col bg-paper outline-none",
            "shadow-[-12px_0_40px_-10px_rgba(10,31,54,0.25)]",
            "transition-transform duration-[350ms] ease-[cubic-bezier(.2,.7,.2,1)]",
            "data-[starting-style]:translate-x-full",
            "data-[ending-style]:translate-x-full",
          ].join(" ")}
        >
          <header className="flex items-center justify-between px-8 pt-7 pb-5">
            <Dialog.Title className="font-display text-[28px] font-medium text-navy">
              Search
            </Dialog.Title>
            <Dialog.Close
              aria-label="Close search"
              className="cursor-pointer border-none bg-transparent p-1.5 text-navy hover:text-terra"
            >
              <X className="size-5" />
            </Dialog.Close>
          </header>

          <div className="px-8 pb-4">
            <div className="flex items-center gap-2.5 border-b border-line px-1 py-2 focus-within:border-terra transition-colors">
              <Search className="size-4 text-ink-soft" aria-hidden />
              <input
                ref={inputRef}
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search ceramics by name, color, maker…"
                aria-label="Search products"
                autoFocus
                className="flex-1 border-none outline-none bg-transparent text-[15px] text-ink placeholder:text-ink-soft/60"
              />
            </div>
          </div>

          <div className="flex-1 overflow-y-auto px-8 pb-6">
            <SearchBody state={state} />
          </div>
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

function SearchBody({ state }: { state: SearchState }) {
  if (state.kind === "idle") {
    return (
      <div className="py-10 text-center text-[13px] text-ink-soft">
        Type to find a piece.
      </div>
    );
  }
  if (state.kind === "loading") {
    return (
      <ul className="flex flex-col gap-3">
        {Array.from({ length: 4 }).map((_, i) => (
          <li
            key={i}
            className="flex items-center gap-4 border-b border-line/60 pb-3 animate-pulse"
          >
            <div className="size-16 bg-cream-warm" />
            <div className="flex-1">
              <div className="h-3 w-2/3 bg-cream-warm" />
              <div className="mt-2 h-3 w-1/4 bg-cream-warm/70" />
            </div>
          </li>
        ))}
      </ul>
    );
  }
  if (state.kind === "empty") {
    return (
      <div className="py-10 text-center text-[13px] text-ink-soft">
        Nothing matches <span className="text-navy">“{state.q}”</span>.
      </div>
    );
  }
  return (
    <ul className="flex flex-col">
      {state.products.map((p) => (
        <SearchResultRow key={p.id} product={p} />
      ))}
    </ul>
  );
}

function SearchResultRow({ product }: { product: SearchProductCard }) {
  return (
    <li className="border-b border-line/60 last:border-b-0">
      <Link
        to="/product/$slug/$sku"
        params={{ slug: product.slug, sku: variantSkuPath(product.sku) }}
        onClick={closeSearchDrawer}
        className="flex items-center gap-4 py-3 text-inherit hover:bg-navy/[0.03]"
      >
        <div
          className="size-16 shrink-0 overflow-hidden bg-cream-warm"
          style={{
            backgroundColor: product.card?.dominantColorHex ?? undefined,
          }}
        >
          {product.card && (
            <img
              src={product.card.src}
              srcSet={product.card.srcSet}
              sizes="64px"
              alt={product.card.alt}
              loading="lazy"
              decoding="async"
              width={product.card.width}
              height={product.card.height}
              className="h-full w-full object-cover"
            />
          )}
        </div>
        <div className="min-w-0 flex-1">
          <div className="truncate font-display text-[16px] text-navy">
            {product.name}
          </div>
          <div className="text-[12px] text-ink-soft tabular-nums mt-0.5">
            {formatPrice(product.price)}
          </div>
        </div>
      </Link>
    </li>
  );
}
