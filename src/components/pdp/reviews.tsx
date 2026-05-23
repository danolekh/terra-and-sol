import * as React from "react";
import { Link, useRouter } from "@tanstack/react-router";
import { Stars } from "#/components/ui/stars";
import { Button } from "#/components/ui/button";
import { cn } from "#/lib/utils";
import { submitReview } from "#/lib/loaders/reviews";
import type {
  RatingAggregate,
  ReviewWithAuthor,
} from "#/lib/loaders/reviews";
import type { CurrentUser } from "#/lib/auth/server";

const STAR_LEVELS: ReadonlyArray<1 | 2 | 3 | 4 | 5> = [5, 4, 3, 2, 1];

const dateFormatter = new Intl.DateTimeFormat("en-US", {
  month: "short",
  year: "numeric",
});

export function ReviewsSection({
  productId,
  aggregate,
  reviews,
  currentUser,
}: {
  productId: string;
  aggregate: RatingAggregate;
  reviews: ReviewWithAuthor[];
  currentUser: CurrentUser | null;
}) {
  const [formOpen, setFormOpen] = React.useState(false);
  const hasReviews = aggregate.count > 0;

  return (
    <section className="mx-auto max-w-[1440px] px-14 py-22 max-lg:px-6 max-lg:py-16 max-sm:px-5 max-sm:py-12">
      <div className="grid grid-cols-[1fr_2fr] gap-14 max-lg:grid-cols-1 max-lg:gap-9 max-sm:gap-7">
        <div>
          <div className="eyebrow mb-3">Reviews · {aggregate.count}</div>
          <h2 className="font-display text-navy text-[44px] leading-[1.05] mb-4 max-lg:text-[36px] max-sm:text-[28px]">
            From the table.
          </h2>
          {hasReviews ? (
            <>
              <div className="flex items-baseline gap-2 mb-1.5">
                <span className="font-display text-[56px] text-navy max-lg:text-[48px] max-sm:text-[42px]">
                  {aggregate.avg.toFixed(1)}
                </span>
                <span className="text-ink-soft text-[13px]">/ 5.0</span>
              </div>
              <Stars n={aggregate.avg} size={16} />
              <div className="text-[12px] text-ink-soft mt-1.5 mb-6">
                Based on {aggregate.count}{" "}
                {aggregate.count === 1 ? "buyer" : "buyers"}.
              </div>
              <RatingBars distribution={aggregate.distribution} />
            </>
          ) : (
            <p className="text-[13.5px] text-ink-soft leading-relaxed mb-6 max-w-[360px]">
              No reviews yet. Be the first to share what this piece is like in
              your home.
            </p>
          )}
          <ReviewCallToAction
            currentUser={currentUser}
            formOpen={formOpen}
            onOpen={() => setFormOpen(true)}
          />
        </div>
        <div className="flex flex-col gap-6">
          {currentUser && formOpen && (
            <ReviewForm
              productId={productId}
              onCancel={() => setFormOpen(false)}
              onSubmitted={() => setFormOpen(false)}
            />
          )}
          {reviews.length === 0 && !formOpen && (
            <div className="border border-dashed border-line p-8 text-center">
              <p className="text-[13.5px] text-ink-soft">
                Be the first to leave a review.
              </p>
            </div>
          )}
          {reviews.map((r) => (
            <article
              key={r.id}
              className="pb-6 border-b border-line last:border-b-0"
            >
              <div className="flex justify-between items-start mb-2 max-sm:flex-col max-sm:gap-2">
                <div>
                  <div className="flex gap-2.5 items-center">
                    <Stars n={r.rating} size={13} />
                    {r.verified && (
                      <span className="text-[11px] text-ink-soft tracking-[0.06em]">
                        VERIFIED
                      </span>
                    )}
                  </div>
                  <h3 className="font-display text-[22px] text-navy mt-1.5 mb-1">
                    {r.title}
                  </h3>
                </div>
                <div className="text-right text-[11px] text-ink-soft max-sm:text-left">
                  <div>
                    {r.author.firstName} {r.author.lastInitial}.
                  </div>
                  <div>{dateFormatter.format(r.createdAt)}</div>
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

function ReviewCallToAction({
  currentUser,
  formOpen,
  onOpen,
}: {
  currentUser: CurrentUser | null;
  formOpen: boolean;
  onOpen: () => void;
}) {
  if (!currentUser) {
    return (
      <Link
        to="/sign-in"
        search={{ mode: "signin" }}
        className="mt-6 inline-block"
      >
        <Button variant="outline" size="default" render={<span />}>
          Sign in to review
        </Button>
      </Link>
    );
  }
  if (formOpen) return null;
  return (
    <Button
      variant="outline"
      size="default"
      className="mt-6"
      onClick={onOpen}
    >
      Write a Review
    </Button>
  );
}

function ReviewForm({
  productId,
  onCancel,
  onSubmitted,
}: {
  productId: string;
  onCancel: () => void;
  onSubmitted: () => void;
}) {
  const router = useRouter();
  const [rating, setRating] = React.useState(5);
  const [hoverRating, setHoverRating] = React.useState<number | null>(null);
  const [title, setTitle] = React.useState("");
  const [body, setBody] = React.useState("");
  const [submitting, setSubmitting] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (title.trim().length < 3) {
      setError("Title must be at least 3 characters.");
      return;
    }
    if (body.trim().length < 10) {
      setError("Review must be at least 10 characters.");
      return;
    }
    setSubmitting(true);
    try {
      const result = await submitReview({
        data: {
          productId,
          rating,
          title: title.trim(),
          body: body.trim(),
        },
      });
      if (!result.ok) {
        setError("Please sign in to submit a review.");
        setSubmitting(false);
        return;
      }
      await router.invalidate();
      onSubmitted();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
      setSubmitting(false);
    }
  };

  const displayRating = hoverRating ?? rating;

  return (
    <form
      onSubmit={submit}
      className="border border-line bg-paper p-6 flex flex-col gap-4"
    >
      <div>
        <div className="text-[11px] tracking-[0.16em] uppercase text-ink-soft mb-2">
          Your rating
        </div>
        <div className="inline-flex gap-1">
          {[1, 2, 3, 4, 5].map((n) => (
            <button
              key={n}
              type="button"
              onClick={() => setRating(n)}
              onMouseEnter={() => setHoverRating(n)}
              onMouseLeave={() => setHoverRating(null)}
              aria-label={`${n} star${n === 1 ? "" : "s"}`}
              className={cn(
                "p-0.5 cursor-pointer bg-transparent border-none",
                n <= displayRating ? "text-gold" : "text-line",
              )}
            >
              <svg
                width="24"
                height="24"
                viewBox="0 0 24 24"
                fill="currentColor"
                stroke="currentColor"
                strokeWidth="1.4"
              >
                <path d="M12 2 L14.5 9 L22 9.5 L16 14 L18 21 L12 17 L6 21 L8 14 L2 9.5 L9.5 9 Z" />
              </svg>
            </button>
          ))}
        </div>
      </div>
      <label className="flex flex-col gap-1.5">
        <span className="text-[11px] tracking-[0.16em] uppercase text-ink-soft">
          Title
        </span>
        <input
          type="text"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          maxLength={120}
          placeholder="A piece I will pass down."
          className="border border-line bg-cream-page px-3 py-2 text-[14px] text-navy outline-none focus:border-navy"
        />
      </label>
      <label className="flex flex-col gap-1.5">
        <span className="text-[11px] tracking-[0.16em] uppercase text-ink-soft">
          Your review
        </span>
        <textarea
          value={body}
          onChange={(e) => setBody(e.target.value)}
          maxLength={2000}
          rows={4}
          placeholder="What surprised you about this piece in person?"
          className="border border-line bg-cream-page px-3 py-2 text-[14px] text-navy outline-none resize-y focus:border-navy"
        />
      </label>
      {error && (
        <div className="text-[12px] text-terra-deep" role="alert">
          {error}
        </div>
      )}
      <div className="flex gap-3">
        <Button type="submit" variant="primary" size="sm" disabled={submitting}>
          {submitting ? "Posting…" : "Post review"}
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={onCancel}
          disabled={submitting}
        >
          Cancel
        </Button>
      </div>
    </form>
  );
}

function RatingBars({
  distribution,
}: {
  distribution: RatingAggregate["distribution"];
}) {
  const total = STAR_LEVELS.reduce((s, n) => s + distribution[n], 0);
  return (
    <div className="flex flex-col gap-2">
      {STAR_LEVELS.map((star) => {
        const n = distribution[star];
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
