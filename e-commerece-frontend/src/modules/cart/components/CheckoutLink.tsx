"use client";

import Link from "next/link";
import { usePaymentsOpen } from "@/modules/checkout/hooks/usePaymentsOpen";
import type { CartView } from "../types/cart";

// The big "Checkout" button. Greyed out (with the reason nearby) while something in the bag
// needs fixing, so nobody reaches the checkout with a bag that can't be bought. Also greyed out
// while the shop has no online payment for this currency (no provider keys on the server yet);
// it opens by itself once the keys are added.
export function CheckoutLink({ cart, onNavigate }: { cart: CartView; onNavigate?: () => void }) {
  const paymentsOpen = usePaymentsOpen(cart.currencyCode);
  const base =
    "flex h-14 w-full items-center justify-center text-sm font-medium uppercase tracking-wider text-white";
  if (!cart.canCheckout || paymentsOpen === false) {
    return (
      <>
        <span aria-disabled="true" className={`${base} cursor-not-allowed bg-black opacity-40`}>
          Checkout
        </span>
        {paymentsOpen === false && <PaymentsClosedNote onNavigate={onNavigate} />}
      </>
    );
  }
  return (
    <Link href="/checkout" onClick={onNavigate} className={`${base} bg-black transition hover:bg-gold`}>
      Checkout
    </Link>
  );
}

export function PaymentsClosedNote({ onNavigate }: { onNavigate?: () => void }) {
  return (
    <p className="rounded-sm border border-amber-200 bg-amber-50 px-4 py-3 text-center text-sm text-amber-800">
      Online payment is coming soon. To order now,{" "}
      <Link href="/pages/contact-us" onClick={onNavigate} className="underline underline-offset-4">
        contact us
      </Link>{" "}
      and we&apos;ll help you.
    </p>
  );
}
