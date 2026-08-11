import "server-only";

import Stripe from "stripe";
import { PLAN_DETAILS, isSelfServePlan, planFromValue } from "@/lib/plans";
import { SubscriptionTier } from "@/types";

let stripeClient: Stripe | null = null;

export function getStripe() {
  if (!process.env.STRIPE_SECRET_KEY) {
    return null;
  }

  if (!stripeClient) {
    stripeClient = new Stripe(process.env.STRIPE_SECRET_KEY, {
      apiVersion: "2026-05-27.dahlia",
    });
  }

  return stripeClient;
}

export function getStripeServer(): Stripe {
  const stripe = getStripe();

  if (!stripe) {
    throw new Error("STRIPE_SECRET_KEY is not configured.");
  }

  return stripe;
}

export function getStripePriceId(plan: SubscriptionTier) {
  if (!isSelfServePlan(plan)) {
    return undefined;
  }

  const envKey = PLAN_DETAILS[plan].stripePriceEnv;

  if (!envKey) {
    return undefined;
  }

  return process.env[envKey];
}

export function getPlanFromStripePriceId(priceId?: string | null) {
  if (!priceId) {
    return SubscriptionTier.Starter;
  }

  const entry = Object.values(PLAN_DETAILS).find(
    (plan) => plan.stripePriceEnv && process.env[plan.stripePriceEnv] === priceId,
  );

  return entry?.name || SubscriptionTier.Starter;
}

export { planFromValue };
