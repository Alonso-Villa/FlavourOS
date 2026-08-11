"use client";

import { loadStripe, Stripe } from "@stripe/stripe-js";

const stripePromises = new Map<string, Promise<Stripe | null>>();

export function getStripePromiseForConnectedAccount(accountId: string) {
  const publishableKey = process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY;

  if (!publishableKey) {
    return Promise.resolve(null);
  }

  const existing = stripePromises.get(accountId);

  if (existing) {
    return existing;
  }

  const promise = loadStripe(publishableKey, {
    stripeAccount: accountId,
  });
  stripePromises.set(accountId, promise);

  return promise;
}
