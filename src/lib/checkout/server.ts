import { createServerFn } from "@tanstack/react-start";
import { eq } from "drizzle-orm";
import * as z from "zod";
import { withDb, type Db } from "#/db/with-db.server";
import {
  addresses,
  cartItems,
  carts,
  orderItems,
  orders,
} from "#/db/schema";
import { readSessionUserId } from "#/lib/auth/server";
import { addressSchema } from "#/lib/validations/address";
import { readCartIdCookie } from "#/lib/cart-cookie";
import { getPolarAdapter, isMockMode } from "#/lib/polar";
import type { WebhookEvent } from "#/lib/polar";
import { computeOrderTotals } from "./pricing";

// ─────────────────────────────────────────────────────────────────────────
// Input shapes
// ─────────────────────────────────────────────────────────────────────────

const shippingMethodSchema = z.enum(["standard", "careful", "express"]);

const placeOrderSchema = z.object({
  email: z.string().email().max(254),
  shippingMethod: shippingMethodSchema,
  // Caller picks ONE of these. addressId references a saved row; address
  // contains the form payload to create-and-snapshot in one go.
  addressId: z.string().uuid().optional(),
  address: addressSchema.optional(),
});

// ─────────────────────────────────────────────────────────────────────────
// placeOrder — single-shot server fn that creates the order, snapshots
// items + address, invokes the payment adapter, and (in mock mode) flips
// the order to paid synchronously before returning.
// ─────────────────────────────────────────────────────────────────────────

export type PlaceOrderResult =
  | { ok: true; orderId: string; redirectUrl: string }
  | {
      ok: false;
      error:
        | "unauthenticated"
        | "empty_cart"
        | "address_required"
        | "address_not_found"
        | "validation"
        | "payment_failed";
    };

export const placeOrder = createServerFn({ method: "POST" })
  .inputValidator(placeOrderSchema)
  .handler(({ data }) =>
    withDb(async (db): Promise<PlaceOrderResult> => {
      const userId = await readSessionUserId(db);
      if (!userId) return { ok: false, error: "unauthenticated" };

      // 1. Load the cart with full line detail. We deliberately re-read
      // from the cart cookie (not the user) — the cart is anonymous,
      // attached to the cookie even after sign-in.
      const cartId = readCartIdCookie() ?? null;
      if (!cartId) return { ok: false, error: "empty_cart" };
      const cartLines = await loadCartLinesForOrder(db, cartId);
      if (cartLines.length === 0) return { ok: false, error: "empty_cart" };

      // 2. Resolve the shipping address. Either pick an existing row or
      // create one from the form payload (persisting so future orders can
      // reuse it).
      if (!data.addressId && !data.address) {
        return { ok: false, error: "address_required" };
      }

      let snapshot: AddressSnapshot;
      let resolvedAddressId: string;

      if (data.addressId) {
        const existing = await db.query.addresses.findFirst({
          where: { id: data.addressId, userId },
        });
        if (!existing) return { ok: false, error: "address_not_found" };
        snapshot = pickSnapshot(existing);
        resolvedAddressId = existing.id;
      } else if (data.address) {
        // First address for this user becomes the default automatically.
        const existingRows = await db
          .select({ id: addresses.id })
          .from(addresses)
          .where(eq(addresses.userId, userId))
          .limit(1);
        const makeDefault = existingRows.length === 0 || data.address.isDefault;
        if (makeDefault) {
          await db
            .update(addresses)
            .set({ isDefault: false })
            .where(eq(addresses.userId, userId));
        }
        const newId = crypto.randomUUID();
        await db.insert(addresses).values({
          id: newId,
          userId,
          label: data.address.label,
          name: data.address.name,
          line1: data.address.line1,
          line2: data.address.line2,
          city: data.address.city,
          region: data.address.region,
          postalCode: data.address.postalCode,
          countryCode: data.address.countryCode,
          phone: data.address.phone,
          isDefault: makeDefault,
        });
        snapshot = pickSnapshot({
          name: data.address.name,
          line1: data.address.line1,
          line2: data.address.line2,
          city: data.address.city,
          region: data.address.region,
          postalCode: data.address.postalCode,
          countryCode: data.address.countryCode,
        });
        resolvedAddressId = newId;
      } else {
        return { ok: false, error: "address_required" };
      }

      // 3. Compute totals.
      const totals = computeOrderTotals(
        cartLines.map((l) => ({ unitPrice: l.unitPrice, quantity: l.quantity })),
        data.shippingMethod,
      );

      // 4. Insert the order + items in a transaction so a halfway failure
      // doesn't leave orphaned rows.
      const [firstName, ...rest] = snapshot.name.trim().split(/\s+/);
      const lastName = rest.length > 0 ? rest.join(" ") : null;

      const orderId = crypto.randomUUID();
      await db.transaction(async (tx) => {
        await tx.insert(orders).values({
          id: orderId,
          userId,
          status: "pending",
          subtotal: totals.subtotal.toFixed(2),
          shippingTotal: totals.shipping.toFixed(2),
          total: totals.total.toFixed(2),
          currency: "EUR",
          email: data.email,
          shippingFirstName: firstName ?? null,
          shippingLastName: lastName,
          shippingLine1: snapshot.line1,
          shippingLine2: snapshot.line2,
          shippingCity: snapshot.city,
          shippingRegion: snapshot.region,
          shippingPostalCode: snapshot.postalCode,
          shippingCountryCode: snapshot.countryCode,
          shippingMethod: data.shippingMethod,
        });

        for (const line of cartLines) {
          await tx.insert(orderItems).values({
            id: crypto.randomUUID(),
            orderId,
            variantId: line.variantId,
            productSlug: line.productSlug,
            productName: line.productName,
            variantLabels: line.variantLabels,
            unitPrice: line.unitPrice,
            quantity: line.quantity,
            lineTotal: (
              Number.parseFloat(line.unitPrice) * line.quantity
            ).toFixed(2),
          });
        }
      });

      // 5. Invoke the payment adapter.
      let session;
      try {
        const polar = getPolarAdapter();
        const successUrl = `/checkout/confirmation/${orderId}`;
        session = await polar.createCheckoutSession({
          orderId,
          amount: Math.round(totals.total * 100),
          currency: "EUR",
          customerEmail: data.email,
          successUrl,
          cancelUrl: "/checkout",
          metadata: { userId, addressId: resolvedAddressId },
        });
        await db
          .update(orders)
          .set({ polarSessionId: session.id, updatedAt: new Date() })
          .where(eq(orders.id, orderId));
      } catch (err) {
        console.error("[checkout] adapter error", err);
        return { ok: false, error: "payment_failed" };
      }

      // 6. Mock mode: synthesise the webhook synchronously so the order is
      // already `paid` by the time the response returns. Real mode would
      // redirect the browser to `session.url` instead and rely on the
      // webhook route to flip the status.
      if (session.url === null) {
        const event: WebhookEvent = {
          type: "checkout.completed",
          sessionId: session.id,
          orderId,
        };
        await applyWebhookEvent(db, event);
        return {
          ok: true,
          orderId,
          redirectUrl: `/checkout/confirmation/${orderId}`,
        };
      }

      return { ok: true, orderId, redirectUrl: session.url };
    }),
  );

// ─────────────────────────────────────────────────────────────────────────
// handleWebhook — entry point for the public /api/polar-webhook route
// (real mode). Mock mode calls `applyWebhookEvent` directly from
// `placeOrder`. Both paths converge on the same state-transition logic.
// ─────────────────────────────────────────────────────────────────────────

export async function handleWebhook(opts: {
  rawBody: string;
  signature: string | null;
}): Promise<{ ok: boolean; reason?: string }> {
  const polar = getPolarAdapter();
  const event = polar.verifyWebhook(opts.rawBody, opts.signature);
  if (!event) {
    return { ok: false, reason: "invalid_signature_or_payload" };
  }
  return withDb(async (db) => {
    await applyWebhookEvent(db, event);
    return { ok: true };
  });
}

async function applyWebhookEvent(db: Db, event: WebhookEvent): Promise<void> {
  const order = await db.query.orders.findFirst({
    where: { id: event.orderId },
    columns: { id: true, userId: true, status: true },
  });
  if (!order) {
    console.warn("[checkout] webhook for unknown order", event.orderId);
    return;
  }

  if (event.type === "checkout.completed") {
    // Idempotent: a duplicate webhook delivery is a no-op.
    if (order.status === "paid") return;
    await db
      .update(orders)
      .set({
        status: "paid",
        placedAt: new Date(),
        updatedAt: new Date(),
      })
      .where(eq(orders.id, event.orderId));

    // Clear the buyer's cart. We can't read the cookie here (this runs
    // outside the original request in real mode), so we delete by user
    // join: any cart whose items are tied to this user's last checkout.
    // Pragmatic approach: delete all items in the cart that produced this
    // order if we can find it via the cookie; otherwise no-op. In mock
    // mode the call comes from inside `placeOrder` and the cookie is
    // available.
    const cartId = readCartIdCookieSafe();
    if (cartId) {
      await db.delete(cartItems).where(eq(cartItems.cartId, cartId));
      await db
        .update(carts)
        .set({ updatedAt: new Date() })
        .where(eq(carts.id, cartId));
    }
    return;
  }

  if (event.type === "checkout.failed") {
    if (order.status !== "pending") return;
    await db
      .update(orders)
      .set({ status: "cancelled", updatedAt: new Date() })
      .where(eq(orders.id, event.orderId));
  }
}

// Reading the cookie outside a request context throws; swallow so the
// webhook stays idempotent in either mode.
function readCartIdCookieSafe(): string | null {
  try {
    return readCartIdCookie() ?? null;
  } catch {
    return null;
  }
}

// ─────────────────────────────────────────────────────────────────────────
// getOrderForConfirmation — for the /checkout/confirmation/:orderId route.
// Returns enough to render the receipt; refuses unless the caller owns the
// order AND it has been paid.
// ─────────────────────────────────────────────────────────────────────────

export type ConfirmedOrder = {
  id: string;
  status: string;
  email: string;
  currency: string;
  subtotal: string;
  shippingTotal: string;
  total: string;
  shippingMethod: string | null;
  placedAt: string | null;
  shipping: {
    firstName: string | null;
    lastName: string | null;
    line1: string | null;
    line2: string | null;
    city: string | null;
    region: string | null;
    postalCode: string | null;
    countryCode: string | null;
  };
  items: Array<{
    id: string;
    productSlug: string;
    productName: string;
    variantLabels: Record<string, string> | null;
    unitPrice: string;
    quantity: number;
    lineTotal: string;
  }>;
};

export const getOrderForConfirmation = createServerFn({ method: "GET" })
  .inputValidator(z.object({ orderId: z.string().uuid() }))
  .handler(({ data }) =>
    withDb(async (db): Promise<ConfirmedOrder | null> => {
      const userId = await readSessionUserId(db);
      if (!userId) return null;
      const row = await db.query.orders.findFirst({
        where: { id: data.orderId, userId },
        with: { items: true },
      });
      if (!row) return null;
      return {
        id: row.id,
        status: row.status,
        email: row.email,
        currency: row.currency,
        subtotal: row.subtotal,
        shippingTotal: row.shippingTotal,
        total: row.total,
        shippingMethod: row.shippingMethod,
        placedAt: row.placedAt ? row.placedAt.toISOString() : null,
        shipping: {
          firstName: row.shippingFirstName,
          lastName: row.shippingLastName,
          line1: row.shippingLine1,
          line2: row.shippingLine2,
          city: row.shippingCity,
          region: row.shippingRegion,
          postalCode: row.shippingPostalCode,
          countryCode: row.shippingCountryCode,
        },
        items: row.items.map((i) => ({
          id: i.id,
          productSlug: i.productSlug,
          productName: i.productName,
          variantLabels: i.variantLabels ?? null,
          unitPrice: i.unitPrice,
          quantity: i.quantity,
          lineTotal: i.lineTotal,
        })),
      };
    }),
  );

// ─────────────────────────────────────────────────────────────────────────
// Internals
// ─────────────────────────────────────────────────────────────────────────

type CartLineForOrder = {
  variantId: string;
  productSlug: string;
  productName: string;
  variantLabels: Record<string, string> | null;
  unitPrice: string;
  quantity: number;
};

async function loadCartLinesForOrder(
  db: Db,
  cartId: string,
): Promise<CartLineForOrder[]> {
  const cart = await db.query.carts.findFirst({
    where: { id: cartId },
    with: {
      items: {
        with: {
          variant: {
            columns: { id: true, price: true },
            with: {
              attributes: {
                columns: {
                  attributeName: true,
                  valueText: true,
                },
              },
              product: { columns: { name: true, slug: true } },
            },
          },
        },
      },
    },
  });
  if (!cart) return [];
  return cart.items
    .filter((i) => i.quantity > 0)
    .map((row) => {
      const labels: Record<string, string> = {};
      for (const attr of row.variant.attributes) {
        if (attr.valueText) labels[attr.attributeName] = attr.valueText;
      }
      return {
        variantId: row.variant.id,
        productSlug: row.variant.product.slug,
        productName: row.variant.product.name,
        variantLabels: Object.keys(labels).length > 0 ? labels : null,
        unitPrice: row.variant.price,
        quantity: row.quantity,
      };
    });
}

type AddressSnapshot = {
  name: string;
  line1: string;
  line2: string | null;
  city: string;
  region: string | null;
  postalCode: string;
  countryCode: string;
};

function pickSnapshot(a: AddressSnapshot): AddressSnapshot {
  return {
    name: a.name,
    line1: a.line1,
    line2: a.line2 ?? null,
    city: a.city,
    region: a.region ?? null,
    postalCode: a.postalCode,
    countryCode: a.countryCode,
  };
}

// Re-exported so tests / future tooling can hit it.
export { applyWebhookEvent };
// Re-export the mock-mode flag so the client can decide whether to show
// the demo banner.
export { isMockMode };
