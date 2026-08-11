import {
  Restaurant,
  SubscriptionRecord,
  SubscriptionStatus,
  SubscriptionTier,
} from "@/types";
import { canUseOperationsWebPayments } from "@/lib/plans";

const DASHBOARD_ACCESS_STATUSES: Array<SubscriptionRecord["status"]> = [
  "active",
  "trialing",
  "past_due",
];

export function hasDashboardAccess(
  subscription: Pick<SubscriptionRecord, "status"> | null | undefined,
) {
  return Boolean(
    subscription && DASHBOARD_ACCESS_STATUSES.includes(subscription.status),
  );
}

const PAYMENT_ELIGIBLE_STATUSES: SubscriptionStatus[] = ["active", "trialing"];

/**
 * New customer payments are intentionally stricter than dashboard access.
 * A past-due restaurant can still see and fulfill existing orders, but it
 * cannot create new connected-account charges until billing is current.
 */
export function hasActivePaymentSubscription(
  status: SubscriptionStatus | null | undefined,
) {
  return Boolean(status && PAYMENT_ELIGIBLE_STATUSES.includes(status));
}

export function getSubscriptionGrantedPlan(
  plan: SubscriptionTier,
  status: SubscriptionStatus,
) {
  return hasActivePaymentSubscription(status)
    ? plan
    : SubscriptionTier.Starter;
}

export function restaurantHasWebPaymentEntitlement(
  restaurant: Pick<
    Restaurant,
    "plan" | "subscriptionPlan" | "subscriptionStatus" | "isActive"
  >,
  subscription?: Pick<SubscriptionRecord, "plan" | "status"> | null,
) {
  const plan =
    subscription?.plan || restaurant.subscriptionPlan || restaurant.plan;
  const status = subscription?.status || restaurant.subscriptionStatus;

  return (
    restaurant.isActive !== false &&
    canUseOperationsWebPayments(plan) &&
    hasActivePaymentSubscription(status)
  );
}
