import * as React from "react";
import { cn } from "#/lib/utils";

type FieldProps = {
  label: string;
  name: string;
  type?: React.HTMLInputTypeAttribute;
  placeholder?: string;
  autoComplete?: string;
  defaultValue?: string;
  required?: boolean;
  minLength?: number;
  right?: React.ReactNode;
  className?: string;
};

// Underlined editorial input — transparent bg, navy bottom border that
// switches to terra on focus, mono uppercase label above. The label row
// optionally renders a `right` slot (used for the "Forgot?" link on the
// password field).
export function Field({
  label,
  name,
  type = "text",
  placeholder,
  autoComplete,
  defaultValue,
  required,
  minLength,
  right,
  className,
}: FieldProps) {
  return (
    <label className={cn("flex flex-col gap-2", className)}>
      <span className="flex items-baseline justify-between font-mono text-[10px] font-semibold uppercase tracking-[0.16em] text-ink-soft">
        <span>{label}</span>
        {right}
      </span>
      <input
        name={name}
        type={type}
        placeholder={placeholder}
        autoComplete={autoComplete}
        defaultValue={defaultValue}
        required={required}
        minLength={minLength}
        className={cn(
          "border-b-[1.5px] border-navy bg-transparent px-0 py-3 font-display text-[22px] text-navy outline-none transition-colors",
          "focus:border-terra",
          "placeholder:text-navy/35 disabled:opacity-60",
        )}
      />
    </label>
  );
}
