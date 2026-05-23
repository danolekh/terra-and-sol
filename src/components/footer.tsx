import { Link } from "@tanstack/react-router";
import {
  Accordion,
  AccordionHeader,
  AccordionItem,
  AccordionPanel,
  AccordionTrigger,
} from "#/components/ui/accordion";

type FooterLink = { label: string; to: string };

const SHOP_LINKS: FooterLink[] = [
  { label: "All Products", to: "/collection/all" },
  { label: "Bowls", to: "/collection/bowls" },
  { label: "Mugs", to: "/collection/mugs" },
  { label: "Planters", to: "/collection/planters" },
  { label: "Plates", to: "/collection/plates" },
  { label: "Vases", to: "/collection/vases" },
];

const ABOUT_LINKS: FooterLink[] = [
  { label: "The Artisans", to: "/artisans" },
  { label: "Our Story", to: "/our-story" },
  { label: "Sustainability", to: "/sustainability" },
];

const SUPPORT_LINKS: FooterLink[] = [
  { label: "FAQ", to: "/faq" },
  { label: "Shipping & Returns", to: "/shipping-returns" },
  { label: "Terms & Conditions", to: "/terms" },
  { label: "Privacy Policy", to: "/privacy" },
];

const SECTIONS = [
  { id: "shop", title: "Shop", items: SHOP_LINKS },
  { id: "about", title: "About", items: ABOUT_LINKS },
  { id: "support", title: "Support", items: SUPPORT_LINKS },
] as const;

const LINK_ITEM_CLASS =
  "text-[13px] opacity-85 cursor-pointer hover:opacity-100 transition";

export function SiteFooter() {
  return (
    <footer className="bg-terra text-[#FFF7E8] pt-16 pb-8 max-sm:pt-0 max-sm:pb-6">
      {/* Desktop / tablet grid — hidden on mobile compact */}
      <div className="hidden sm:grid mx-auto max-w-[1440px] px-14 grid-cols-3 gap-10 max-lg:px-6 max-lg:grid-cols-2 max-lg:gap-8">
        {SECTIONS.map((s) => (
          <FooterColumn key={s.id} title={s.title} items={s.items} />
        ))}
      </div>

      {/* Mobile layout — accordion sections only */}
      <div className="sm:hidden">
        <Accordion>
          {SECTIONS.map((s) => (
            <AccordionItem
              key={s.id}
              value={s.id}
              className="border-t-0 border-b border-white/20 last:border-b-0"
            >
              <AccordionHeader>
                <AccordionTrigger className="px-5 text-[11px] uppercase tracking-[0.16em] text-[#FFF7E8] py-4">
                  {s.title}
                </AccordionTrigger>
              </AccordionHeader>
              <AccordionPanel className="px-5 pb-5">
                <ul className="list-none p-0 m-0 flex flex-col gap-2.5">
                  {s.items.map((it) => (
                    <li key={it.to}>
                      <Link to={it.to} className={LINK_ITEM_CLASS}>
                        {it.label}
                      </Link>
                    </li>
                  ))}
                </ul>
              </AccordionPanel>
            </AccordionItem>
          ))}
        </Accordion>
      </div>

      <div className="mx-auto max-w-[1440px] mt-10 px-14 pt-5 border-t border-white/25 flex justify-between items-center text-[11px] tracking-[0.04em] opacity-85 max-lg:px-6 max-sm:flex-col max-sm:items-start max-sm:gap-2 max-sm:mt-6 max-sm:px-5">
        <span>© {new Date().getFullYear()} Terra &amp; Sol Trading Co.</span>
        <span className="inline-flex items-center gap-2">
          <span className="text-gold-soft" aria-hidden>
            ✦
          </span>
          Engineered for speed. Designed for soul.
        </span>
      </div>
    </footer>
  );
}

function FooterColumn({
  title,
  items,
}: {
  title: string;
  items: readonly FooterLink[];
}) {
  return (
    <div>
      <div className="text-[11px] tracking-[0.16em] uppercase font-semibold mb-4 opacity-95">
        {title}
      </div>
      <ul className="list-none p-0 m-0 flex flex-col gap-2.5">
        {items.map((it) => (
          <li key={it.to}>
            <Link to={it.to} className={LINK_ITEM_CLASS}>
              {it.label}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
