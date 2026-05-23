import { createServerFn } from "@tanstack/react-start";
import { eq } from "drizzle-orm";
import { withDb } from "#/db/with-db.server";
import type { Db } from "#/db/with-db.server";
import { sessions, users } from "#/db/schema";
import {
  SESSION_TTL_SECONDS,
  clearSessionIdCookie,
  readSessionIdCookie,
  writeSessionIdCookie,
} from "#/lib/auth/cookie";
import { hashPassword, verifyPassword } from "#/lib/auth/password";
import { signInSchema, signUpSchema } from "#/lib/validations/auth";

export type CurrentUser = {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  phone: string | null;
  memberSince: string; // ISO of users.createdAt
};

export type SignInResult =
  | { ok: true; user: CurrentUser }
  | { ok: false; error: "invalid_credentials" };

export type SignUpResult =
  | { ok: true; user: CurrentUser }
  | { ok: false; error: "email_taken" };

function nextExpiry(): Date {
  return new Date(Date.now() + SESSION_TTL_SECONDS * 1000);
}

// Shared helper for server fns that need just the userId (no profile data).
// Returns null on no cookie / no session / expired session. Cheaper than
// hitting `getCurrentUser()` which joins the user row.
export async function readSessionUserId(db: Db): Promise<string | null> {
  const id = readSessionIdCookie();
  if (!id) return null;
  const row = await db.query.sessions.findFirst({
    where: { id },
    columns: { userId: true, expiresAt: true },
  });
  if (!row) return null;
  if (row.expiresAt.getTime() <= Date.now()) return null;
  return row.userId;
}

async function createSessionAndCookie(db: Db, userId: string): Promise<void> {
  const id = crypto.randomUUID();
  await db.insert(sessions).values({
    id,
    userId,
    expiresAt: nextExpiry(),
  });
  writeSessionIdCookie(id);
}

export const getCurrentUser = createServerFn({ method: "GET" }).handler(() =>
  withDb(async (db): Promise<CurrentUser | null> => {
    const id = readSessionIdCookie();
    if (!id) return null;

    const row = await db.query.sessions.findFirst({
      where: { id },
      with: {
        user: {
          columns: {
            id: true,
            email: true,
            firstName: true,
            lastName: true,
            phone: true,
            createdAt: true,
          },
        },
      },
    });

    if (!row) {
      clearSessionIdCookie();
      return null;
    }

    if (row.expiresAt.getTime() <= Date.now()) {
      await db.delete(sessions).where(eq(sessions.id, id));
      clearSessionIdCookie();
      return null;
    }

    // Roll the cookie + db expiry forward so an active user stays signed
    // in for the full TTL window from their last visit.
    const nextExp = nextExpiry();
    await db
      .update(sessions)
      .set({ expiresAt: nextExp })
      .where(eq(sessions.id, id));
    writeSessionIdCookie(id);

    return {
      id: row.user.id,
      email: row.user.email,
      firstName: row.user.firstName,
      lastName: row.user.lastName,
      phone: row.user.phone,
      memberSince: row.user.createdAt.toISOString(),
    };
  }),
);

export const signUpFn = createServerFn({ method: "POST" })
  .inputValidator(signUpSchema)
  .handler(({ data }) =>
    withDb(async (db): Promise<SignUpResult> => {
      const existing = await db.query.users.findFirst({
        where: { email: data.email },
        columns: { id: true },
      });
      if (existing) return { ok: false, error: "email_taken" };

      const id = crypto.randomUUID();
      const passwordHash = await hashPassword(data.password);
      const now = new Date();
      await db.insert(users).values({
        id,
        email: data.email,
        passwordHash,
        firstName: data.firstName,
        lastName: data.lastName,
      });
      await createSessionAndCookie(db, id);

      return {
        ok: true,
        user: {
          id,
          email: data.email,
          firstName: data.firstName,
          lastName: data.lastName,
          phone: null,
          memberSince: now.toISOString(),
        },
      };
    }),
  );

export const signInFn = createServerFn({ method: "POST" })
  .inputValidator(signInSchema)
  .handler(({ data }) =>
    withDb(async (db): Promise<SignInResult> => {
      const user = await db.query.users.findFirst({
        where: { email: data.email },
        columns: {
          id: true,
          email: true,
          firstName: true,
          lastName: true,
          phone: true,
          createdAt: true,
          passwordHash: true,
        },
      });
      // Verify even on user-miss to keep timing roughly even and avoid
      // leaking which half of the credential pair was wrong.
      const dummy =
        "scrypt$16384$8$1$AAAAAAAAAAAAAAAAAAAAAA==$AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=";
      const ok = await verifyPassword(
        data.password,
        user?.passwordHash ?? dummy,
      );
      if (!user || !ok) return { ok: false, error: "invalid_credentials" };

      await createSessionAndCookie(db, user.id);
      return {
        ok: true,
        user: {
          id: user.id,
          email: user.email,
          firstName: user.firstName,
          lastName: user.lastName,
          phone: user.phone,
          memberSince: user.createdAt.toISOString(),
        },
      };
    }),
  );

export const signOutFn = createServerFn({ method: "POST" }).handler(() =>
  withDb(async (db) => {
    const id = readSessionIdCookie();
    if (id) {
      await db.delete(sessions).where(eq(sessions.id, id));
    }
    clearSessionIdCookie();
    return { ok: true as const };
  }),
);
