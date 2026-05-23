import { createServerFn } from "@tanstack/react-start";
import { sql, eq, and } from "drizzle-orm";
import * as z from "zod";
import { withDb } from "#/db/with-db.server";
import type { Db } from "#/db/with-db.server";
import { cartItems, carts } from "#/db/schema";
import { readCartIdCookie, writeCartIdCookie } from "#/lib/cart-cookie";
import { CART_TTL_SECONDS } from "#/lib/cart/constants";
import { parsePrice } from "#/lib/format";
import {
  attrsToRecord,
  normalizeAttrValue,
  pickImage,
} from "#/lib/variant-match";
import {
  flattenImage,
  imageWith,
  toCardImage,
  type CardImage,
  type ProductImage,
  type RawImage,
} from "#/lib/loaders/images";

export type CartLineLabel = { label: string; value: string };

export type CartLine = {
  id: string;
  variantId: string;
  /** Variant SKU — routes the cart's product Link to the exact variant page. */
  sku: string;
  productId: string;
  productSlug: string;
  name: string;
  variantLabels: CartLineLabel[];
  // Normalized attribute selections for this variant. Retained for display
  // purposes; PDP routing uses `sku` (per-SKU URL).
  variantAttributes: Record<string, string>;
  image: CardImage | null;
  unitPrice: string; // raw decimal string from drizzle, e.g. "45.00"
  quantity: number;
  lineTotal: number;
};

export type CartPayload = {
  id: string | null;
  items: CartLine[];
  itemCount: number;
  subtotal: number;
};

const EMPTY_CART: CartPayload = {
  id: null,
  items: [],
  itemCount: 0,
  subtotal: 0,
};

// Title-case an attribute name like "color" → "Color", "neck_size" → "Neck Size".
function titleCase(name: string): string {
  return name
    .replace(/[_-]+/g, " ")
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(" ");
}

async function loadCartPayload(
  db: Db,
  cartId: string,
): Promise<CartPayload | null> {
  const cart = await db.query.carts.findFirst({
    where: { id: cartId },
    with: {
      items: {
        with: {
          variant: {
            columns: { id: true, price: true, sku: true },
            with: {
              attributes: {
                columns: {
                  attributeName: true,
                  valueText: true,
                  valueBoolean: true,
                  valueNumeric: true,
                },
              },
              product: {
                columns: { id: true, name: true, slug: true },
                with: {
                  images: { with: imageWith },
                },
              },
            },
          },
        },
      },
    },
  });

  if (!cart) return null;

  const sortedItems = [...cart.items].sort(
    (a, b) => a.createdAt.getTime() - b.createdAt.getTime(),
  );

  const items: CartLine[] = sortedItems.map((row) => {
    const { variant } = row;
    const product = variant.product;
    const images: ProductImage[] = product.images.map((i) =>
      flattenImage(i as unknown as RawImage),
    );
    const selections = attrsToRecord(variant.attributes);
    const hero = pickImage(images, "hero", selections);

    const variantLabels: CartLineLabel[] = variant.attributes
      .filter((a) => a.valueBoolean === null)
      .map((a) => ({
        label: titleCase(a.attributeName),
        value: normalizeAttrValue(a),
      }))
      .filter((l) => l.value.length > 0);

    const unitPrice = variant.price;
    const lineTotal = parsePrice(unitPrice) * row.quantity;

    return {
      id: row.id,
      variantId: variant.id,
      sku: variant.sku,
      productId: product.id,
      productSlug: product.slug,
      name: product.name,
      variantLabels,
      variantAttributes: selections,
      image: toCardImage(hero),
      unitPrice,
      quantity: row.quantity,
      lineTotal,
    };
  });

  const subtotal = items.reduce((s, i) => s + i.lineTotal, 0);
  const itemCount = items.reduce((s, i) => s + i.quantity, 0);

  return { id: cart.id, items, itemCount, subtotal };
}

function nextExpiry(): Date {
  return new Date(Date.now() + CART_TTL_SECONDS * 1000);
}

async function ensureCart(db: Db): Promise<string> {
  const existing = readCartIdCookie();
  if (existing) {
    const row = await db.query.carts.findFirst({
      where: { id: existing },
      columns: { id: true },
    });
    if (row) {
      writeCartIdCookie(existing); // roll the cookie maxAge forward
      return existing;
    }
  }
  const id = crypto.randomUUID();
  await db.insert(carts).values({
    id,
    expiresAt: nextExpiry(),
  });
  writeCartIdCookie(id);
  return id;
}

async function touchCart(db: Db, cartId: string) {
  await db
    .update(carts)
    .set({ updatedAt: new Date(), expiresAt: nextExpiry() })
    .where(eq(carts.id, cartId));
}

export const getCart = createServerFn({ method: "GET" }).handler(() =>
  withDb(async (db) => {
    const id = readCartIdCookie();
    if (!id) return EMPTY_CART;
    const payload = await loadCartPayload(db, id);
    return payload ?? EMPTY_CART;
  }),
);

const variantIdSchema = z.object({ variantId: z.string().uuid() });
const variantQtySchema = variantIdSchema.extend({
  quantity: z.number().int().min(1).max(99),
});

export const addCartItem = createServerFn({ method: "POST" })
  .inputValidator(variantQtySchema)
  .handler(({ data }) =>
    withDb(async (db) => {
      const cartId = await ensureCart(db);
      await db
        .insert(cartItems)
        .values({
          id: crypto.randomUUID(),
          cartId,
          variantId: data.variantId,
          quantity: data.quantity,
        })
        .onConflictDoUpdate({
          target: [cartItems.cartId, cartItems.variantId],
          set: {
            quantity: sql`${cartItems.quantity} + ${data.quantity}`,
            updatedAt: new Date(),
          },
        });
      await touchCart(db, cartId);
      const payload = await loadCartPayload(db, cartId);
      return payload ?? EMPTY_CART;
    }),
  );

export const updateCartItem = createServerFn({ method: "POST" })
  .inputValidator(
    variantIdSchema.extend({ quantity: z.number().int().min(0).max(99) }),
  )
  .handler(({ data }) =>
    withDb(async (db) => {
      const cartId = readCartIdCookie();
      if (!cartId) return EMPTY_CART;

      if (data.quantity <= 0) {
        await db
          .delete(cartItems)
          .where(
            and(
              eq(cartItems.cartId, cartId),
              eq(cartItems.variantId, data.variantId),
            ),
          );
      } else {
        await db
          .update(cartItems)
          .set({ quantity: data.quantity, updatedAt: new Date() })
          .where(
            and(
              eq(cartItems.cartId, cartId),
              eq(cartItems.variantId, data.variantId),
            ),
          );
      }
      await touchCart(db, cartId);
      const payload = await loadCartPayload(db, cartId);
      return payload ?? EMPTY_CART;
    }),
  );

export const removeCartItem = createServerFn({ method: "POST" })
  .inputValidator(variantIdSchema)
  .handler(({ data }) =>
    withDb(async (db) => {
      const cartId = readCartIdCookie();
      if (!cartId) return EMPTY_CART;
      await db
        .delete(cartItems)
        .where(
          and(
            eq(cartItems.cartId, cartId),
            eq(cartItems.variantId, data.variantId),
          ),
        );
      await touchCart(db, cartId);
      const payload = await loadCartPayload(db, cartId);
      return payload ?? EMPTY_CART;
    }),
  );

export const clearCart = createServerFn({ method: "POST" }).handler(() =>
  withDb(async (db) => {
    const cartId = readCartIdCookie();
    if (!cartId) return EMPTY_CART;
    await db.delete(cartItems).where(eq(cartItems.cartId, cartId));
    await touchCart(db, cartId);
    return { id: cartId, items: [], itemCount: 0, subtotal: 0 };
  }),
);
