import type { ArtisanQa as ArtisanQaRow } from "#/db/schema";

export function ArtisanQA({ qa }: { qa: ArtisanQaRow[] }) {
  if (qa.length === 0) return null;

  return (
    <section className="mx-auto max-w-[1440px] px-14 py-20 max-md:px-6 max-md:py-14">
      <div className="eyebrow mb-3">In their words</div>
      <h2 className="font-display text-navy text-[44px] leading-tight mb-10 tracking-[-0.015em] max-md:text-3xl">
        Q & A.
      </h2>
      <div className="grid grid-cols-2 gap-x-14 gap-y-10 max-lg:grid-cols-1 max-lg:gap-y-8">
        {qa.map((item) => (
          <div key={item.id}>
            <h3 className="font-display italic text-navy text-[22px] leading-snug mb-3">
              {item.question}
            </h3>
            <p className="text-[14.5px] leading-relaxed text-ink-soft m-0">
              {item.answer}
            </p>
          </div>
        ))}
      </div>
    </section>
  );
}
