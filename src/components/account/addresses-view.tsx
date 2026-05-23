import * as React from "react";
import { useRouter } from "@tanstack/react-router";
import { Plus } from "lucide-react";
import { SectionHeading } from "./section-heading";
import { AddressCard } from "./address-card";
import { AddressForm } from "./address-form";
import { deleteAddress, type AddressRow } from "#/lib/addresses/server";

export function AddressesView({
  addresses,
}: {
  addresses: readonly AddressRow[];
}) {
  const router = useRouter();
  const [editing, setEditing] = React.useState<AddressRow | null>(null);
  const [creating, setCreating] = React.useState(false);

  async function onRemove(a: AddressRow) {
    if (!confirm(`Remove "${a.label}"? This can't be undone.`)) return;
    await deleteAddress({ data: { id: a.id } });
    await router.invalidate();
  }

  const dialogOpen = creating || editing !== null;
  function closeDialog() {
    setCreating(false);
    setEditing(null);
  }

  return (
    <div className="flex flex-col gap-7">
      <SectionHeading
        eyebrow={
          addresses.length === 0
            ? "No addresses on file yet"
            : `${addresses.length} ${addresses.length === 1 ? "address" : "addresses"} on file`
        }
        title="Addresses"
      />

      <div className="grid grid-cols-2 gap-5 max-md:grid-cols-1">
        {addresses.map((a) => (
          <AddressCard
            key={a.id}
            address={a}
            onEdit={() => setEditing(a)}
            onRemove={() => onRemove(a)}
          />
        ))}

        <button
          type="button"
          onClick={() => setCreating(true)}
          className="flex min-h-[220px] flex-col items-start justify-center gap-2 border border-dashed border-line bg-transparent p-7 cursor-pointer hover:border-terra transition-colors"
        >
          <span className="inline-flex items-center gap-2 font-mono text-[10.5px] font-semibold uppercase tracking-[0.16em] text-ink-soft">
            <Plus className="size-3.5" aria-hidden /> Add
          </span>
          <span className="font-display text-[22px] text-navy">
            New address
          </span>
          <span className="text-[12px] text-ink-soft">
            For gifting or a second studio.
          </span>
        </button>
      </div>

      <AddressForm
        open={dialogOpen}
        onClose={closeDialog}
        initial={editing}
      />
    </div>
  );
}
