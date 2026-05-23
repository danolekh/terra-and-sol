import { Dialog } from "@base-ui/react/dialog";
import { useNavigate } from "@tanstack/react-router";
import { X } from "lucide-react";
import { CartLine } from "#/components/cart/cart-line";
import {
  closeCartDrawer,
  setCartDrawerOpen,
  useCartDrawerOpen,
} from "#/components/cart/cart-drawer-controller";
import { useCart } from "#/lib/cart/store";
import { FREE_SHIPPING_THRESHOLD } from "#/lib/cart/constants";
import { formatPrice } from "#/lib/format";

export function CartDrawer() {
  const open = useCartDrawerOpen();
  const cart = useCart();
  const navigate = useNavigate();

  const subtotal = cart.subtotal;
  const remainingForFree = Math.max(0, FREE_SHIPPING_THRESHOLD - subtotal);
  const progress = Math.min(100, (subtotal / FREE_SHIPPING_THRESHOLD) * 100);
  const isEmpty = cart.items.length === 0;

  return (
    <Dialog.Root open={open} onOpenChange={setCartDrawerOpen}>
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
              Your Selection{" "}
              <span className="opacity-45">[{cart.items.length}]</span>
            </Dialog.Title>
            <Dialog.Close
              aria-label="Close cart"
              className="cursor-pointer border-none bg-transparent p-1.5 text-navy hover:text-terra"
            >
              <X className="size-5" />
            </Dialog.Close>
          </header>

          <FreeShipBar
            subtotal={subtotal}
            remaining={remainingForFree}
            progress={progress}
          />

          <div className="flex-1 overflow-y-auto px-8 py-2">
            {isEmpty ? (
              <div className="py-16 text-center text-ink-soft">
                <div className="font-display text-[22px] text-navy mb-2">
                  Your basket is empty.
                </div>
                <div className="text-[13px]">
                  Pieces you add will rest here.
                </div>
              </div>
            ) : (
              cart.items.map((line, i) => (
                <CartLine
                  key={line.id}
                  line={line}
                  isLast={i === cart.items.length - 1}
                />
              ))
            )}
          </div>

          {!isEmpty && (
            <CartFooter
              subtotal={subtotal}
              onCheckout={() => {
                closeCartDrawer();
                navigate({ to: "/checkout" });
              }}
            />
          )}
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

function FreeShipBar({
  subtotal,
  remaining,
  progress,
}: {
  subtotal: number;
  remaining: number;
  progress: number;
}) {
  return (
    <div className="px-8 pb-4">
      <div className="mb-2 text-[12px] text-ink-soft">
        {remaining > 0 ? (
          <>
            You&apos;re{" "}
            <strong className="text-terra">{formatPrice(remaining)}</strong>{" "}
            away from complimentary shipping.
          </>
        ) : (
          <>You&apos;ve unlocked complimentary shipping.</>
        )}
      </div>
      <div className="relative h-1.5 rounded-full bg-cream-warm">
        <div
          className="absolute left-0 top-0 bottom-0 rounded-full bg-terra transition-[width] duration-300 ease-out"
          style={{ width: `${progress}%` }}
        />
        <div className="absolute right-0 -top-5 text-[11px] font-semibold text-terra tabular-nums">
          {formatPrice(subtotal)}
        </div>
      </div>
    </div>
  );
}

function CartFooter({
  subtotal,
  onCheckout,
}: {
  subtotal: number;
  onCheckout: () => void;
}) {
  return (
    <footer className="border-t border-line-warm bg-cream-warm/40 px-8 pt-5 pb-7">
      <div className="mb-1 flex justify-between text-[13px] text-ink-soft">
        <span>Subtotal</span>
        <span className="font-semibold text-navy tabular-nums">
          {formatPrice(subtotal)}
        </span>
      </div>
      <div className="mb-4 flex justify-between text-[12px] text-ink-soft">
        <span>Estimated shipping</span>
        <span>Calculated at checkout</span>
      </div>
      <div className="mb-4 flex items-baseline justify-between border-t border-line-warm pt-4">
        <span className="font-display text-[26px] text-navy">Total</span>
        <span className="font-display text-[26px] text-navy tabular-nums">
          {formatPrice(subtotal)}
        </span>
      </div>
      <button
        type="button"
        onClick={onCheckout}
        className="mb-2.5 w-full cursor-pointer border-none bg-navy px-4 py-3.5 text-[11px] font-bold uppercase tracking-[0.16em] text-cream hover:bg-terra transition-colors"
      >
        Proceed to Checkout
      </button>
      <div className="flex items-center justify-center gap-1.5 text-[11px] text-ink-soft">
        <span aria-hidden className="text-[13px]">
          🔒
        </span>
        Secure checkout · 30-day artisan returns.
      </div>
    </footer>
  );
}
