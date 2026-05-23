import type {
  CheckoutSession,
  CheckoutSessionInput,
  PolarAdapter,
  WebhookEvent,
} from "./adapter";

// MockPolarAdapter — runs entirely in-process, no HTTP, no card data. The
// caller (`placeOrder`) detects the null url and synthesises a
// `checkout.completed` event through the same `handleWebhook` code path
// the real adapter would hit.
//
// The signature is a plain string ("mock") because the only caller in mock
// mode is `placeOrder` itself running locally; there's no transport between
// signer and verifier.
export class MockPolarAdapter implements PolarAdapter {
  async createCheckoutSession(
    _input: CheckoutSessionInput,
  ): Promise<CheckoutSession> {
    return { id: crypto.randomUUID(), url: null };
  }

  verifyWebhook(rawBody: string, _signature: string | null): WebhookEvent | null {
    try {
      const parsed = JSON.parse(rawBody) as WebhookEvent;
      if (
        parsed?.type === "checkout.completed" ||
        parsed?.type === "checkout.failed"
      ) {
        return parsed;
      }
      return null;
    } catch {
      return null;
    }
  }
}
