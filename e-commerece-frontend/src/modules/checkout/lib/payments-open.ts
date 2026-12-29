import type { PaymentConfig } from "../types/checkout";

// Can a shopper paying in this currency pay online right now? Mirrors the server's rule
// (payments/payment-rules.ts): AUD → Square or PayPal, other currencies → Stripe or PayPal,
// counting only providers whose keys are set on the server. The server still decides at payment
// time; this only stops shoppers reaching a checkout they can't finish.
export function paymentsOpenFor(config: PaymentConfig, currencyCode: string): boolean {
  if (config.paypal) return true;
  return currencyCode === "AUD" ? !!config.square : !!config.stripe;
}
