import { Drawer } from "@base-ui/react/drawer";
import { X } from "lucide-react";
import { FilterPanel } from "#/components/collection/filter-panel";
import type { FilterDef, FilterState } from "#/lib/filters/types";
import type { ActiveFilterPill } from "#/lib/filters/url";
import { useViewport } from "#/lib/hooks/use-viewport";

export type FilterDrawerProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  defs: readonly FilterDef[];
  state: FilterState;
  pills: readonly ActiveFilterPill[];
  onToggleText: (attributeName: string, value: string) => void;
  onSetRange: (
    attributeName: string,
    min: number | null,
    max: number | null,
  ) => void;
  onSetBoolean: (attributeName: string, value: boolean) => void;
  onClearFilter: (attributeName: string) => void;
  onClearAll: () => void;
};

export function FilterDrawer(props: FilterDrawerProps) {
  const viewport = useViewport();
  if (viewport === "desktop") return null;
  if (viewport === "tablet") return <TabletDrawer {...props} />;
  return <MobileDrawer {...props} />;
}

function PanelBody({
  defs,
  state,
  pills,
  onToggleText,
  onSetRange,
  onSetBoolean,
  onClearFilter,
  onClearAll,
}: Omit<FilterDrawerProps, "open" | "onOpenChange">) {
  return (
    <FilterPanel
      defs={[...defs]}
      state={state}
      pills={pills}
      onToggleText={onToggleText}
      onSetRange={onSetRange}
      onSetBoolean={onSetBoolean}
      onClearFilter={onClearFilter}
      onClearAll={onClearAll}
    />
  );
}

function TabletDrawer(props: FilterDrawerProps) {
  const { open, onOpenChange, ...rest } = props;
  return (
    <Drawer.Root open={open} onOpenChange={onOpenChange} swipeDirection="left">
      <Drawer.Portal>
        <Drawer.Backdrop
          className={[
            "fixed inset-0 z-[100] bg-navy/40",
            "transition-opacity duration-300 ease-out",
            "data-[starting-style]:opacity-0",
            "data-[ending-style]:opacity-0",
          ].join(" ")}
        />
        <Drawer.Popup
          className={[
            "fixed top-0 left-0 bottom-0 z-[101] flex flex-col bg-cream-page outline-none",
            "w-[min(360px,86vw)]",
            "shadow-[12px_0_40px_-10px_rgba(10,31,54,0.25)]",
            "transition-transform duration-[280ms] ease-[cubic-bezier(.4,0,.2,1)]",
            "data-[starting-style]:-translate-x-full",
            "data-[ending-style]:-translate-x-full",
          ].join(" ")}
        >
          <header className="flex items-center justify-between px-5 py-4 border-b border-line">
            <Drawer.Title className="font-display font-medium text-[20px] tracking-[0.04em] text-navy">
              Filters
            </Drawer.Title>
            <Drawer.Close
              aria-label="Close filters"
              className="size-10 inline-flex items-center justify-center text-navy cursor-pointer border-none bg-transparent rounded hover:bg-navy/5"
            >
              <X className="size-4" />
            </Drawer.Close>
          </header>
          <div className="flex-1 overflow-y-auto px-5 pt-3 scrollbar-themed">
            <PanelBody {...rest} />
          </div>
        </Drawer.Popup>
      </Drawer.Portal>
    </Drawer.Root>
  );
}

function MobileDrawer(props: FilterDrawerProps) {
  const { open, onOpenChange, ...rest } = props;
  return (
    <Drawer.Root
      open={open}
      onOpenChange={onOpenChange}
      swipeDirection="down"
      snapPoints={[0.55, 1]}
      defaultSnapPoint={0.55}
    >
      <Drawer.Portal>
        <Drawer.Backdrop
          className={[
            "fixed inset-0 z-[100] bg-navy/40",
            "transition-opacity duration-300 ease-out",
            "data-[starting-style]:opacity-0",
            "data-[ending-style]:opacity-0",
          ].join(" ")}
        />
        <Drawer.Viewport className="fixed inset-0 z-[101] pointer-events-none">
          <Drawer.Popup
            className={[
              "absolute left-0 right-0 bottom-0 pointer-events-auto flex flex-col bg-cream-page outline-none",
              "h-[100dvh] rounded-t-[18px]",
              "shadow-[0_-12px_40px_-10px_rgba(10,31,54,0.28)]",
              "transition-transform duration-[300ms] ease-[cubic-bezier(.2,.7,.2,1)]",
              "data-[starting-style]:translate-y-full",
              "data-[ending-style]:translate-y-full",
            ].join(" ")}
            style={{
              transform:
                "translateY(calc(var(--drawer-snap-point-offset) + var(--drawer-swipe-movement-y)))",
            }}
          >
            <div
              aria-hidden
              className="pt-2.5 pb-1.5 flex justify-center"
              data-base-ui-swipe-ignore=""
            >
              <span className="block w-10 h-1 rounded-full bg-navy/20" />
            </div>
            <header className="flex items-center justify-between px-5 pb-3 border-b border-line">
              <Drawer.Title className="font-display font-medium text-[20px] tracking-[0.04em] text-navy">
                Filters
              </Drawer.Title>
              <Drawer.Close
                aria-label="Close filters"
                className="size-10 inline-flex items-center justify-center text-navy cursor-pointer border-none bg-transparent rounded hover:bg-navy/5"
              >
                <X className="size-4" />
              </Drawer.Close>
            </header>
            <div className="flex-1 overflow-y-auto px-5 pt-3 pb-[env(safe-area-inset-bottom)] scrollbar-themed">
              <PanelBody {...rest} />
            </div>
          </Drawer.Popup>
        </Drawer.Viewport>
      </Drawer.Portal>
    </Drawer.Root>
  );
}
