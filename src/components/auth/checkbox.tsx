import * as React from "react";

type CheckboxProps = {
  label: React.ReactNode;
  name?: string;
  defaultChecked?: boolean;
};

// 18px navy-bordered square that fills navy with a cream check when on.
// Hidden native input keeps form-submit + a11y semantics intact.
export function Checkbox({ label, name, defaultChecked }: CheckboxProps) {
  const [checked, setChecked] = React.useState(!!defaultChecked);
  return (
    <label className="flex select-none cursor-pointer items-start gap-3">
      <span
        aria-hidden
        className="mt-px inline-flex size-[18px] shrink-0 items-center justify-center border-[1.5px] border-navy text-cream text-[12px] leading-none transition-colors"
        style={{ background: checked ? "var(--color-navy)" : "transparent" }}
      >
        {checked ? "✓" : ""}
      </span>
      <input
        type="checkbox"
        name={name}
        checked={checked}
        onChange={(e) => setChecked(e.target.checked)}
        className="hidden"
      />
      <span className="text-[13px] leading-relaxed text-ink-soft">{label}</span>
    </label>
  );
}
