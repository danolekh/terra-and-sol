import * as React from "react";
import { ArrowRight, Plus } from "lucide-react";
import { AsYouType, isValidPhoneNumber, type CountryCode } from "libphonenumber-js/min";
import type { AddressRow } from "#/lib/addresses/server";
import { SHIPPING_OPTIONS, type ShippingMethodId, type ShippingOption } from "#/lib/checkout/shipping";
import { cn } from "#/lib/utils";
import { FormField } from "./form-field";
import { StepCard } from "./step-card";

export type NewAddressInput = {
  label: string;
  name: string;
  line1: string;
  line2: string;
  city: string;
  region: string;
  postalCode: string;
  countryCode: string;
  phone: string;
};

export const EMPTY_NEW_ADDRESS: NewAddressInput = {
  label: "Home",
  name: "",
  line1: "",
  line2: "",
  city: "",
  region: "",
  postalCode: "",
  countryCode: "",
  phone: "",
};

type AddressMode = "saved" | "new";

type Props = {
  active: boolean;
  reachable: boolean;
  email: string;
  onEmail: (next: string) => void;
  addresses: readonly AddressRow[];
  selectedAddressId: string | null;
  onSelectAddress: (id: string) => void;
  addressMode: AddressMode;
  onAddressMode: (mode: AddressMode) => void;
  newAddress: NewAddressInput;
  onNewAddress: (next: NewAddressInput) => void;
  shippingMethod: ShippingMethodId;
  onShippingMethod: (m: ShippingMethodId) => void;
  onContinue: () => void;
  onEdit: () => void;
};

export function DeliveryStep({
  active,
  reachable,
  email,
  onEmail,
  addresses,
  selectedAddressId,
  onSelectAddress,
  addressMode,
  onAddressMode,
  newAddress,
  onNewAddress,
  shippingMethod,
  onShippingMethod,
  onContinue,
  onEdit,
}: Props) {
  const summarised = summariseDelivery({
    addresses,
    selectedAddressId,
    addressMode,
    newAddress,
  });

  const updateField = (k: keyof NewAddressInput) => (v: string) =>
    onNewAddress({ ...newAddress, [k]: v });

  const phoneCountry = normalizeCountry(newAddress.countryCode);
  const formatPhone = (raw: string) => {
    const cleaned = raw.replace(/[^\d+]/g, "").replace(/(?!^)\+/g, "");
    return new AsYouType(phoneCountry).input(cleaned);
  };
  const phoneError =
    newAddress.phone.length > 0 &&
    !isValidPhoneNumber(newAddress.phone, phoneCountry)
      ? "Looks incomplete"
      : undefined;

  return (
    <StepCard
      num="02"
      title="Delivery"
      mode={active ? "active" : reachable ? "complete" : "locked"}
      summary={summarised}
      onEdit={onEdit}
    >
      <FormField
        label="Email address"
        type="email"
        autoComplete="email"
        value={email}
        onChange={onEmail}
        big
        required
      />

      {addresses.length > 0 && (
        <div className="mt-8 flex flex-col gap-4">
          <SectionLabel>Ship to</SectionLabel>
          <div className="grid grid-cols-2 gap-3 max-md:grid-cols-1">
            {addresses.map((a) => (
              <SavedAddressCard
                key={a.id}
                address={a}
                checked={addressMode === "saved" && selectedAddressId === a.id}
                onSelect={() => {
                  onAddressMode("saved");
                  onSelectAddress(a.id);
                }}
              />
            ))}
            <button
              type="button"
              onClick={() => onAddressMode("new")}
              className={cn(
                "flex flex-col items-start gap-2 border border-dashed border-line p-5 text-left transition-colors cursor-pointer hover:border-terra",
                addressMode === "new" && "border-navy border-solid bg-cream-warm",
              )}
            >
              <span className="inline-flex items-center gap-2 font-mono text-[10.5px] font-semibold uppercase tracking-[0.16em] text-ink-soft">
                <Plus className="size-3.5" aria-hidden /> New address
              </span>
              <span className="font-display text-[18px] text-navy">
                Use a different address
              </span>
            </button>
          </div>
        </div>
      )}

      {(addresses.length === 0 || addressMode === "new") && (
        <div className="mt-8 flex flex-col gap-5">
          {addresses.length > 0 && (
            <SectionLabel>New address</SectionLabel>
          )}
          <div className="grid grid-cols-2 gap-5 max-md:grid-cols-1">
            <FormField label="Label" value={newAddress.label} onChange={updateField("label")} placeholder="Home, Studio…" />
            <FormField label="Recipient" value={newAddress.name} onChange={updateField("name")} autoComplete="name" />
          </div>
          <FormField label="Address" value={newAddress.line1} onChange={updateField("line1")} autoComplete="address-line1" />
          <FormField label="Apartment, suite, etc. (optional)" value={newAddress.line2} onChange={updateField("line2")} autoComplete="address-line2" />
          <div className="grid grid-cols-[1.4fr_1fr_1fr] gap-5 max-md:grid-cols-1">
            <FormField label="City" value={newAddress.city} onChange={updateField("city")} autoComplete="address-level2" />
            <FormField label="Postal code" value={newAddress.postalCode} onChange={updateField("postalCode")} autoComplete="postal-code" />
            <FormField label="Country (2-letter)" value={newAddress.countryCode} onChange={updateField("countryCode")} autoComplete="country" placeholder="DK" />
          </div>
          <FormField label="Region (optional)" value={newAddress.region} onChange={updateField("region")} autoComplete="address-level1" />
          <FormField
            label="Phone"
            value={newAddress.phone}
            onChange={updateField("phone")}
            autoComplete="tel"
            type="tel"
            inputMode="tel"
            format={formatPhone}
            maxLength={24}
            hint="In case the courier needs to ring."
            error={phoneError}
          />
        </div>
      )}

      <div className="mt-10">
        <SectionLabel>How would you like it sent?</SectionLabel>
        <div className="mt-4 flex flex-col gap-3">
          {SHIPPING_OPTIONS.map((opt) => (
            <ShippingOptionRow
              key={opt.id}
              opt={opt}
              checked={shippingMethod === opt.id}
              onSelect={() => onShippingMethod(opt.id)}
            />
          ))}
        </div>
      </div>

      <div className="mt-9 flex items-center justify-end">
        <button
          type="button"
          onClick={onContinue}
          className="inline-flex items-center gap-3 border-0 bg-navy px-8 py-4 font-display text-[13px] font-bold uppercase tracking-[0.16em] text-cream hover:bg-terra transition-colors cursor-pointer"
        >
          Continue to payment
          <ArrowRight className="size-4" aria-hidden />
        </button>
      </div>
    </StepCard>
  );
}

function summariseDelivery(opts: {
  addresses: readonly AddressRow[];
  selectedAddressId: string | null;
  addressMode: AddressMode;
  newAddress: NewAddressInput;
}): string {
  if (opts.addressMode === "saved" && opts.selectedAddressId) {
    const a = opts.addresses.find((x) => x.id === opts.selectedAddressId);
    if (a) return `${a.name} · ${a.line1}, ${a.city} ${a.postalCode}`;
  }
  if (opts.addressMode === "new" && opts.newAddress.line1) {
    return `${opts.newAddress.name} · ${opts.newAddress.line1}, ${opts.newAddress.city} ${opts.newAddress.postalCode}`;
  }
  return "";
}

function SectionLabel({ children }: { children: React.ReactNode }) {
  return (
    <div className="font-mono text-[11px] font-bold uppercase tracking-[0.16em] text-navy">
      {children}
    </div>
  );
}

function SavedAddressCard({
  address,
  checked,
  onSelect,
}: {
  address: AddressRow;
  checked: boolean;
  onSelect: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onSelect}
      className={cn(
        "flex flex-col gap-1 border bg-transparent p-5 text-left transition-colors cursor-pointer",
        checked
          ? "border-navy border-[1.5px] bg-cream-warm"
          : "border-line hover:border-terra",
      )}
    >
      <span className="font-mono text-[10.5px] font-semibold uppercase tracking-[0.16em] text-ink-soft">
        {address.label}
        {address.isDefault && (
          <>
            {" "}
            ·{" "}
            <span className="text-terra">Default</span>
          </>
        )}
      </span>
      <div className="font-display text-[20px] text-navy">{address.name}</div>
      <div className="text-[12px] leading-relaxed text-ink-soft">
        {address.line1}
        {address.line2 ? `, ${address.line2}` : ""}, {address.city}{" "}
        {address.postalCode} · {address.countryCode}
      </div>
    </button>
  );
}

function ShippingOptionRow({
  opt,
  checked,
  onSelect,
}: {
  opt: ShippingOption;
  checked: boolean;
  onSelect: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onSelect}
      className={cn(
        "grid grid-cols-[auto_1fr_auto] items-center gap-4 border bg-transparent px-5 py-4 text-left transition-colors cursor-pointer",
        checked
          ? "border-navy border-[1.5px] bg-cream-warm"
          : "border-line hover:border-terra",
      )}
    >
      <Radio checked={checked} />
      <div className="min-w-0">
        <div className="flex flex-wrap items-baseline gap-3">
          <span className="font-display text-[22px] leading-tight text-navy">
            {opt.label}
          </span>
          <span className="font-mono text-[10.5px] text-terra">{opt.eta}</span>
        </div>
        <div className="mt-1 text-[12px] text-ink-soft">{opt.sub}</div>
      </div>
      <span
        className={cn(
          "whitespace-nowrap",
          opt.price === 0
            ? "font-display text-[18px] italic text-terra"
            : "font-display text-[22px] text-navy",
        )}
      >
        {opt.priceLabel}
      </span>
    </button>
  );
}

// libphonenumber-js exports a static metadata table at module load time, so
// passing an unsupported code throws. The address form is freeform "DK"-style
// input, so guard before handing it off.
const COUNTRY_RE = /^[A-Z]{2}$/;
function normalizeCountry(raw: string): CountryCode | undefined {
  const code = raw.trim().toUpperCase();
  return COUNTRY_RE.test(code) ? (code as CountryCode) : undefined;
}

function Radio({ checked }: { checked: boolean }) {
  return (
    <span
      className={cn(
        "inline-flex size-5 flex-shrink-0 items-center justify-center rounded-full border-[1.5px] transition-colors",
        checked ? "border-navy" : "border-line",
      )}
    >
      {checked && (
        <span className="size-2.5 rounded-full bg-terra" aria-hidden />
      )}
    </span>
  );
}
