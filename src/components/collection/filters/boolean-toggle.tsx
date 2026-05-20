import { cn } from "#/lib/utils";

export function BooleanToggle({
  label,
  active,
  onChange,
}: {
  label: string;
  active: boolean;
  onChange: (next: boolean) => void;
}) {
  return (
    <label className="flex items-center gap-2.5 cursor-pointer text-[13px] text-navy">
      <span
        className={cn(
          "w-4 h-4 border border-line inline-flex items-center justify-center text-cream text-[11px] leading-none",
          active ? "bg-navy" : "bg-paper",
        )}
      >
        {active ? "✓" : ""}
      </span>
      <input
        type="checkbox"
        checked={active}
        onChange={(e) => onChange(e.target.checked)}
        className="hidden"
      />
      <span className="flex-1">{label}</span>
    </label>
  );
}
