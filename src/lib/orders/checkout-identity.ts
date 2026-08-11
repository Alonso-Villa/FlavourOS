import { createHash } from "node:crypto";
import type { TipSelection } from "@/lib/orders/money";
import type {
  OrderAmounts,
  RestaurantOrderItem,
} from "@/types";

type CheckoutCartIdentityItem = {
  dishId: string;
  quantity: number;
  modifierOptionIds: string[];
};

type CheckoutCustomerIdentity = {
  name?: string;
  email?: string;
  phone?: string;
};

const ORDER_AMOUNT_FIELDS = [
  "subtotal",
  "tax",
  "serviceFee",
  "discount",
  "tip",
  "platformFee",
  "total",
] as const;

function stableHash(value: unknown) {
  return createHash("sha256")
    .update(JSON.stringify(value))
    .digest("hex");
}

export function createDeterministicWebOrderId(
  restaurantId: string,
  requestId: string,
) {
  return `web_${stableHash([restaurantId, requestId]).slice(0, 40)}`;
}

export function createTableOrderIdempotencyKey(
  restaurantId: string,
  requestId: string,
) {
  return `table-order:${restaurantId}:${requestId}`;
}

/**
 * Produces an order-sensitive digest without depending on the browser's cart
 * ordering. The server has already combined duplicate dishes before this is
 * called, so sorting makes retries stable without hiding quantity changes.
 */
export function createCheckoutRequestDigest({
  tableId,
  cart,
  customer,
  tipSelection,
  promotionCode,
}: {
  tableId: string;
  cart: CheckoutCartIdentityItem[];
  customer: CheckoutCustomerIdentity;
  tipSelection?: TipSelection | null;
  promotionCode?: string | null;
}) {
  const canonicalCart = cart
    .map((item) => ({
      dishId: item.dishId,
      quantity: item.quantity,
      modifierOptionIds: [...item.modifierOptionIds].sort(),
    }))
    .sort((left, right) => left.dishId.localeCompare(right.dishId));

  return stableHash({
    tableId,
    cart: canonicalCart,
    customer: {
      name: customer.name || "",
      email: customer.email || "",
      phone: customer.phone || "",
    },
    tipSelection: tipSelection || { type: "none" },
    promotionCode: promotionCode?.toUpperCase() || null,
  });
}

/**
 * A retry may reuse a draft only if its server-priced snapshot is unchanged.
 * This prevents a failed first PaymentIntent attempt from later creating a
 * charge using stale persisted totals after a dish, fee, or tax update.
 */
export function sameAuthoritativeOrderSnapshot({
  existingAmounts,
  currentAmounts,
  existingItems,
  currentItems,
}: {
  existingAmounts: unknown;
  currentAmounts: OrderAmounts;
  existingItems: unknown;
  currentItems: RestaurantOrderItem[];
}) {
  if (
    !existingAmounts ||
    typeof existingAmounts !== "object" ||
    !Array.isArray(existingItems)
  ) {
    return false;
  }

  const storedAmounts = existingAmounts as Record<string, unknown>;

  if (
    storedAmounts.currency !== currentAmounts.currency ||
    ORDER_AMOUNT_FIELDS.some(
      (field) => storedAmounts[field] !== currentAmounts[field],
    )
  ) {
    return false;
  }

  const normalizedExistingItems = existingItems
    .map((item) => {
      const value =
        item && typeof item === "object"
          ? (item as Record<string, unknown>)
          : {};

      return {
        dishId: value.dishId,
        quantity: value.quantity,
        unitPrice: value.unitPrice,
        lineTotal: value.lineTotal,
      };
    })
    .sort((left, right) =>
      String(left.dishId).localeCompare(String(right.dishId)),
    );
  const normalizedCurrentItems = currentItems
    .map((item) => ({
      dishId: item.dishId,
      quantity: item.quantity,
      unitPrice: item.unitPrice,
      lineTotal: item.lineTotal,
    }))
    .sort((left, right) => left.dishId.localeCompare(right.dishId));

  return (
    JSON.stringify(normalizedExistingItems) ===
    JSON.stringify(normalizedCurrentItems)
  );
}
