import * as React from "react";
import { Select as BaseSelect } from "@base-ui/react/select";
import { Check, ChevronDown } from "lucide-react";
import { cn } from "#/lib/utils";

export type SelectItem<T extends string> = { value: T; label: string };

/**
 * Thin wrapper around Base UI's Select that takes a flat `items` list and a
 * controlled value, replacing native `<select>` elements. Pass the
 * `items` array straight through to `Select.Root` so `<Select.Value>` can
 * resolve the selected label automatically.
 */
export function Select<T extends string>({
  value,
  onValueChange,
  items,
  ariaLabel,
  placeholder,
  triggerClassName,
}: {
  value: T;
  onValueChange: (value: T) => void;
  items: ReadonlyArray<SelectItem<T>>;
  ariaLabel?: string;
  placeholder?: string;
  /** Styles the trigger so each call site can match its surroundings. */
  triggerClassName?: string;
}) {
  return (
    <BaseSelect.Root
      items={items as { label: React.ReactNode; value: T }[]}
      value={value}
      onValueChange={(v) => {
        if (v != null) onValueChange(v as T);
      }}
    >
      <BaseSelect.Trigger
        aria-label={ariaLabel}
        className={cn(
          "inline-flex items-center justify-between gap-2 cursor-pointer outline-none select-none",
          triggerClassName,
        )}
      >
        <BaseSelect.Value placeholder={placeholder} />
        <BaseSelect.Icon className="flex shrink-0">
          <ChevronDown className="size-3.5" aria-hidden />
        </BaseSelect.Icon>
      </BaseSelect.Trigger>

      <BaseSelect.Portal>
        <BaseSelect.Positioner
          alignItemWithTrigger={false}
          side="bottom"
          align="start"
          sideOffset={6}
          className="z-[60] outline-none"
        >
          <BaseSelect.Popup
            className={cn(
              "min-w-[var(--anchor-width)] origin-[var(--transform-origin)] bg-paper border border-line py-1",
              "shadow-[0_14px_34px_-14px_rgba(20,54,91,0.4)] outline-none",
              "transition-[opacity,transform] duration-150 ease-out",
              "data-[starting-style]:opacity-0 data-[starting-style]:scale-[0.98]",
              "data-[ending-style]:opacity-0 data-[ending-style]:scale-[0.98]",
            )}
          >
            {items.map((item) => (
              <BaseSelect.Item
                key={item.value}
                value={item.value}
                className={cn(
                  "relative flex cursor-pointer items-center py-2 pl-8 pr-5 text-[12px] text-navy outline-none select-none",
                  "data-[highlighted]:bg-navy data-[highlighted]:text-cream",
                )}
              >
                <BaseSelect.ItemIndicator className="absolute left-2.5 flex">
                  <Check className="size-3.5" aria-hidden />
                </BaseSelect.ItemIndicator>
                <BaseSelect.ItemText>{item.label}</BaseSelect.ItemText>
              </BaseSelect.Item>
            ))}
          </BaseSelect.Popup>
        </BaseSelect.Positioner>
      </BaseSelect.Portal>
    </BaseSelect.Root>
  );
}
