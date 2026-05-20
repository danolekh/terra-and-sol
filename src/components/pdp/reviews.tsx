import { Stars } from "#/components/ui/stars";
import { Button } from "#/components/ui/button";

// TODO: replace hardcoded list with a `reviews` table + loader.

type Review = {
  title: string;
  body: string;
  rating: number;
  author: string;
  date: string;
};

const REVIEWS: Review[] = [
  {
    title: "A piece I will pass down.",
    body: "Heavier and more substantial than I expected. The brushwork feels alive — no two are alike.",
    rating: 5,
    author: "Helena V.",
    date: "May 2026",
  },
  {
    title: "Worth every dollar.",
    body: "I have started buying one piece each season. They look beautiful together, but each holds its own.",
    rating: 5,
    author: "Marcus J.",
    date: "Apr 2026",
  },
  {
    title: "The blue is so much deeper in person.",
    body: "Photos do not capture how the cobalt sinks into the white.",
    rating: 5,
    author: "Priya R.",
    date: "Apr 2026",
  },
];

const DISTRIBUTION: ReadonlyArray<readonly [number, number]> = [
  [5, 124],
  [4, 14],
  [3, 3],
  [2, 1],
  [1, 0],
];

export function ReviewsSection({
  rating,
  reviewCount,
}: {
  rating: number;
  reviewCount: number;
}) {
  return (
    <section className="mx-auto max-w-[1440px] px-14 py-22 max-md:px-6 max-md:py-14">
      <div className="grid grid-cols-[1fr_2fr] gap-14 max-lg:grid-cols-1 max-lg:gap-10">
        <div>
          <div className="eyebrow mb-3">Reviews · {reviewCount}</div>
          <h2 className="font-display text-navy text-[44px] leading-[1.05] mb-4 max-md:text-3xl">
            From the table.
          </h2>
          <div className="flex items-baseline gap-2 mb-1.5">
            <span className="font-display text-[56px] text-navy">
              {rating.toFixed(1)}
            </span>
            <span className="text-ink-soft text-[13px]">/ 5.0</span>
          </div>
          <Stars n={rating} size={16} />
          <div className="text-[12px] text-ink-soft mt-1.5 mb-6">
            Based on {reviewCount} verified buyers.
          </div>
          <RatingBars />
          <Button variant="outline" size="default" className="mt-6">
            Write a Review
          </Button>
        </div>
        <div className="flex flex-col gap-6">
          {REVIEWS.map((r, i) => (
            <article
              key={i}
              className="pb-6 border-b border-line last:border-b-0"
            >
              <div className="flex justify-between items-start mb-2 max-md:flex-col max-md:gap-2">
                <div>
                  <div className="flex gap-2.5 items-center">
                    <Stars n={r.rating} size={13} />
                    <span className="text-[11px] text-ink-soft tracking-[0.06em]">
                      VERIFIED
                    </span>
                  </div>
                  <h3 className="font-display text-[22px] text-navy mt-1.5 mb-1">
                    {r.title}
                  </h3>
                </div>
                <div className="text-right text-[11px] text-ink-soft max-md:text-left">
                  <div>{r.author}</div>
                  <div>{r.date}</div>
                </div>
              </div>
              <p className="text-[14px] leading-relaxed text-ink-soft m-0">
                {r.body}
              </p>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}

function RatingBars() {
  const total = DISTRIBUTION.reduce((s, [, n]) => s + n, 0);
  return (
    <div className="flex flex-col gap-2">
      {DISTRIBUTION.map(([star, n]) => {
        const pct = total > 0 ? (n / total) * 100 : 0;
        return (
          <div
            key={star}
            className="grid grid-cols-[24px_1fr_32px] gap-3 items-center text-[11px] text-ink-soft"
          >
            <span>{star}★</span>
            <div className="h-1.5 bg-cream-warm rounded-full relative">
              <div
                className="absolute inset-0 bg-gold rounded-full"
                style={{ width: `${pct}%` }}
              />
            </div>
            <span className="text-right tabular-nums">{n}</span>
          </div>
        );
      })}
    </div>
  );
}
