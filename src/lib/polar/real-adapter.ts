import type {
  CheckoutSession,
  CheckoutSessionInput,
  PolarAdapter,
  WebhookEvent,
} from "./adapter";

// RealPolarAdapter — stub. Wire this up by:
//   1. `pnpm add @polar-sh/sdk`
//   2. Replace the throw below with a real `polar.checkouts.custom.create({...})` call.
//   3. Implement `verifyWebhook` using Polar's HMAC scheme + POLAR_WEBHOOK_SECRET.
//   4. Set POLAR_MODE=real in wrangler.jsonc vars and POLAR_API_KEY in secrets.
// Until then this adapter throws so a misconfigured deploy fails loudly
// instead of silently no-oping.
export class RealPolarAdapter implements PolarAdapter {
  async createCheckoutSession(
    _input: CheckoutSessionInput,
  ): Promise<CheckoutSession> {
    throw new Error(
      "RealPolarAdapter is not implemented. Set POLAR_MODE=mock or wire up @polar-sh/sdk.",
    );
  }

  verifyWebhook(_rawBody: string, _signature: string | null): WebhookEvent | null {
    throw new Error(
      "RealPolarAdapter is not implemented. Set POLAR_MODE=mock or wire up @polar-sh/sdk.",
    );
  }
}
