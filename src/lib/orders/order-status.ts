import type {
  OrderFulfillmentStatus,
  OrderPaymentStatus,
  RestaurantOrderStatus,
} from "@/types";

const fulfillmentTransitions: Record<
  OrderFulfillmentStatus,
  readonly OrderFulfillmentStatus[]
> = {
  draft: ["submitted", "cancelled", "expired"],
  submitted: ["accepted", "preparing", "cancelled"],
  accepted: ["preparing", "cancelled"],
  preparing: ["ready", "cancelled"],
  ready: ["served", "completed", "cancelled"],
  served: ["completed", "cancelled"],
  completed: [],
  cancelled: [],
  expired: [],
};

const paymentTransitions: Record<
  OrderPaymentStatus,
  readonly OrderPaymentStatus[]
> = {
  not_required: [],
  awaiting_payment: ["processing", "paid", "failed", "cancelled"],
  processing: ["paid", "failed", "cancelled"],
  paid: ["partially_refunded", "refunded"],
  failed: ["awaiting_payment", "processing", "cancelled"],
  cancelled: [],
  partially_refunded: ["partially_refunded", "refunded"],
  refunded: [],
};

const legacyFulfillmentStatuses: Record<
  RestaurantOrderStatus,
  OrderFulfillmentStatus
> = {
  new: "submitted",
  preparing: "preparing",
  ready: "ready",
  ready_for_checkout: "served",
  paid: "served",
  completed: "completed",
  cancelled: "cancelled",
  abandoned: "expired",
};

const legacyPaymentStatuses: Record<
  RestaurantOrderStatus,
  OrderPaymentStatus
> = {
  new: "not_required",
  preparing: "not_required",
  ready: "not_required",
  ready_for_checkout: "not_required",
  paid: "paid",
  completed: "paid",
  cancelled: "cancelled",
  abandoned: "cancelled",
};

export function normalizeFulfillmentStatus({
  fulfillmentStatus,
  legacyStatus,
}: {
  fulfillmentStatus?: OrderFulfillmentStatus | null;
  legacyStatus: RestaurantOrderStatus;
}): OrderFulfillmentStatus {
  return fulfillmentStatus || legacyFulfillmentStatuses[legacyStatus];
}

export function normalizePaymentStatus({
  paymentStatus,
  legacyStatus,
}: {
  paymentStatus?: OrderPaymentStatus | null;
  legacyStatus: RestaurantOrderStatus;
}): OrderPaymentStatus {
  return paymentStatus || legacyPaymentStatuses[legacyStatus];
}

export function isValidFulfillmentTransition(
  current: OrderFulfillmentStatus,
  next: OrderFulfillmentStatus,
) {
  return current === next || fulfillmentTransitions[current].includes(next);
}

export function isValidPaymentTransition(
  current: OrderPaymentStatus,
  next: OrderPaymentStatus,
) {
  return current === next || paymentTransitions[current].includes(next);
}

export type PreparedOrderCancellationDecision =
  | "cancel"
  | "already_cancelled"
  | "payment_final"
  | "fulfillment_advanced";

export function getPreparedOrderCancellationDecision({
  fulfillmentStatus,
  paymentStatus,
}: {
  fulfillmentStatus?: string | null;
  paymentStatus?: string | null;
}): PreparedOrderCancellationDecision {
  if (
    ["paid", "partially_refunded", "refunded"].includes(
      paymentStatus || "",
    )
  ) {
    return "payment_final";
  }

  if (
    fulfillmentStatus === "cancelled" ||
    fulfillmentStatus === "expired"
  ) {
    return "already_cancelled";
  }

  return fulfillmentStatus === "draft"
    ? "cancel"
    : "fulfillment_advanced";
}

export function isKitchenActionable({
  fulfillmentStatus,
  legacyStatus,
  paymentStatus,
}: {
  fulfillmentStatus?: OrderFulfillmentStatus | null;
  legacyStatus: RestaurantOrderStatus;
  paymentStatus?: OrderPaymentStatus | null;
}) {
  const fulfillment = normalizeFulfillmentStatus({
    fulfillmentStatus,
    legacyStatus,
  });
  const payment = normalizePaymentStatus({ paymentStatus, legacyStatus });

  if (
    ["draft", "completed", "cancelled", "expired"].includes(fulfillment)
  ) {
    return false;
  }

  return [
    "not_required",
    "paid",
    "partially_refunded",
    "refunded",
  ].includes(payment);
}
