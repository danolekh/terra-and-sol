import type { CurrentUser } from "#/lib/auth/server";
import { cn } from "#/lib/utils";

type Props = {
  user: CurrentUser;
  ordersCount: number;
  favouritesCount: number;
  lifetimeTotal: number; // in major units (€)
  inTransitCount: number;
};

const FORMAT_MONTH_YEAR: Intl.DateTimeFormatOptions = {
  month: "long",
  year: "numeric",
};

export function Hero({
  user,
  ordersCount,
  favouritesCount,
  lifetimeTotal,
  inTransitCount,
}: Props) {
  const greet = greetForHour(new Date().getHours());
  const memberSince = new Date(user.memberSince).toLocaleDateString(
    undefined,
    FORMAT_MONTH_YEAR,
  );

  return (
    <section className="bg-paper border-b border-line">
      <div className="mx-auto max-w-[1440px] px-14 py-14 max-md:px-6 max-md:py-10">
        <div className="grid grid-cols-[1.4fr_1fr] gap-12 items-end max-md:grid-cols-1 max-md:gap-8">
          <div>
            <div className="mb-4 inline-flex items-center gap-2.5 font-mono text-[11px] uppercase tracking-[0.18em] text-ink-soft">
              ◆ &nbsp;Your Atelier &nbsp;·&nbsp; Member since {memberSince}
            </div>
            <h1 className="font-display text-[84px] leading-[0.95] tracking-[-0.025em] text-navy max-md:text-[56px]">
              {greet},{" "}
              <em className="not-italic-extra font-normal italic text-terra">
                {user.firstName}
              </em>
              <span className="text-terra">.</span>
            </h1>
            <p className="mt-3.5 max-w-[560px] font-display italic text-[20px] leading-[1.45] text-ink-soft">
              {hintLine({ inTransitCount, favouritesCount })}
            </p>
          </div>

          <div className="flex justify-end max-md:justify-start">
            <StatBlock value={ordersCount} label="Orders" />
            <StatBlock value={favouritesCount} label="Saved" />
            <StatBlock value={`€${lifetimeTotal}`} label="Lifetime" highlight last />
          </div>
        </div>
      </div>
    </section>
  );
}

function StatBlock({
  value,
  label,
  highlight,
  last,
}: {
  value: number | string;
  label: string;
  highlight?: boolean;
  last?: boolean;
}) {
  return (
    <div
      className={cn(
        "min-w-[110px] px-7 py-4.5 text-center border-l border-line",
        last && "border-r",
      )}
    >
      <div
        className={cn(
          "font-display text-[52px] leading-none tracking-[-0.02em] font-medium",
          highlight ? "text-terra" : "text-navy",
        )}
      >
        {value}
      </div>
      <div className="mt-2 font-mono text-[10.5px] uppercase tracking-[0.16em] text-ink-soft">
        {label}
      </div>
    </div>
  );
}

function greetForHour(h: number): string {
  if (h < 12) return "Good morning";
  if (h < 18) return "Good afternoon";
  return "Good evening";
}

function hintLine({
  inTransitCount,
  favouritesCount,
}: {
  inTransitCount: number;
  favouritesCount: number;
}): React.ReactNode {
  if (inTransitCount > 0) {
    return (
      <>
        {inTransitCount === 1
          ? "One order is on its way to you"
          : `${inTransitCount} orders are on their way to you`}
        , and there {favouritesCount === 1 ? "is" : "are"}{" "}
        <strong className="not-italic text-navy">
          {favouritesCount} saved piece{favouritesCount === 1 ? "" : "s"}
        </strong>{" "}
        waiting in your atelier.
      </>
    );
  }
  if (favouritesCount > 0) {
    return (
      <>
        Nothing in transit just now. You&apos;ve set{" "}
        <strong className="not-italic text-navy">
          {favouritesCount} piece{favouritesCount === 1 ? "" : "s"}
        </strong>{" "}
        aside for later.
      </>
    );
  }
  return (
    <>
      Welcome in. Tap the heart on any piece to keep it here for later, or
      head to the shop to see what&apos;s new.
    </>
  );
}
