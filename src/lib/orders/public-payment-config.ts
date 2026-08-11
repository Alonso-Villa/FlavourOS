import { restaurantHasWebPaymentEntitlement } from "@/lib/subscription-access";
import type {
  Restaurant,
  RestaurantPublicPaymentConfig,
} from "@/types";

function safeRateBps(value: unknown) {
  const numeric = Number(value);

  if (!Number.isFinite(numeric)) {
    return 0;
  }

  return Math.max(0, Math.min(10_000, Math.round(numeric)));
}

/**
 * Produces only payment settings that are safe for the public menu. When
 * Stripe or the subscription is unavailable, checkout deliberately falls
 * back to pay-at-restaurant so a stale "online required" setting cannot
 * strand the guest with no way to submit their order.
 */
export function getPublicPaymentConfig(
  restaurant: Restaurant,
): RestaurantPublicPaymentConfig {
  const connect = restaurant.stripeConnect;
  const onlinePaymentsAvailable = Boolean(
    restaurantHasWebPaymentEntitlement(restaurant) &&
      connect?.paymentsEnabled &&
      connect.chargesEnabled &&
      connect.status === "active",
  );
  const configuredCurrency = (
    connect?.defaultCurrency ||
    restaurant.defaultCurrency ||
    "usd"
  ).toLowerCase();
  const currency = /^[a-z]{3}$/.test(configuredCurrency)
    ? configuredCurrency
    : "usd";
  const configuredPaymentMode =
    restaurant.ordering?.paymentMode || "pay_at_restaurant";

  return {
    onlinePaymentsAvailable,
    acceptTips:
      onlinePaymentsAvailable && Boolean(connect?.acceptTips),
    paymentMode: onlinePaymentsAvailable
      ? configuredPaymentMode
      : "pay_at_restaurant",
    currency,
    serviceFeeBps: safeRateBps(restaurant.serviceFeeBps),
    tax: restaurant.tax
      ? {
          enabled: Boolean(restaurant.tax.enabled),
          rateBps: safeRateBps(restaurant.tax.rateBps),
          label: restaurant.tax.label || "Tax",
          pricesIncludeTax: Boolean(restaurant.tax.pricesIncludeTax),
        }
      : undefined,
  };
}
