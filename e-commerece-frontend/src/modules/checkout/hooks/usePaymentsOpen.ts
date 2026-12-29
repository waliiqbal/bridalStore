"use client";

import { useEffect, useState } from "react";
import { getPaymentConfig } from "../api/checkout.api";
import { paymentsOpenFor } from "../lib/payments-open";
import type { PaymentConfig } from "../types/checkout";

// Asked once per page load and shared by the bag panel, the bag page and the checkout
let request: Promise<PaymentConfig | null> | null = null;
function loadConfig() {
  // If the question itself fails, don't block shopping over it (the server still checks at payment)
  request ??= getPaymentConfig().catch(() => null);
  return request;
}

// true = online payment works for this currency, false = it doesn't (yet), null = still asking
export function usePaymentsOpen(currencyCode: string | undefined): boolean | null {
  const [config, setConfig] = useState<PaymentConfig | null | undefined>(undefined);

  useEffect(() => {
    let current = true;
    loadConfig().then((value) => current && setConfig(value));
    return () => {
      current = false;
    };
  }, []);

  if (config === undefined || !currencyCode) return null;
  return config === null ? true : paymentsOpenFor(config, currencyCode);
}
