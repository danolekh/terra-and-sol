import { cn } from "#/lib/utils";
import type { ArtisanHours } from "#/db/schema";

const DAY_LABELS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export function ArtisanSchedule({ hours }: { hours: ArtisanHours[] }) {
  if (hours.length === 0) return null;

  // Build a 7-entry view; days the artisan didn't supply are treated as closed.
  const byDay = new Map<number, ArtisanHours>();
  for (const h of hours) byDay.set(h.dayOfWeek, h);
  const today = new Date().getDay();

  // Display Mon → Sun for week-readability; rotate the array.
  const order = [1, 2, 3, 4, 5, 6, 0];

  return (
    <section className="mx-auto max-w-[1440px] px-14 py-16 max-md:px-6 max-md:py-12">
      <div className="eyebrow mb-3">Studio hours</div>
      <h2 className="font-display text-navy text-[36px] leading-tight mb-8 tracking-[-0.015em] max-md:text-3xl">
        Visit the atelier.
      </h2>
      <ul className="grid grid-cols-1 max-w-[520px] divide-y divide-line border-y border-line">
        {order.map((day) => {
          const h = byDay.get(day);
          const closed = !h || (!h.opensAt && !h.closesAt);
          const isToday = day === today;
          return (
            <li
              key={day}
              className={cn(
                "flex justify-between items-center py-3.5 text-[14px]",
                isToday && "text-terra font-semibold",
              )}
            >
              <span className={cn(isToday ? "text-terra" : "text-navy")}>
                {DAY_LABELS[day]}
                {isToday && (
                  <span className="ml-2 text-[10px] tracking-[0.16em] uppercase text-terra">
                    Today
                  </span>
                )}
              </span>
              <span
                className={cn(
                  closed ? "text-ink-soft/70 italic" : "text-navy font-mono text-[13px]",
                )}
              >
                {closed ? (h?.note ?? "Closed") : `${h?.opensAt} – ${h?.closesAt}`}
              </span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
