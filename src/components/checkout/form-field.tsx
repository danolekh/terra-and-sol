import * as React from "react";
import { cn } from "#/lib/utils";

type Props = {
  label: string;
  name?: string;
  value: string;
  onChange: (next: string) => void;
  type?: React.HTMLInputTypeAttribute;
  placeholder?: string;
  autoComplete?: string;
  required?: boolean;
  hint?: string;
  // `big` widens to display-22; `mono` switches to JetBrains Mono. Both
  // tweak the font sizing to match the design's input variants.
  big?: boolean;
  mono?: boolean;
  right?: React.ReactNode;
  inputMode?: React.HTMLAttributes<HTMLInputElement>["inputMode"];
  // Formatter runs on every keystroke before the controlled value updates.
  // Receives the raw input and the previous value; returns the displayed
  // value. When set, cursor position is preserved by digit-count.
  format?: (next: string, prev: string) => string;
  maxLength?: number;
  // When set, swaps the underline + hint to the error color. The error
  // string is shown in place of `hint`.
  error?: string;
};

// Underlined editorial input — transparent bg, navy bottom border that
// switches to terra on focus, mono uppercase label above. Matches the
// design's FormField primitive.
export function FormField({
  label,
  name,
  value,
  onChange,
  type = "text",
  placeholder,
  autoComplete,
  required,
  hint,
  big,
  mono,
  right,
  inputMode,
  format,
  maxLength,
  error,
}: Props) {
  const inputRef = React.useRef<HTMLInputElement>(null);
  const targetCursor = React.useRef<number | null>(null);

  React.useLayoutEffect(() => {
    if (targetCursor.current == null || !inputRef.current) return;
    const pos = targetCursor.current;
    targetCursor.current = null;
    inputRef.current.setSelectionRange(pos, pos);
  }, [value]);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const raw = e.target.value;
    if (!format) {
      onChange(raw);
      return;
    }
    const prev = value;
    const selectionEnd = e.target.selectionEnd ?? raw.length;
    const digitsLeft = countDigits(raw, selectionEnd);
    const formatted = format(raw, prev);
    targetCursor.current = positionForDigitCount(formatted, digitsLeft);
    onChange(formatted);
  };

  return (
    <label className="flex flex-col gap-1.5">
      <span className="flex items-baseline justify-between font-mono text-[10px] font-semibold uppercase tracking-[0.16em] text-ink-soft">
        <span>{label}</span>
        {right}
      </span>
      <input
        ref={inputRef}
        name={name}
        type={type}
        value={value}
        onChange={handleChange}
        placeholder={placeholder}
        autoComplete={autoComplete}
        required={required}
        inputMode={inputMode}
        maxLength={maxLength}
        className={cn(
          "border-b-[1.5px] bg-transparent px-0 py-2.5 text-navy outline-none transition-colors",
          error ? "border-terra" : "border-navy focus:border-terra",
          "placeholder:text-navy/35 disabled:opacity-60",
          mono
            ? "font-mono tracking-[0.06em] text-[16px]"
            : "font-display",
          !mono && big && "text-[22px]",
          !mono && !big && "text-[20px]",
        )}
      />
      {error ? (
        <span className="text-[11px] text-terra">{error}</span>
      ) : hint ? (
        <span className="text-[11px] text-ink-soft">{hint}</span>
      ) : null}
    </label>
  );
}

function countDigits(s: string, upto: number): number {
  let n = 0;
  for (let i = 0; i < upto && i < s.length; i++) {
    if (s.charCodeAt(i) >= 48 && s.charCodeAt(i) <= 57) n++;
  }
  return n;
}

function positionForDigitCount(s: string, target: number): number {
  if (target <= 0) return 0;
  let seen = 0;
  for (let i = 0; i < s.length; i++) {
    if (s.charCodeAt(i) >= 48 && s.charCodeAt(i) <= 57) {
      seen++;
      if (seen === target) return i + 1;
    }
  }
  return s.length;
}
