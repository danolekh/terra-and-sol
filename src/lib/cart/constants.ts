// Cart-wide constants shared between server payload builders and UI.

export const FREE_SHIPPING_THRESHOLD = 100;

// Rolling cookie lifetime + matching db expiresAt for anonymous carts.
export const CART_TTL_SECONDS = 60 * 60 * 24 * 30; // 30 days
