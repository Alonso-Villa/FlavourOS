export type StripeWebhookAction =
  | "subscription"
  | "connect_account"
  | "payment_succeeded"
  | "payment_failed"
  | "payment_cancelled"
  | "refund_updated"
  | "ignored";

type WebhookOrder = {
  restaurantId?: unknown;
  fulfillmentStatus?: unknown;
  amounts?: {
    currency?: unknown;
    total?: unknown;
  };
  payment?: {
    connectedAccountId?: unknown;
    paymentIntentId?: unknown;
    status?: unknown;
    successEventId?: unknown;
  };
};

export function normalizeStripeWebhookAction(
  eventType: string,
): StripeWebhookAction {
  if (
    eventType === "checkout.session.completed" ||
    eventType === "customer.subscription.created" ||
    eventType === "customer.subscription.updated" ||
    eventType === "customer.subscription.deleted"
  ) {
    return "subscription";
  }

  if (
    eventType === "account.updated" ||
    eventType === "capability.updated"
  ) {
    return "connect_account";
  }

  if (eventType === "payment_intent.succeeded") {
    return "payment_succeeded";
  }

  if (eventType === "payment_intent.payment_failed") {
    return "payment_failed";
  }

  if (eventType === "payment_intent.canceled") {
    return "payment_cancelled";
  }

  if (
    eventType === "charge.refunded" ||
    eventType === "charge.refund.updated" ||
    eventType === "refund.updated"
  ) {
    return "refund_updated";
  }

  return "ignored";
}

export function stripeWebhookActionRequiresConnectedAccount(
  action: StripeWebhookAction,
) {
  return [
    "connect_account",
    "payment_succeeded",
    "payment_failed",
    "payment_cancelled",
    "refund_updated",
  ].includes(action);
}

export function shouldApplyPaymentIntentFailure(
  order: WebhookOrder,
  nextStatus: "failed" | "cancelled",
) {
  if (
    !["draft", "cancelled", "expired"].includes(
      String(order.fulfillmentStatus || ""),
    )
  ) {
    return false;
  }

  const currentStatus = String(order.payment?.status || "");

  if (nextStatus === "failed") {
    return ["awaiting_payment", "processing", "failed"].includes(
      currentStatus,
    );
  }

  return [
    "awaiting_payment",
    "processing",
    "failed",
    "cancelled",
  ].includes(currentStatus);
}

export function assertConnectedPaymentOrder({
  order,
  eventAccountId,
  metadataRestaurantId,
  paymentIntentId,
}: {
  order: WebhookOrder;
  eventAccountId?: string | null;
  metadataRestaurantId?: string | null;
  paymentIntentId?: string;
}) {
  if (
    !eventAccountId ||
    order.payment?.connectedAccountId !== eventAccountId ||
    (metadataRestaurantId &&
      order.restaurantId !== metadataRestaurantId)
  ) {
    throw new Error("Connected payment ownership check failed.");
  }

  if (
    paymentIntentId &&
    order.payment?.paymentIntentId !== paymentIntentId
  ) {
    throw new Error("PaymentIntent does not match the order.");
  }
}

export function assertSucceededPaymentMatchesOrder({
  order,
  eventAccountId,
  metadataRestaurantId,
  paymentIntentId,
  currency,
  amountReceived,
}: {
  order: WebhookOrder;
  eventAccountId?: string | null;
  metadataRestaurantId?: string | null;
  paymentIntentId: string;
  currency: string;
  amountReceived: number;
}) {
  assertConnectedPaymentOrder({
    order,
    eventAccountId,
    metadataRestaurantId,
    paymentIntentId,
  });

  if (
    currency.toLowerCase() !==
      String(order.amounts?.currency || "").toLowerCase() ||
    amountReceived !== order.amounts?.total
  ) {
    throw new Error("Payment amount or currency verification failed.");
  }
}
