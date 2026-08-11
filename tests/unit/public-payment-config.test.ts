import { getPublicPaymentConfig } from "@/lib/orders/public-payment-config";
import {
  SubscriptionTier,
  type Restaurant,
} from "@/types";
import { describe, expect, it } from "vitest";

function restaurant(
  values: Partial<Restaurant> = {},
): Restaurant {
  return {
    id: "restaurant_1",
    ownerId: "owner_1",
    slug: "restaurant-one",
    name: "Restaurant One",
    logo: "",
    coverImage: "",
    primaryColor: "#000000",
    secondaryColor: "#ffffff",
    fontFamily: "sans-serif",
    menuStyle: "minimal",
    description: "",
    plan: SubscriptionTier.Premium,
    subscriptionStatus: "active",
    ordering: {
      tableOrdersEnabled: true,
      paymentMode: "pay_online_required",
    },
    defaultCurrency: "USD",
    stripeConnect: {
      accountId: "acct_secret_never_public",
      status: "active",
      chargesEnabled: true,
      payoutsEnabled: true,
      detailsSubmitted: true,
      currentlyDue: [],
      eventuallyDue: [],
      pastDue: [],
      defaultCurrency: "USD",
      paymentsEnabled: true,
      acceptTips: true,
      testMode: true,
    },
    isActive: true,
    createdAt: "2026-01-01",
    updatedAt: "2026-01-01",
    ...values,
  };
}

describe("public restaurant payment configuration", () => {
  it("exposes online checkout only for an active entitled Connect account", () => {
    expect(getPublicPaymentConfig(restaurant())).toEqual({
      onlinePaymentsAvailable: true,
      acceptTips: true,
      paymentMode: "pay_online_required",
      currency: "usd",
      serviceFeeBps: 0,
      tax: undefined,
    });
  });

  it.each([
    [
      "disconnected",
      {
        stripeConnect: undefined,
      },
    ],
    [
      "charges disabled",
      {
        stripeConnect: {
          ...restaurant().stripeConnect!,
          chargesEnabled: false,
        },
      },
    ],
    [
      "restricted",
      {
        stripeConnect: {
          ...restaurant().stripeConnect!,
          status: "restricted" as const,
        },
      },
    ],
    [
      "payments disabled",
      {
        stripeConnect: {
          ...restaurant().stripeConnect!,
          paymentsEnabled: false,
        },
      },
    ],
    [
      "downgraded",
      {
        plan: SubscriptionTier.Growth,
        subscriptionPlan: SubscriptionTier.Growth,
      },
    ],
    [
      "past due",
      {
        subscriptionStatus: "past_due" as const,
      },
    ],
  ])("falls back to pay-at-restaurant when %s", (_label, values) => {
    const config = getPublicPaymentConfig(restaurant(values));

    expect(config.onlinePaymentsAvailable).toBe(false);
    expect(config.acceptTips).toBe(false);
    expect(config.paymentMode).toBe("pay_at_restaurant");
  });

  it("preserves an optional online-payment choice when Stripe is available", () => {
    const config = getPublicPaymentConfig(
      restaurant({
        ordering: {
          tableOrdersEnabled: true,
          paymentMode: "pay_online_optional",
        },
      }),
    );

    expect(config.onlinePaymentsAvailable).toBe(true);
    expect(config.paymentMode).toBe("pay_online_optional");
  });

  it("normalizes only safe display currency, fee, and tax values", () => {
    expect(
      getPublicPaymentConfig(
        restaurant({
          defaultCurrency: "not-a-currency",
          stripeConnect: {
            ...restaurant().stripeConnect!,
            defaultCurrency: undefined,
          },
          serviceFeeBps: 20_000,
          tax: {
            enabled: true,
            rateBps: -200,
            label: "",
            pricesIncludeTax: true,
          },
        }),
      ),
    ).toMatchObject({
      currency: "usd",
      serviceFeeBps: 10_000,
      tax: {
        enabled: true,
        rateBps: 0,
        label: "Tax",
        pricesIncludeTax: true,
      },
    });
  });
});
