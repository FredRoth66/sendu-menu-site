// Browser-side Stripe.js singleton for the ordering checkout (PaymentElement).
// loadStripe() should only ever be called once per publishable key, so this
// module caches the promise instead of re-loading it on every render.
import { loadStripe, type Stripe } from "@stripe/stripe-js";

let stripePromise: Promise<Stripe | null> | null = null;

export function getStripe(): Promise<Stripe | null> {
  if (!stripePromise) {
    const key = process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY;
    stripePromise = key ? loadStripe(key) : Promise.resolve(null);
  }
  return stripePromise;
}
