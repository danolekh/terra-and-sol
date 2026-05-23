import * as React from "react";
import type { CurrentUser } from "#/lib/auth/server";
import {
  updateEmailPref,
  type EmailPrefsView,
} from "#/lib/email-prefs/server";
import { SectionHeading } from "./section-heading";
import { Toggle } from "./toggle";

type Props = {
  user: CurrentUser;
  emailPrefs: EmailPrefsView;
};

const PREF_ROWS: ReadonlyArray<{
  key: keyof EmailPrefsView;
  title: string;
  desc: string;
}> = [
  {
    key: "newArrivals",
    title: "New arrivals",
    desc: "A note when something rare lands in the studio.",
  },
  {
    key: "workshopTours",
    title: "Workshop tours",
    desc: "Twice-yearly invitations to visit a maker.",
  },
  {
    key: "salesAndSeconds",
    title: "Sale & seconds",
    desc: "Occasional notices for end-of-line pieces.",
  },
];

export function SettingsView({ user, emailPrefs }: Props) {
  // Optimistic local copy — server is the source of truth on next nav.
  const [prefs, setPrefs] = React.useState<EmailPrefsView>(emailPrefs);
  const [pendingKey, setPendingKey] = React.useState<keyof EmailPrefsView | null>(null);

  React.useEffect(() => setPrefs(emailPrefs), [emailPrefs]);

  async function onToggle(key: keyof EmailPrefsView, value: boolean) {
    const prev = prefs;
    setPrefs({ ...prefs, [key]: value });
    setPendingKey(key);
    try {
      const result = await updateEmailPref({ data: { key, value } });
      if (!result.ok) setPrefs(prev);
    } catch (err) {
      console.error("[email-prefs] toggle failed", err);
      setPrefs(prev);
    } finally {
      setPendingKey(null);
    }
  }

  return (
    <div className="flex flex-col gap-7">
      <SectionHeading eyebrow="Profile & preferences" title="Settings" />

      <div className="border border-line bg-paper p-8">
        <div className="grid grid-cols-2 gap-7 max-md:grid-cols-1">
          <Row label="Name">{user.firstName} {user.lastName}</Row>
          <Row label="Email">{user.email}</Row>
          <Row label="Phone">{user.phone ?? "—"}</Row>
          <Row label="Language">English · €EUR</Row>
        </div>
      </div>

      <div className="border border-line bg-paper p-8">
        <div className="mb-4.5 font-display text-[28px] text-navy">
          From the <em className="italic text-terra">studio</em>, in your inbox.
        </div>
        <div className="flex flex-col">
          {PREF_ROWS.map((row) => (
            <Toggle
              key={row.key}
              title={row.title}
              desc={row.desc}
              checked={prefs[row.key]}
              pending={pendingKey === row.key}
              onChange={(v) => onToggle(row.key, v)}
            />
          ))}
        </div>
      </div>
    </div>
  );
}

function Row({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div>
      <div className="mb-2 font-mono text-[10.5px] uppercase tracking-[0.16em] text-ink-soft">
        {label}
      </div>
      <div className="border-b border-navy pb-2.5 font-display text-[22px] text-navy">
        {children}
      </div>
    </div>
  );
}
