import { createServerFn } from "@tanstack/react-start";
import { and, eq, ne } from "drizzle-orm";
import * as z from "zod";
import { addresses } from "#/db/schema";
import { withDb } from "#/db/with-db.server";
import { readSessionUserId } from "#/lib/auth/server";
import { addressSchema } from "#/lib/validations/address";

export type AddressRow = {
  id: string;
  label: string;
  name: string;
  line1: string;
  line2: string | null;
  city: string;
  region: string | null;
  postalCode: string;
  countryCode: string;
  phone: string | null;
  isDefault: boolean;
};

function rowToView(r: typeof addresses.$inferSelect): AddressRow {
  return {
    id: r.id,
    label: r.label,
    name: r.name,
    line1: r.line1,
    line2: r.line2,
    city: r.city,
    region: r.region,
    postalCode: r.postalCode,
    countryCode: r.countryCode,
    phone: r.phone,
    isDefault: r.isDefault,
  };
}

export const getMyAddresses = createServerFn({ method: "GET" }).handler(() =>
  withDb(async (db): Promise<AddressRow[]> => {
    const userId = await readSessionUserId(db);
    if (!userId) return [];
    const rows = await db
      .select()
      .from(addresses)
      .where(eq(addresses.userId, userId));
    // Default first, then newest-first.
    return rows
      .sort((a, b) => {
        if (a.isDefault !== b.isDefault) return a.isDefault ? -1 : 1;
        return b.createdAt.getTime() - a.createdAt.getTime();
      })
      .map(rowToView);
  }),
);

export const createAddress = createServerFn({ method: "POST" })
  .inputValidator(addressSchema)
  .handler(({ data }) =>
    withDb(async (db) => {
      const userId = await readSessionUserId(db);
      if (!userId) return { ok: false as const, error: "unauthenticated" };

      const id = crypto.randomUUID();
      // If the new address is marked default, demote any existing default
      // first. Same query for both flags so we can run it unconditionally
      // when needed.
      if (data.isDefault) {
        await db
          .update(addresses)
          .set({ isDefault: false })
          .where(eq(addresses.userId, userId));
      }
      await db.insert(addresses).values({
        id,
        userId,
        label: data.label,
        name: data.name,
        line1: data.line1,
        line2: data.line2,
        city: data.city,
        region: data.region,
        postalCode: data.postalCode,
        countryCode: data.countryCode,
        phone: data.phone,
        isDefault: data.isDefault,
      });
      return { ok: true as const, id };
    }),
  );

export const updateAddress = createServerFn({ method: "POST" })
  .inputValidator(addressSchema.extend({ id: z.string().uuid() }))
  .handler(({ data }) =>
    withDb(async (db) => {
      const userId = await readSessionUserId(db);
      if (!userId) return { ok: false as const, error: "unauthenticated" };

      if (data.isDefault) {
        // Demote other rows so exactly one stays default.
        await db
          .update(addresses)
          .set({ isDefault: false })
          .where(
            and(eq(addresses.userId, userId), ne(addresses.id, data.id)),
          );
      }
      const result = await db
        .update(addresses)
        .set({
          label: data.label,
          name: data.name,
          line1: data.line1,
          line2: data.line2,
          city: data.city,
          region: data.region,
          postalCode: data.postalCode,
          countryCode: data.countryCode,
          phone: data.phone,
          isDefault: data.isDefault,
          updatedAt: new Date(),
        })
        .where(and(eq(addresses.id, data.id), eq(addresses.userId, userId)))
        .returning({ id: addresses.id });
      if (result.length === 0) {
        return { ok: false as const, error: "not_found" };
      }
      return { ok: true as const };
    }),
  );

export const deleteAddress = createServerFn({ method: "POST" })
  .inputValidator(z.object({ id: z.string().uuid() }))
  .handler(({ data }) =>
    withDb(async (db) => {
      const userId = await readSessionUserId(db);
      if (!userId) return { ok: false as const, error: "unauthenticated" };
      await db
        .delete(addresses)
        .where(and(eq(addresses.id, data.id), eq(addresses.userId, userId)));
      return { ok: true as const };
    }),
  );
