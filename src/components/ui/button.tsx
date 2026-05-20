import {
  Button as BaseButton,
  type ButtonProps as BaseButtonProps,
} from "@base-ui/react/button";
import { cva, type VariantProps } from "class-variance-authority";

import { cn } from "@/lib/utils";

export const buttonVariants = cva(
  "group/button inline-flex shrink-0 items-center justify-center gap-2.5 whitespace-nowrap font-semibold uppercase tracking-[0.14em] transition-all outline-none select-none [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4 disabled:pointer-events-none disabled:opacity-50 active:translate-y-px",
  {
    variants: {
      variant: {
        primary:
          "bg-terra text-cream hover:bg-terra-deep rounded-[2px]",
        outline:
          "bg-transparent border border-navy text-navy hover:bg-navy hover:text-cream rounded-[2px]",
        ghost:
          "bg-transparent text-navy hover:text-terra normal-case tracking-normal font-medium",
        gold:
          "bg-gold text-cream hover:bg-[#a87a37] rounded-[2px]",
        dark:
          "bg-navy text-cream hover:bg-navy-deep rounded-[2px]",
      },
      size: {
        default: "px-7 py-4 text-[12px]",
        sm: "px-4 py-2.5 text-[11px]",
        lg: "px-8 py-5 text-[13px]",
        icon: "size-10 rounded-full",
        "icon-sm": "size-8 rounded-full",
      },
    },
    defaultVariants: {
      variant: "primary",
      size: "default",
    },
  },
);

export interface ButtonProps
  extends BaseButtonProps,
    VariantProps<typeof buttonVariants> {}

export function Button({
  className,
  variant = "primary",
  size = "default",
  ...props
}: ButtonProps) {
  return (
    <BaseButton
      data-slot="button"
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
    />
  );
}
