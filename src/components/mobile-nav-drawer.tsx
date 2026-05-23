import { Link } from "@tanstack/react-router";
import { Drawer } from "@base-ui/react/drawer";
import { Instagram, Facebook, Hexagon, Search, X } from "lucide-react";
import {
  Accordion,
  AccordionHeader,
  AccordionItem,
  AccordionPanel,
  AccordionTrigger,
} from "#/components/ui/accordion";
import type { HeaderData } from "#/lib/loaders";
import type { CurrentUser } from "#/lib/auth/server";

export function MobileNavDrawer({
  data,
  user,
  open,
  onOpenChange,
}: {
  data: HeaderData;
  user: CurrentUser | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const close = () => onOpenChange(false);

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
            <Drawer.Title className="font-display font-medium text-[20px] tracking-[0.18em] uppercase text-navy flex items-center gap-2">
              <span>TERRA</span>
              <span className="italic tracking-normal opacity-70 font-normal">
                &amp;
              </span>
              <span>SOL</span>
            </Drawer.Title>
            <Drawer.Close
              aria-label="Close menu"
              className="size-10 inline-flex items-center justify-center text-navy cursor-pointer border-none bg-transparent rounded hover:bg-navy/5"
            >
              <X className="size-4" />
            </Drawer.Close>
          </header>

          <div className="flex-1 overflow-y-auto pb-6 scrollbar-themed">
            <Accordion defaultValue={["shop"]} className="mt-2">
              <AccordionItem
                value="shop"
                className="border-t border-line border-b-0"
              >
                <AccordionHeader>
                  <AccordionTrigger className="px-5 text-[11px] uppercase tracking-[0.16em]">
                    Shop
                  </AccordionTrigger>
                </AccordionHeader>
                <AccordionPanel className="px-5 pb-4">
                  <ul className="list-none p-0 m-0 flex flex-col">
                    {data.categories.map((c) => (
                      <li
                        key={c.slug}
                        className="py-3.5 border-b border-line last:border-b-0"
                      >
                        <Drawer.Close
                          render={
                            <Link
                              to="/collection/$slug"
                              params={{ slug: c.slug }}
                              search={{ sort: "featured" }}
                              className="flex justify-between items-baseline gap-4 text-inherit"
                              onClick={close}
                            />
                          }
                        >
                          <span className="font-display text-[22px] text-navy">
                            {c.name}
                          </span>
                          {c.description && (
                            <span className="text-[11px] text-ink-soft/70 text-right">
                              {c.description}
                            </span>
                          )}
                        </Drawer.Close>
                      </li>
                    ))}
                  </ul>
                </AccordionPanel>
              </AccordionItem>

              {data.artisans.length > 0 && (
                <AccordionItem value="makers" className="border-b-0">
                  <AccordionHeader>
                    <AccordionTrigger className="px-5 text-[11px] uppercase tracking-[0.16em]">
                      Featured Makers
                    </AccordionTrigger>
                  </AccordionHeader>
                  <AccordionPanel className="px-5 pb-4">
                    <ul className="list-none p-0 m-0 flex flex-col">
                      {data.artisans.map((a) => (
                        <li
                          key={a.slug}
                          className="py-3.5 border-b border-line last:border-b-0"
                        >
                          <Drawer.Close
                            render={
                              <Link
                                to="/artisans/$slug"
                                params={{ slug: a.slug }}
                                className="flex justify-between items-baseline gap-4 text-inherit"
                                onClick={close}
                              />
                            }
                          >
                            <span className="font-display text-[20px] text-navy">
                              {a.name}
                            </span>
                            {a.place && (
                              <span className="text-[11px] text-ink-soft/70 text-right">
                                {a.place}
                              </span>
                            )}
                          </Drawer.Close>
                        </li>
                      ))}
                    </ul>
                  </AccordionPanel>
                </AccordionItem>
              )}
            </Accordion>

            <ul className="list-none p-0 m-0 mt-2 flex flex-col border-t border-line">
              <li className="border-b border-line">
                <Drawer.Close
                  render={
                    <Link
                      to="/artisans"
                      className="flex w-full items-center justify-between px-5 py-4 font-display text-[22px] text-navy"
                      onClick={close}
                    />
                  }
                >
                  The Artisans
                </Drawer.Close>
              </li>
              <li className="border-b border-line">
                <Drawer.Close
                  render={
                    user ? (
                      <Link
                        to="/account"
                        className="flex w-full items-center justify-between px-5 py-4 font-display text-[22px] text-navy"
                        onClick={close}
                      />
                    ) : (
                      <Link
                        to="/sign-in"
                        search={{ mode: "signin" }}
                        className="flex w-full items-center justify-between px-5 py-4 font-display text-[22px] text-navy"
                        onClick={close}
                      />
                    )
                  }
                >
                  {user ? user.firstName : "Account"}
                </Drawer.Close>
              </li>
            </ul>
          </div>

          <footer className="flex items-center justify-center gap-3.5 px-5 py-4 border-t border-line">
            {[
              { Icon: Instagram, label: "Instagram" },
              { Icon: Hexagon, label: "Pinterest" },
              { Icon: Facebook, label: "Facebook" },
            ].map(({ Icon, label }) => (
              <a
                key={label}
                href="#"
                aria-label={label}
                className="size-9 border border-line rounded-full inline-flex items-center justify-center text-navy hover:bg-navy/5"
              >
                <Icon className="size-4" />
              </a>
            ))}
          </footer>
        </Drawer.Popup>
      </Drawer.Portal>
    </Drawer.Root>
  );
}
