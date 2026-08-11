import {
  getSubscriptionGrantedPlan,
  hasActivePaymentSubscription,
  restaurantHasWebPaymentEntitlement,
} from "@/lib/subscription-access";
import { SubscriptionTier } from "@/types";
import { describe, expect, it } from "vitest";

describe("web-payment entitlement", () => {
  it("requires an active or trialing subscription", () => {
    expect(hasActivePaymentSubscription("active")).toBe(true);
    expect(hasActivePaymentSubscription("trialing")).toBe(true);
    expect(hasActivePaymentSubscription("past_due")).toBe(false);
    expect(hasActivePaymentSubscription("unpaid")).toBe(false);
  });

  it("never grants the selected paid plan for an unpaid subscription", () => {
    expect(
      getSubscriptionGrantedPlan(
        SubscriptionTier.Premium,
        "incomplete",
      ),
    ).toBe(SubscriptionTier.Starter);
    expect(
      getSubscriptionGrantedPlan(
        SubscriptionTier.Premium,
        "unpaid",
      ),
    ).toBe(SubscriptionTier.Starter);
    expect(
      getSubscriptionGrantedPlan(
        SubscriptionTier.Premium,
        "active",
      ),
    ).toBe(SubscriptionTier.Premium);
  });

  it("permits active Premium and higher restaurants", () => {
    expect(
      restaurantHasWebPaymentEntitlement({
        plan: SubscriptionTier.Premium,
        subscriptionStatus: "active",
        isActive: true,
      }),
    ).toBe(true);
    expect(
      restaurantHasWebPaymentEntitlement({
        plan: SubscriptionTier.Enterprise,
        subscriptionStatus: "trialing",
        isActive: true,
      }),
    ).toBe(true);
  });

  it("denies lower tiers, suspended restaurants, and delinquent plans", () => {
    expect(
      restaurantHasWebPaymentEntitlement({
        plan: SubscriptionTier.Growth,
        subscriptionStatus: "active",
        isActive: true,
      }),
    ).toBe(false);
    expect(
      restaurantHasWebPaymentEntitlement({
        plan: SubscriptionTier.Premium,
        subscriptionStatus: "active",
        isActive: false,
      }),
    ).toBe(false);
    expect(
      restaurantHasWebPaymentEntitlement({
        plan: SubscriptionTier.Premium,
        subscriptionStatus: "past_due",
        isActive: true,
      }),
    ).toBe(false);
  });
});
