// PolarAdapter — abstract surface for the payment provider. Two
// implementations exist: a MockAdapter (default, no network) that auto-
// approves synchronously, and a RealAdapter stub that will call Polar.sh
// once we wire it up. Both speak the same shape so swapping is a config
// change, not a code change.

export type CheckoutSessionInput = {
  orderId: string;
  // Total in minor units (cents). Polar uses minor units; the mock follows
  // suit so the call site is identical.
  amount: number;
  currency: string; // "EUR"
  customerEmail: string;
  successUrl: string;
  cancelUrl: string;
  metadata: Record<string, string>;
};

export type CheckoutSession = {
  id: string;
  // Where to send the browser to complete payment. Null when the adapter
  // approved synchronously (mock mode); the caller then short-circuits and
  // redirects straight to `successUrl`.
  url: string | null;
};

export type WebhookEvent =
  | { type: "checkout.completed"; sessionId: string; orderId: string }
  | {
      type: "checkout.failed";
      sessionId: string;
      orderId: string;
      reason?: string;
    };

export interface PolarAdapter {
  createCheckoutSession(input: CheckoutSessionInput): Promise<CheckoutSession>;
  verifyWebhook(
    rawBody: string,
    signature: string | null,
  ): WebhookEvent | null;
}
