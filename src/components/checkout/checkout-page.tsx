import * as React from "react";
import { useNavigate } from "@tanstack/react-router";
import { isValidPhoneNumber, type CountryCode } from "libphonenumber-js/min";
import type { AddressRow } from "#/lib/addresses/server";
import type { CartPayload } from "#/lib/cart/server";
import type { CurrentUser } from "#/lib/auth/server";
import { useCart, refreshCart } from "#/lib/cart/store";
import { placeOrder } from "#/lib/checkout/server";
import { findShippingOption, type ShippingMethodId } from "#/lib/checkout/shipping";
import { computeOrderTotals } from "#/lib/checkout/pricing";
import { Stepper, type StepId } from "./stepper";
import { OrderSummary } from "./order-summary";
import { BagStep } from "./bag-step";
import {
  DeliveryStep,
  EMPTY_NEW_ADDRESS,
  type NewAddressInput,
} from "./delivery-step";
import { PaymentStep, EMPTY_CARD, type CardForm } from "./payment-step";
import { ReviewStep } from "./review-step";
import {
  detectBrand,
  isCardNumberValid,
  isCvcValid,
  isExpValid,
} from "./input-formatters";

type Props = {
  user: CurrentUser;
  initialCart: CartPayload;
  addresses: readonly AddressRow[];
  showDemoBanner: boolean;
};

export function CheckoutPage({ user, initialCart, addresses, showDemoBanner }: Props) {
  const navigate = useNavigate();

  // Cart subscribes to the live store so quantity changes in the bag step
  // reflect immediately. We seed from the loader so SSR renders the right
  // count on first paint.
  const liveCart = useCart();
  const cart = liveCart.items.length === 0 && initialCart.items.length > 0
    ? initialCart
    : liveCart;

  const defaultAddress =
    addresses.find((a) => a.isDefault) ?? addresses[0] ?? null;

  const [step, setStep] = React.useState<StepId>("bag");
  const [email, setEmail] = React.useState(user.email);
  const [shippingMethod, setShippingMethod] =
    React.useState<ShippingMethodId>("standard");
  const [card, setCard] = React.useState<CardForm>(EMPTY_CARD);

  // Address state — either a saved-row id OR an inline form payload.
  const [addressMode, setAddressMode] = React.useState<"saved" | "new">(
    defaultAddress ? "saved" : "new",
  );
  const [selectedAddressId, setSelectedAddressId] = React.useState<string | null>(
    defaultAddress?.id ?? null,
  );
  const [newAddress, setNewAddress] = React.useState<NewAddressInput>({
    ...EMPTY_NEW_ADDRESS,
    name: `${user.firstName} ${user.lastName}`.trim(),
    phone: user.phone ?? "",
  });

  const [pending, setPending] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  // ── Validation gates. Each step is reachable iff all earlier steps are
  // valid. No auto-advance — the user clicks Continue or jumps via the
  // stepper.
  const bagValid = cart.items.length > 0;
  const newAddressPhoneValid =
    newAddress.phone.length === 0 ||
    isValidPhoneNumber(
      newAddress.phone,
      newAddress.countryCode.toUpperCase() as CountryCode,
    );
  const deliveryValid =
    bagValid &&
    /\S+@\S+\.\S+/.test(email) &&
    (addressMode === "saved"
      ? !!selectedAddressId &&
        addresses.some((a) => a.id === selectedAddressId)
      : newAddress.name.trim().length > 0 &&
        newAddress.line1.trim().length > 0 &&
        newAddress.city.trim().length > 0 &&
        newAddress.postalCode.trim().length > 0 &&
        newAddress.countryCode.trim().length === 2 &&
        newAddressPhoneValid);
  const cardBrand = detectBrand(card.number.replace(/\D/g, ""));
  const paymentValid =
    deliveryValid &&
    isCardNumberValid(card.number) &&
    card.name.trim().length > 0 &&
    isExpValid(card.exp) &&
    isCvcValid(card.cvc, cardBrand);

  const reachable = new Set<StepId>();
  reachable.add("bag");
  if (bagValid) reachable.add("delivery");
  if (deliveryValid) reachable.add("payment");
  if (paymentValid) reachable.add("review");

  // No scrolling on step change — the user keeps whatever scroll position
  // they're at. This is the explicit override from the user.
  function goTo(target: StepId) {
    if (reachable.has(target)) setStep(target);
  }

  // ── Totals (computed live so the sidebar tracks every change).
  const totals = computeOrderTotals(
    cart.items.map((l) => ({ unitPrice: l.unitPrice, quantity: l.quantity })),
    shippingMethod,
  );
  const shippingOption = findShippingOption(shippingMethod);

  // ── Resolved address used by the Review step's summary blocks.
  const resolvedAddress = addressMode === "saved"
    ? addresses.find((a) => a.id === selectedAddressId) ?? null
    : newAddress;

  async function onPlaceOrder() {
    setError(null);
    setPending(true);
    try {
      const payload = addressMode === "saved"
        ? { email, shippingMethod, addressId: selectedAddressId ?? undefined }
        : {
            email,
            shippingMethod,
            address: {
              label: newAddress.label || "Home",
              name: newAddress.name,
              line1: newAddress.line1,
              line2: newAddress.line2 || undefined,
              city: newAddress.city,
              region: newAddress.region || undefined,
              postalCode: newAddress.postalCode,
              countryCode: newAddress.countryCode.toUpperCase(),
              phone: newAddress.phone || undefined,
              isDefault: addresses.length === 0,
            },
          };
      const result = await placeOrder({ data: payload });
      if (!result.ok) {
        setError(errorMessage(result.error));
        return;
      }
      // The server cleared the cart items already (in mock mode). Pull a
      // fresh snapshot so the cart badge updates before the navigation.
      await refreshCart();
      // Navigate without scrolling — the confirmation route's own layout
      // controls scroll. Using `replace` so back doesn't take you to the
      // already-placed checkout.
      navigate({
        to: "/checkout/confirmation/$orderId",
        params: { orderId: result.orderId },
        replace: true,
      });
    } catch (err) {
      console.error("[checkout] place order failed", err);
      setError("Something went wrong placing the order. Please try again.");
    } finally {
      setPending(false);
    }
  }

  return (
    <main className="bg-cream-page min-h-screen">
      <div className="mx-auto max-w-[1440px] px-14 pt-11 max-md:px-6 max-md:pt-7">
        <Stepper current={step} reachable={reachable} onJump={goTo} />
      </div>

      <div className="mx-auto max-w-[1440px] px-14 pt-10 pb-24 max-md:px-6 max-md:pt-7 max-md:pb-14">
        <div className="grid grid-cols-[minmax(0,1.45fr)_minmax(360px,1fr)] items-start gap-[72px] max-lg:grid-cols-1 max-lg:gap-10">
          <section className="flex min-w-0 flex-col gap-6">
            <BagStep
              active={step === "bag"}
              reachable={reachable.has("bag")}
              items={cart.items}
              subtotal={totals.subtotal}
              onContinue={() => goTo("delivery")}
              onEdit={() => goTo("bag")}
            />
            <DeliveryStep
              active={step === "delivery"}
              reachable={reachable.has("delivery")}
              email={email}
              onEmail={setEmail}
              addresses={addresses}
              selectedAddressId={selectedAddressId}
              onSelectAddress={setSelectedAddressId}
              addressMode={addressMode}
              onAddressMode={setAddressMode}
              newAddress={newAddress}
              onNewAddress={setNewAddress}
              shippingMethod={shippingMethod}
              onShippingMethod={setShippingMethod}
              onContinue={() => goTo("payment")}
              onEdit={() => goTo("delivery")}
            />
            <PaymentStep
              active={step === "payment"}
              reachable={reachable.has("payment")}
              showDemoBanner={showDemoBanner}
              card={card}
              onCard={setCard}
              onContinue={() => goTo("review")}
              onEdit={() => goTo("payment")}
            />
            <ReviewStep
              active={step === "review"}
              items={cart.items}
              email={email}
              resolvedAddress={resolvedAddress}
              shipping={shippingOption}
              card={card}
              pending={pending}
              error={error}
              onPlace={onPlaceOrder}
            />
          </section>

          <aside className="min-w-0 self-stretch max-lg:self-auto">
            <OrderSummary
              items={cart.items}
              subtotal={totals.subtotal}
              shipping={shippingOption}
              shippingCost={totals.shipping}
              total={totals.total}
            />
          </aside>
        </div>
      </div>
    </main>
  );
}

function errorMessage(
  code:
    | "unauthenticated"
    | "empty_cart"
    | "address_required"
    | "address_not_found"
    | "validation"
    | "payment_failed",
): string {
  switch (code) {
    case "unauthenticated":
      return "You need to be signed in to place an order.";
    case "empty_cart":
      return "Your bag is empty. Add a piece and try again.";
    case "address_required":
      return "Pick a shipping address before placing the order.";
    case "address_not_found":
      return "That saved address is gone. Pick another or add a new one.";
    case "validation":
      return "Some of the details look incomplete. Check the form and retry.";
    case "payment_failed":
      return "The payment provider didn't accept the request. Try again in a moment.";
  }
}
