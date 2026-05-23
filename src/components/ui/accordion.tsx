import * as React from "react";
import { Accordion as BaseAccordion } from "@base-ui/react/accordion";
import { cn } from "#/lib/utils";

export function Accordion({
  className,
  ...props
}: React.ComponentProps<typeof BaseAccordion.Root>) {
  return <BaseAccordion.Root className={cn("w-full", className)} {...props} />;
}

export function AccordionItem({
  className,
  ...props
}: React.ComponentProps<typeof BaseAccordion.Item>) {
  return (
    <BaseAccordion.Item
      className={cn("border-t border-line last:border-b", className)}
      {...props}
    />
  );
}

export function AccordionHeader({
  className,
  ...props
}: React.ComponentProps<typeof BaseAccordion.Header>) {
  return (
    <BaseAccordion.Header className={cn("m-0", className)} {...props} />
  );
}

export function AccordionTrigger({
  className,
  children,
  ...props
}: React.ComponentProps<typeof BaseAccordion.Trigger>) {
  return (
    <BaseAccordion.Trigger
      className={cn(
        "group w-full bg-transparent border-none py-4.5 flex justify-between items-center",
        "text-navy text-[14px] font-semibold tracking-[0.04em] cursor-pointer outline-none",
        className,
      )}
      {...props}
    >
      <span className="text-left">{children}</span>
      <span
        aria-hidden
        className="text-lg inline-block transition-transform duration-200 group-data-[panel-open]:rotate-45"
      >
        +
      </span>
    </BaseAccordion.Trigger>
  );
}

export function AccordionPanel({
  className,
  ...props
}: React.ComponentProps<typeof BaseAccordion.Panel>) {
  return (
    <BaseAccordion.Panel
      className={cn("pb-5 outline-none", className)}
      {...props}
    />
  );
}
