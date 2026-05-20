import { ArrowRight, Instagram, Facebook, Hexagon } from "lucide-react";

const SHOP_LINKS = [
  "All Products",
  "Ceramics",
  "Olive Oils",
  "Linens & Textiles",
  "Baskets & Home",
  "Apothecary",
];

const ABOUT_LINKS = [
  "The Artisans",
  "Our Story",
  "Journal",
  "Sustainability",
  "Contact",
];

const SUPPORT_LINKS = [
  "FAQ",
  "Shipping & Returns",
  "Track Order",
  "Terms & Conditions",
  "Privacy Policy",
];

export function SiteFooter() {
  return (
    <footer className="bg-terra text-[#FFF7E8] pt-16 pb-8">
      <div className="mx-auto max-w-[1440px] px-14 grid grid-cols-[1.4fr_1fr_1fr_1fr_auto] gap-10 max-md:grid-cols-2 max-md:gap-8">
        <div>
          <div className="font-display text-[30px] font-medium mb-3">
            Stay inspired.
          </div>
          <p className="text-[13px] opacity-85 mb-5 leading-relaxed max-w-[280px]">
            Stories, new arrivals, and hidden gems — delivered to your inbox.
          </p>
          <form
            onSubmit={(e) => e.preventDefault()}
            className="flex max-w-[320px] overflow-hidden rounded-[2px] bg-white/95"
          >
            <input
              placeholder="Enter your email"
              aria-label="Email address"
              className="flex-1 border-none outline-none px-4 py-3.5 bg-transparent text-[13px] text-ink"
            />
            <button
              type="submit"
              aria-label="Subscribe"
              className="border-none bg-navy text-cream px-4 cursor-pointer flex items-center"
            >
              <ArrowRight className="size-4" />
            </button>
          </form>
        </div>

        <FooterColumn title="Shop" items={SHOP_LINKS} />
        <FooterColumn title="About" items={ABOUT_LINKS} />
        <FooterColumn title="Support" items={SUPPORT_LINKS} />

        <div className="flex flex-col gap-3.5 items-end max-md:flex-row max-md:items-start max-md:col-span-2">
          {[
            { Icon: Instagram, label: "Instagram" },
            { Icon: Hexagon, label: "Pinterest" },
            { Icon: Facebook, label: "Facebook" },
          ].map(({ Icon, label }) => (
            <a
              key={label}
              href="#"
              aria-label={label}
              className="size-9 border border-white/50 rounded-full flex items-center justify-center text-[12px] opacity-90 cursor-pointer hover:opacity-100 hover:bg-white/10 transition"
            >
              <Icon className="size-4" />
            </a>
          ))}
        </div>
      </div>

      <div className="mx-auto max-w-[1440px] mt-10 px-14 pt-5 border-t border-white/25 flex justify-between items-center text-[11px] tracking-[0.04em] opacity-85 max-md:flex-col max-md:gap-2">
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
  items: readonly string[];
}) {
  return (
    <div>
      <div className="text-[11px] tracking-[0.16em] uppercase font-semibold mb-4 opacity-95">
        {title}
      </div>
      <ul className="list-none p-0 m-0 flex flex-col gap-2.5">
        {items.map((it) => (
          <li
            key={it}
            className="text-[13px] opacity-85 cursor-pointer hover:opacity-100 transition"
          >
            {it}
          </li>
        ))}
      </ul>
    </div>
  );
}
