import * as React from "react";
import { useRouter } from "@tanstack/react-router";
import { Dialog } from "@base-ui/react/dialog";
import { Field } from "#/components/auth/field";
import { SubmitButton } from "#/components/auth/submit-button";
import { Checkbox } from "#/components/auth/checkbox";
import {
  createAddress,
  updateAddress,
  type AddressRow,
} from "#/lib/addresses/server";

type Props = {
  open: boolean;
  onClose: () => void;
  // Null = create mode; an AddressRow = edit mode.
  initial: AddressRow | null;
};

export function AddressForm({ open, onClose, initial }: Props) {
  const router = useRouter();
  const [pending, setPending] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    setPending(true);
    const form = new FormData(e.currentTarget);
    const payload = {
      label: String(form.get("label") ?? ""),
      name: String(form.get("name") ?? ""),
      line1: String(form.get("line1") ?? ""),
      line2: String(form.get("line2") ?? "") || undefined,
      city: String(form.get("city") ?? ""),
      region: String(form.get("region") ?? "") || undefined,
      postalCode: String(form.get("postalCode") ?? ""),
      countryCode: String(form.get("countryCode") ?? ""),
      phone: String(form.get("phone") ?? "") || undefined,
      isDefault: form.get("isDefault") === "on",
    };
    try {
      const result = initial
        ? await updateAddress({ data: { ...payload, id: initial.id } })
        : await createAddress({ data: payload });
      if (!result.ok) {
        setError("Something didn't go through. Check the fields and try again.");
        return;
      }
      await router.invalidate();
      onClose();
    } catch (err) {
      console.error("[address] save failed", err);
      setError("Something didn't go through. Try again in a moment.");
    } finally {
      setPending(false);
    }
  }

  return (
    <Dialog.Root open={open} onOpenChange={(v) => !v && onClose()}>
      <Dialog.Portal>
        <Dialog.Backdrop className="fixed inset-0 z-40 bg-navy/40" />
        <Dialog.Popup
          className="fixed left-1/2 top-1/2 z-50 w-[560px] max-w-[92vw] -translate-x-1/2 -translate-y-1/2 border border-line bg-cream-page p-8 shadow-[0_24px_60px_rgba(20,54,91,0.25)] outline-none max-h-[90vh] overflow-y-auto"
        >
          <Dialog.Description className="sr-only">
            {initial ? "Edit an existing address" : "Add a new address"}
          </Dialog.Description>
          <div className="mb-1.5 font-mono text-[11px] uppercase tracking-[0.18em] text-terra">
            ◆ &nbsp;{initial ? "Edit address" : "New address"}
          </div>
          <h2 className="mb-6 font-display text-[32px] leading-tight text-navy">
            {initial ? "Update the details" : "Add a destination"}
            <span className="text-terra">.</span>
          </h2>

          <form
            onSubmit={onSubmit}
            className="flex flex-col gap-[18px]"
            noValidate
          >
            <Field
              label="Label"
              name="label"
              placeholder="Home, Studio…"
              defaultValue={initial?.label}
              required
            />
            <Field
              label="Recipient"
              name="name"
              placeholder="Full name"
              autoComplete="name"
              defaultValue={initial?.name}
              required
            />
            <Field
              label="Address line 1"
              name="line1"
              autoComplete="address-line1"
              defaultValue={initial?.line1}
              required
            />
            <Field
              label="Address line 2"
              name="line2"
              autoComplete="address-line2"
              defaultValue={initial?.line2 ?? undefined}
            />
            <div className="grid grid-cols-2 gap-4">
              <Field
                label="City"
                name="city"
                autoComplete="address-level2"
                defaultValue={initial?.city}
                required
              />
              <Field
                label="Region"
                name="region"
                autoComplete="address-level1"
                defaultValue={initial?.region ?? undefined}
              />
            </div>
            <div className="grid grid-cols-2 gap-4">
              <Field
                label="Postal code"
                name="postalCode"
                autoComplete="postal-code"
                defaultValue={initial?.postalCode}
                required
              />
              <Field
                label="Country (2-letter)"
                name="countryCode"
                placeholder="DK"
                autoComplete="country"
                defaultValue={initial?.countryCode}
                required
              />
            </div>
            <Field
              label="Phone"
              name="phone"
              type="tel"
              autoComplete="tel"
              defaultValue={initial?.phone ?? undefined}
            />
            <Checkbox
              name="isDefault"
              defaultChecked={!!initial?.isDefault}
              label="Use as my default shipping address"
            />

            {error && (
              <div
                role="alert"
                className="border border-line border-l-[3px] border-l-terra bg-paper px-4 py-3.5 text-[13px] leading-relaxed text-ink-soft"
              >
                {error}
              </div>
            )}

            <div className="mt-3 flex items-center gap-4">
              <SubmitButton pending={pending}>
                {initial ? "Save changes" : "Add address"}
              </SubmitButton>
              <Dialog.Close className="py-2.5 font-mono text-[11px] uppercase tracking-[0.16em] text-ink-soft hover:text-terra cursor-pointer transition-colors bg-transparent border-0">
                Cancel
              </Dialog.Close>
            </div>
          </form>
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
