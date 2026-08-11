import {
  isKitchenActionable,
  isValidFulfillmentTransition,
  isValidPaymentTransition,
  getPreparedOrderCancellationDecision,
  normalizeFulfillmentStatus,
  normalizePaymentStatus,
} from "@/lib/orders/order-status";
import type {
  OrderFulfillmentStatus,
  OrderPaymentStatus,
  RestaurantOrderStatus,
} from "@/types";
import { describe, expect, it } from "vitest";

describe("order status compatibility", () => {
  it("normalizes legacy kitchen and pay-at-restaurant states", () => {
    expect(
      normalizeFulfillmentStatus({ legacyStatus: "new" }),
    ).toBe("submitted");
    expect(
      normalizeFulfillmentStatus({ legacyStatus: "ready_for_checkout" }),
    ).toBe("served");
    expect(normalizePaymentStatus({ legacyStatus: "paid" })).toBe("paid");
    expect(normalizePaymentStatus({ legacyStatus: "preparing" })).toBe(
      "not_required",
    );
  });

  it.each([
    ["new", "submitted", "not_required"],
    ["preparing", "preparing", "not_required"],
    ["ready", "ready", "not_required"],
    ["ready_for_checkout", "served", "not_required"],
    ["paid", "served", "paid"],
    ["completed", "completed", "paid"],
    ["cancelled", "cancelled", "cancelled"],
    ["abandoned", "expired", "cancelled"],
  ] as Array<
    [RestaurantOrderStatus, OrderFulfillmentStatus, OrderPaymentStatus]
  >)(
    "maps legacy %s to fulfillment %s and payment %s",
    (legacyStatus, fulfillmentStatus, paymentStatus) => {
      expect(normalizeFulfillmentStatus({ legacyStatus })).toBe(
        fulfillmentStatus,
      );
      expect(normalizePaymentStatus({ legacyStatus })).toBe(paymentStatus);
    },
  );

  it("prefers explicit payment and fulfillment states", () => {
    expect(
      normalizeFulfillmentStatus({
        legacyStatus: "new",
        fulfillmentStatus: "draft",
      }),
    ).toBe("draft");
    expect(
      normalizePaymentStatus({
        legacyStatus: "paid",
        paymentStatus: "awaiting_payment",
      }),
    ).toBe("awaiting_payment");
  });

  it("allows only forward fulfillment transitions", () => {
    expect(isValidFulfillmentTransition("draft", "submitted")).toBe(true);
    expect(isValidFulfillmentTransition("submitted", "preparing")).toBe(true);
    expect(isValidFulfillmentTransition("preparing", "ready")).toBe(true);
    expect(isValidFulfillmentTransition("ready", "completed")).toBe(true);
    expect(isValidFulfillmentTransition("completed", "preparing")).toBe(false);
    expect(isValidFulfillmentTransition("expired", "submitted")).toBe(false);
    expect(isValidFulfillmentTransition("preparing", "preparing")).toBe(true);
  });

  it("allows payment retries and refunds without reopening terminal payments", () => {
    expect(isValidPaymentTransition("awaiting_payment", "processing")).toBe(
      true,
    );
    expect(isValidPaymentTransition("failed", "awaiting_payment")).toBe(true);
    expect(isValidPaymentTransition("paid", "partially_refunded")).toBe(true);
    expect(isValidPaymentTransition("partially_refunded", "refunded")).toBe(
      true,
    );
    expect(isValidPaymentTransition("refunded", "paid")).toBe(false);
    expect(isValidPaymentTransition("paid", "paid")).toBe(true);
  });

  it("keeps drafts and failed payments out of the kitchen", () => {
    expect(
      isKitchenActionable({
        legacyStatus: "new",
        fulfillmentStatus: "draft",
        paymentStatus: "awaiting_payment",
      }),
    ).toBe(false);
    expect(
      isKitchenActionable({
        legacyStatus: "new",
        fulfillmentStatus: "submitted",
        paymentStatus: "failed",
      }),
    ).toBe(false);
    expect(
      isKitchenActionable({
        legacyStatus: "new",
        fulfillmentStatus: "submitted",
        paymentStatus: "paid",
      }),
    ).toBe(true);
  });

  it.each([
    "awaiting_payment",
    "processing",
    "failed",
    "cancelled",
  ] as OrderPaymentStatus[])(
    "keeps %s online payments out of the kitchen",
    (paymentStatus) => {
      expect(
        isKitchenActionable({
          legacyStatus: "new",
          fulfillmentStatus: "submitted",
          paymentStatus,
        }),
      ).toBe(false);
    },
  );

  it.each([
    "draft",
    "completed",
    "cancelled",
    "expired",
  ] as OrderFulfillmentStatus[])(
    "keeps terminal/non-submitted fulfillment %s out of the kitchen",
    (fulfillmentStatus) => {
      expect(
        isKitchenActionable({
          legacyStatus: "new",
          fulfillmentStatus,
          paymentStatus: "paid",
        }),
      ).toBe(false);
    },
  );

  it("keeps legacy pay-at-restaurant orders actionable", () => {
    expect(
      isKitchenActionable({
        legacyStatus: "new",
      }),
    ).toBe(true);
  });

  it("does not reverse kitchen fulfillment after a refund", () => {
    expect(
      isKitchenActionable({
        legacyStatus: "preparing",
        fulfillmentStatus: "preparing",
        paymentStatus: "partially_refunded",
      }),
    ).toBe(true);
    expect(
      isKitchenActionable({
        legacyStatus: "preparing",
        fulfillmentStatus: "preparing",
        paymentStatus: "refunded",
      }),
    ).toBe(true);
  });

  it("cancels only an unpaid draft checkout", () => {
    expect(
      getPreparedOrderCancellationDecision({
        fulfillmentStatus: "draft",
        paymentStatus: "processing",
      }),
    ).toBe("cancel");
    expect(
      getPreparedOrderCancellationDecision({
        fulfillmentStatus: "submitted",
        paymentStatus: "paid",
      }),
    ).toBe("payment_final");
    expect(
      getPreparedOrderCancellationDecision({
        fulfillmentStatus: "preparing",
        paymentStatus: "processing",
      }),
    ).toBe("fulfillment_advanced");
    expect(
      getPreparedOrderCancellationDecision({
        fulfillmentStatus: "cancelled",
        paymentStatus: "cancelled",
      }),
    ).toBe("already_cancelled");
  });
});
