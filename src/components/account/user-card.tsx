import type { CurrentUser } from "#/lib/auth/server";
import { AZULEJO_TILE_URL } from "#/components/ui/azulejo-strip";

type Props = {
  user: CurrentUser;
  // Pulled from the user's default address when one exists; design shows
  // city below email. Empty string hides the line.
  city?: string;
};

export function UserCard({ user, city }: Props) {
  const initials = (user.firstName.charAt(0) + user.lastName.charAt(0))
    .toUpperCase();

  return (
    <div className="relative overflow-hidden border border-line bg-paper p-5">
      <div
        aria-hidden
        className="absolute -top-2.5 -right-2.5 size-20 opacity-[0.18]"
        style={{
          backgroundImage: AZULEJO_TILE_URL,
          backgroundSize: "80px 80px",
        }}
      />
      <div className="flex size-14 items-center justify-center rounded-full bg-navy font-display text-[24px] font-medium text-cream tracking-[0.02em]">
        {initials}
      </div>
      <div className="mt-3">
        <div className="font-display text-[22px] leading-tight text-navy">
          {user.firstName} {user.lastName}
        </div>
        <div className="mt-1.5 text-[11px] leading-relaxed text-ink-soft">
          {user.email}
          {city ? (
            <>
              <br />
              {city}
            </>
          ) : null}
        </div>
      </div>
    </div>
  );
}
