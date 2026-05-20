import { cn } from "#/lib/utils";

export type CheckListOption = {
  value: string;
  label: string;
};

export function CheckList({
  options,
  active,
  onToggle,
}: {
  options: ReadonlyArray<CheckListOption>;
  active: readonly string[];
  onToggle: (value: string) => void;
}) {
  return (
    <ul className="list-none p-0 m-0 flex flex-col gap-2.5">
      {options.map((opt) => {
        const sel = active.includes(opt.value);
        return (
          <li key={opt.value}>
            <label className="flex items-center gap-2.5 cursor-pointer text-[13px] text-navy">
              <span
                className={cn(
                  "w-4 h-4 border border-line inline-flex items-center justify-center text-cream text-[11px] leading-none",
                  sel ? "bg-navy" : "bg-paper",
                )}
              >
                {sel ? "✓" : ""}
              </span>
              <input
                type="checkbox"
                checked={sel}
                onChange={() => onToggle(opt.value)}
                className="hidden"
              />
              <span className="flex-1">{opt.label}</span>
            </label>
          </li>
        );
      })}
    </ul>
  );
}
