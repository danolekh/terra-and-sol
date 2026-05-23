import { createServerFn } from "@tanstack/react-start";
import * as z from "zod";
import { emailPreferences } from "#/db/schema";
import { withDb } from "#/db/with-db.server";
import { readSessionUserId } from "#/lib/auth/server";

export type EmailPrefsView = {
  newArrivals: boolean;
  workshopTours: boolean;
  salesAndSeconds: boolean;
};

export const DEFAULT_EMAIL_PREFS: EmailPrefsView = {
  newArrivals: true,
  workshopTours: false,
  salesAndSeconds: false,
};

const prefKeys = ["newArrivals", "workshopTours", "salesAndSeconds"] as const;
type PrefKey = (typeof prefKeys)[number];

export const getMyEmailPrefs = createServerFn({ method: "GET" }).handler(() =>
  withDb(async (db): Promise<EmailPrefsView> => {
    const userId = await readSessionUserId(db);
    if (!userId) return { ...DEFAULT_EMAIL_PREFS };
    const row = await db.query.emailPreferences.findFirst({
      where: { userId },
    });
    if (!row) return { ...DEFAULT_EMAIL_PREFS };
    return {
      newArrivals: row.newArrivals,
      workshopTours: row.workshopTours,
      salesAndSeconds: row.salesAndSeconds,
    };
  }),
);

export const updateEmailPref = createServerFn({ method: "POST" })
  .inputValidator(
    z.object({
      key: z.enum(prefKeys),
      value: z.boolean(),
    }),
  )
  .handler(({ data }) =>
    withDb(async (db) => {
      const userId = await readSessionUserId(db);
      if (!userId) return { ok: false as const, error: "unauthenticated" };

      // Build a typed insert + update payload keyed on the one column the
      // user toggled. Other columns fall back to their schema defaults on
      // first insert.
      const insertVal: Record<string, unknown> = { userId };
      insertVal[colFor(data.key)] = data.value;

      const updateVal: Record<string, unknown> = {
        updatedAt: new Date(),
      };
      updateVal[colFor(data.key)] = data.value;

      await db
        .insert(emailPreferences)
        .values(insertVal as { userId: string })
        .onConflictDoUpdate({
          target: emailPreferences.userId,
          set: updateVal,
        });
      return { ok: true as const };
    }),
  );

// Map camelCase key → drizzle column property. Mirrors the schema in
// `src/db/schema/email-preferences.ts`.
function colFor(key: PrefKey): string {
  switch (key) {
    case "newArrivals":
      return "newArrivals";
    case "workshopTours":
      return "workshopTours";
    case "salesAndSeconds":
      return "salesAndSeconds";
  }
}
