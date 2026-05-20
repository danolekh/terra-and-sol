import * as React from "react";
import { ScrollArea as BaseScrollArea } from "@base-ui/react/scroll-area";
import { cn } from "#/lib/utils";

export function ScrollArea({
  className,
  children,
  viewportClassName,
  ...props
}: React.ComponentProps<typeof BaseScrollArea.Root> & {
  viewportClassName?: string;
}) {
  return (
    <BaseScrollArea.Root
      className={cn("relative overflow-hidden", className)}
      {...props}
    >
      <BaseScrollArea.Viewport
        className={cn("h-full w-full pr-2 outline-none", viewportClassName)}
      >
        {children}
      </BaseScrollArea.Viewport>
      <BaseScrollArea.Scrollbar
        orientation="vertical"
        className="absolute top-0 bottom-0 right-0 flex w-1.5 touch-none select-none p-0.5 transition-colors"
      >
        <BaseScrollArea.Thumb className="relative flex-1 rounded-full bg-line transition-colors hover:bg-navy/40" />
      </BaseScrollArea.Scrollbar>
      <BaseScrollArea.Corner />
    </BaseScrollArea.Root>
  );
}
