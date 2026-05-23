import type { AddressRow } from "#/lib/addresses/server";

type Props = {
  address: AddressRow;
  onEdit: () => void;
  onRemove: () => void;
};

export function AddressCard({ address, onEdit, onRemove }: Props) {
  return (
    <div className="flex flex-col gap-3.5 border border-line bg-paper p-7">
      <span className="font-mono text-[10.5px] uppercase tracking-[0.16em] text-ink-soft">
        {address.label}
        {address.isDefault && (
          <>
            {" "}
            ·{" "}
            <span className="text-terra">Default</span>
          </>
        )}
      </span>
      <div>
        <div className="font-display text-[22px] text-navy">
          {address.name}
        </div>
        <div className="mt-1.5 text-[13px] leading-relaxed text-ink-soft">
          <div>{address.line1}</div>
          {address.line2 && <div>{address.line2}</div>}
          <div>
            {address.postalCode} {address.city}
          </div>
          {address.region && <div>{address.region}</div>}
          <div>{address.countryCode}</div>
        </div>
        {address.phone && (
          <div className="mt-2.5 font-mono text-[11px] text-ink-soft">
            {address.phone}
          </div>
        )}
      </div>
      <div className="mt-1 flex gap-3">
        <button
          type="button"
          onClick={onEdit}
          className="border border-navy text-navy hover:bg-navy hover:text-cream px-4 py-2.5 font-semibold text-[10px] uppercase tracking-[0.16em] cursor-pointer transition-colors"
        >
          Edit
        </button>
        <button
          type="button"
          onClick={onRemove}
          className="py-2.5 font-semibold text-[10px] uppercase tracking-[0.16em] text-ink-soft hover:text-terra cursor-pointer transition-colors"
        >
          Remove
        </button>
      </div>
    </div>
  );
}
