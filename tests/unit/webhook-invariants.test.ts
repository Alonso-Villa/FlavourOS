import {
  assertConnectedPaymentOrder,
  assertSucceededPaymentMatchesOrder,
  normalizeStripeWebhookAction,
  shouldApplyPaymentIntentFailure,
  stripeWebhookActionRequiresConnectedAccount,
} from "@/lib/stripe/webhook-invariants";
import { describe, expect, it } from "vitest";

const paidOrder = {
  restaurantId: "restaurant_1",
  amounts: {
    currency: "usd",
    total: 2_978,
  },
  payment: {
    connectedAccountId: "acct_restaurant_1",
    paymentIntentId: "pi_order_1",
  },
};

describe("Stripe webhook invariants", () => {
  it.each([
    ["checkout.session.completed", "subscription"],
    ["customer.subscription.updated", "subscription"],
    ["account.updated", "connect_account"],
    ["capability.updated", "connect_account"],
    ["payment_intent.succeeded", "payment_succeeded"],
    ["payment_intent.payment_failed", "payment_failed"],
    ["payment_intent.canceled", "payment_cancelled"],
    ["charge.refunded", "refund_updated"],
    ["charge.refund.updated", "refund_updated"],
    ["refund.updated", "refund_updated"],
    ["payment_intent.created", "ignored"],
  ] as const)("normalizes %s to %s", (eventType, action) => {
    expect(normalizeStripeWebhookAction(eventType)).toBe(action);
  });

  it("accepts a connected-account payment only for its exact order", () => {
    expect(() =>
      assertSucceededPaymentMatchesOrder({
        order: paidOrder,
        eventAccountId: "acct_restaurant_1",
        metadataRestaurantId: "restaurant_1",
        paymentIntentId: "pi_order_1",
        currency: "USD",
        amountReceived: 2_978,
      }),
    ).not.toThrow();
  });

  it.each([
    ["missing account", null, "restaurant_1", "pi_order_1"],
    ["wrong account", "acct_other", "restaurant_1", "pi_order_1"],
    [
      "wrong restaurant",
      "acct_restaurant_1",
      "restaurant_2",
      "pi_order_1",
    ],
    [
      "wrong PaymentIntent",
      "acct_restaurant_1",
      "restaurant_1",
      "pi_other",
    ],
  ])(
    "rejects a webhook with %s",
    (_label, eventAccountId, restaurantId, paymentIntentId) => {
      expect(() =>
        assertConnectedPaymentOrder({
          order: paidOrder,
          eventAccountId,
          metadataRestaurantId: restaurantId,
          paymentIntentId,
        }),
      ).toThrow();
    },
  );

  it("rejects a browser/order amount that does not match Stripe capture", () => {
    expect(() =>
      assertSucceededPaymentMatchesOrder({
        order: paidOrder,
        eventAccountId: "acct_restaurant_1",
        metadataRestaurantId: "restaurant_1",
        paymentIntentId: "pi_order_1",
        currency: "usd",
        amountReceived: 2_977,
      }),
    ).toThrow("Payment amount or currency verification failed.");
  });

  it("rejects a currency mismatch even when the numeric amount matches", () => {
    expect(() =>
      assertSucceededPaymentMatchesOrder({
        order: paidOrder,
        eventAccountId: "acct_restaurant_1",
        metadataRestaurantId: "restaurant_1",
        paymentIntentId: "pi_order_1",
        currency: "eur",
        amountReceived: 2_978,
      }),
    ).toThrow("Payment amount or currency verification failed.");
  });

  it("allows refund reconciliation without PaymentIntent metadata, but never without account ownership", () => {
    expect(() =>
      assertConnectedPaymentOrder({
        order: paidOrder,
        eventAccountId: "acct_restaurant_1",
      }),
    ).not.toThrow();
    expect(() =>
      assertConnectedPaymentOrder({
        order: paidOrder,
        eventAccountId: null,
      }),
    ).toThrow("Connected payment ownership check failed.");
  });

  it.each([
    "connect_account",
    "payment_succeeded",
    "payment_failed",
    "payment_cancelled",
    "refund_updated",
  ] as const)("requires connected-account context for %s", (action) => {
    expect(stripeWebhookActionRequiresConnectedAccount(action)).toBe(true);
  });

  it("never lets a delayed failure or cancellation regress a paid order", () => {
    const paid = {
      ...paidOrder,
      fulfillmentStatus: "submitted",
      payment: {
        ...paidOrder.payment,
        status: "paid",
      },
    };

    expect(shouldApplyPaymentIntentFailure(paid, "failed")).toBe(false);
    expect(shouldApplyPaymentIntentFailure(paid, "cancelled")).toBe(false);
  });

  it("allows a failure on a draft but never after kitchen fulfillment advances", () => {
    expect(
      shouldApplyPaymentIntentFailure(
        {
          ...paidOrder,
          fulfillmentStatus: "draft",
          payment: {
            ...paidOrder.payment,
            status: "processing",
          },
        },
        "failed",
      ),
    ).toBe(true);
    expect(
      shouldApplyPaymentIntentFailure(
        {
          ...paidOrder,
          fulfillmentStatus: "preparing",
          payment: {
            ...paidOrder.payment,
            status: "processing",
          },
        },
        "failed",
      ),
    ).toBe(false);
  });

  it("does not downgrade a cancelled payment to a late failed attempt", () => {
    expect(
      shouldApplyPaymentIntentFailure(
        {
          ...paidOrder,
          fulfillmentStatus: "cancelled",
          payment: {
            ...paidOrder.payment,
            status: "cancelled",
          },
        },
        "failed",
      ),
    ).toBe(false);
  });
});
