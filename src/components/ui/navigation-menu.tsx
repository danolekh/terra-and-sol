import * as React from "react";
import { NavigationMenu as BaseNavigationMenu } from "@base-ui/react/navigation-menu";
import { cn } from "#/lib/utils";

type RootProps = React.ComponentProps<typeof BaseNavigationMenu.Root>;

export function NavigationMenu({ className, ...props }: RootProps) {
  return (
    <BaseNavigationMenu.Root
      delay={150}
      closeDelay={120}
      className={cn("relative w-full", className)}
      {...props}
    />
  );
}

export function NavigationMenuList({
  className,
  ...props
}: React.ComponentProps<typeof BaseNavigationMenu.List>) {
  return (
    <BaseNavigationMenu.List
      className={cn("flex items-center", className)}
      {...props}
    />
  );
}

export function NavigationMenuItem({
  className,
  ...props
}: React.ComponentProps<typeof BaseNavigationMenu.Item>) {
  return (
    <BaseNavigationMenu.Item
      className={cn("relative", className)}
      {...props}
    />
  );
}

export function NavigationMenuTrigger({
  className,
  ...props
}: React.ComponentProps<typeof BaseNavigationMenu.Trigger>) {
  return (
    <BaseNavigationMenu.Trigger
      className={cn(
        "relative inline-flex cursor-pointer items-center gap-1.5 px-4 py-2 text-[13px] text-navy outline-none",
        "data-[popup-open]:font-semibold",
        className,
      )}
      {...props}
    />
  );
}

export function NavigationMenuIcon({
  className,
  ...props
}: React.ComponentProps<typeof BaseNavigationMenu.Icon>) {
  return (
    <BaseNavigationMenu.Icon
      className={cn(
        "transition-transform duration-200 ease-[ease] data-[popup-open]:rotate-180",
        className,
      )}
      {...props}
    />
  );
}

export function NavigationMenuLink({
  className,
  ...props
}: React.ComponentProps<typeof BaseNavigationMenu.Link>) {
  return (
    <BaseNavigationMenu.Link
      className={cn(
        "relative inline-flex cursor-pointer items-center px-4 py-2 text-[13px] text-navy outline-none",
        className,
      )}
      {...props}
    />
  );
}

export function NavigationMenuContent({
  className,
  ...props
}: React.ComponentProps<typeof BaseNavigationMenu.Content>) {
  return (
    <BaseNavigationMenu.Content
      className={cn(
        "transition-[opacity,transform,translate] duration-[var(--duration)] ease-[var(--easing)]",
        "data-[starting-style]:opacity-0 data-[ending-style]:opacity-0",
        "data-[starting-style]:data-[activation-direction=left]:translate-x-[-50%]",
        "data-[starting-style]:data-[activation-direction=right]:translate-x-[50%]",
        "data-[ending-style]:data-[activation-direction=left]:translate-x-[50%]",
        "data-[ending-style]:data-[activation-direction=right]:translate-x-[-50%]",
        className,
      )}
      {...props}
    />
  );
}

export function NavigationMenuPortal(
  props: React.ComponentProps<typeof BaseNavigationMenu.Portal>,
) {
  return <BaseNavigationMenu.Portal {...props} />;
}

export function NavigationMenuPositioner({
  className,
  style,
  ...props
}: React.ComponentProps<typeof BaseNavigationMenu.Positioner>) {
  return (
    <BaseNavigationMenu.Positioner
      sideOffset={0}
      collisionPadding={0}
      className={cn(
        "z-50 h-[var(--positioner-height)] w-[var(--positioner-width)] max-w-[var(--available-width)]",
        "transition-[top,left,right,bottom] duration-[var(--duration)] ease-[var(--easing)] data-[instant]:transition-none",
        className,
      )}
      style={{
        ["--duration" as string]: "0.35s",
        ["--easing" as string]: "cubic-bezier(0.22, 1, 0.36, 1)",
        ...style,
      }}
      {...props}
    />
  );
}

export function NavigationMenuViewport({
  className,
  ...props
}: React.ComponentProps<typeof BaseNavigationMenu.Viewport>) {
  return (
    <BaseNavigationMenu.Viewport
      className={cn("relative h-full w-full overflow-hidden", className)}
      {...props}
    />
  );
}

export function NavigationMenuPopup({
  className,
  ...props
}: React.ComponentProps<typeof BaseNavigationMenu.Popup>) {
  return (
    <BaseNavigationMenu.Popup
      className={cn(
        "relative h-[var(--popup-height)] w-[var(--popup-width)] origin-[var(--transform-origin)]",
        "bg-paper border-y border-line shadow-[0_24px_40px_-20px_rgba(20,54,91,0.18)]",
        "transition-[opacity,transform,width,height,scale] duration-[var(--duration)] ease-[var(--easing)]",
        "data-[starting-style]:scale-90 data-[starting-style]:opacity-0",
        "data-[ending-style]:scale-90 data-[ending-style]:opacity-0 data-[ending-style]:duration-150 data-[ending-style]:ease-[ease]",
        className,
      )}
      {...props}
    />
  );
}
