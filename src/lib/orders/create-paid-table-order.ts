import "server-only";

import {
  createHash,
  createHmac,
} from "node:crypto";
import {
  FieldValue,
  Timestamp,
} from "firebase-admin/firestore";
import type { Firestore } from "firebase-admin/firestore";
import Stripe from "stripe";
import { getAdminDb } from "@/lib/firebase/admin";
import { getRestaurantPaymentEntitlement } from "@/lib/subscriptions/entitlements";
import {
  getPlatformFeeConfig,
  isStripeSecretKeyLiveMode,
} from "@/lib/stripe/config";
import { getStripeServer } from "@/lib/stripe/server";
import {
  calculateOrderAmounts,
  DiscountRule,
  getCurrencyMinorUnit,
  toMinorUnits,
} from "@/lib/orders/money";
import {
  createCheckoutRequestDigest,
  createDeterministicWebOrderId,
  createTableOrderIdempotencyKey,
  sameAuthoritativeOrderSnapshot,
} from "@/lib/orders/checkout-identity";
import { enforceCheckoutRateLimit } from "@/lib/security/checkout-rate-limit";
import { TableCheckoutInput } from "@/lib/validation/checkout";
import {
  OrderAmounts,
  Promotion,
  Restaurant,
  RestaurantOrderItem,
  RestaurantTable,
} from "@/types";
import type { ApiErrorCode } from "@/lib/api/responses";

const CHECKOUT_EXPIRY_MS = 45 * 60 * 1000;

export class CheckoutError extends Error {
  constructor(
    readonly code: ApiErrorCode,
    message: string,
    readonly status: number,
  ) {
    super(message);
    this.name = "CheckoutError";
  }
}

type PreparedOrder = {
  orderId: string;
  orderNumber: string;
  orderAccessToken: string;
  table: {
    id: string;
    label: string;
  };
  amounts: OrderAmounts;
  connectedAccountId: string;
  clientSecret: string;
  items: Array<{
    dishId: string;
    name: string;
    quantity: number;
    unitPrice: number;
    lineTotal: number;
  }>;
};

function sanitizeText(value: unknown, fallback: string, max: number) {
  return typeof value === "string"
    ? value.trim().slice(0, max) || fallback
    : fallback;
}

function orderAccessToken(orderId: string, requestId: string) {
  const secret = process.env.STRIPE_SECRET_KEY;

  if (!secret) {
    throw new CheckoutError(
      "PAYMENTS_NOT_CONFIGURED",
      "Online payment is temporarily unavailable.",
      503,
    );
  }

  return createHmac("sha256", secret)
    .update(`${orderId}:${requestId}:public-order-status`)
    .digest("base64url");
}

function orderAccessTokenHash(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

async function resolveRestaurant(db: Firestore, slug: string) {
  const snapshot = await db
    .collection("restaurants")
    .where("slug", "==", slug)
    .limit(1)
    .get();
  const doc = snapshot.docs[0];

  if (!doc) {
    throw new CheckoutError(
      "PAYMENTS_NOT_CONFIGURED",
      "This menu is not available.",
      404,
    );
  }

  return { id: doc.id, ...doc.data() } as Restaurant;
}

async function resolveTable(
  db: Firestore,
  restaurantId: string,
  tableReference: string,
) {
  const direct = await db.collection("restaurantTables").doc(tableReference).get();
  let doc =
    direct.exists && direct.data()?.restaurantId === restaurantId
      ? direct
      : null;

  if (!doc) {
    const byCode = await db
      .collection("restaurantTables")
      .where("restaurantId", "==", restaurantId)
      .where("code", "==", tableReference)
      .limit(1)
      .get();
    doc = byCode.docs[0] || null;
  }

  if (!doc) {
    throw new CheckoutError(
      "TABLE_NOT_FOUND",
      "This table QR code is no longer valid.",
      404,
    );
  }

  const table = { id: doc.id, ...doc.data() } as RestaurantTable;

  if (table.isActive === false) {
    throw new CheckoutError(
      "TABLE_INACTIVE",
      "This table QR code is no longer active.",
      409,
    );
  }

  return table;
}

async function resolvePromotion(
  db: Firestore,
  restaurantId: string,
  promotionCode: string | undefined,
  subtotal: number,
): Promise<DiscountRule | null> {
  if (!promotionCode) {
    return null;
  }

  const snapshot = await db
    .collection("promotions")
    .where("restaurantId", "==", restaurantId)
    .where("code", "==", promotionCode.toUpperCase())
    .limit(1)
    .get();
  const doc = snapshot.docs[0];
  const promotion = doc
    ? ({ id: doc.id, ...doc.data() } as Promotion)
    : null;
  const discountValue = promotion?.discountValue;

  if (
    !promotion ||
    !promotion.isActive ||
    !promotion.discountType ||
    !Number.isSafeInteger(discountValue) ||
    typeof discountValue !== "number" ||
    discountValue < 0 ||
    (promotion.minimumSubtotal &&
      subtotal < promotion.minimumSubtotal)
  ) {
    throw new CheckoutError(
      "INVALID_REQUEST",
      "This promotion is not valid for the order.",
      400,
    );
  }

  return promotion.discountType === "percentage"
    ? {
        type: "percentage",
        value: discountValue,
        maximumDiscount: promotion.maximumDiscount,
      }
    : {
        type: "fixed",
        value: discountValue,
      };
}

async function verifyConnectedAccount(
  stripe: Stripe,
  restaurant: Restaurant,
) {
  const connect = restaurant.stripeConnect;

  if (!connect?.accountId) {
    throw new CheckoutError(
      "PAYMENTS_NOT_CONFIGURED",
      "Online payment is temporarily unavailable.",
      409,
    );
  }

  let account: Stripe.Account;

  try {
    account = await stripe.accounts.retrieve(connect.accountId);
  } catch {
    throw new CheckoutError(
      "PAYMENTS_NOT_CONFIGURED",
      "Online payment is temporarily unavailable.",
      409,
    );
  }

  if (
    account.metadata?.restaurantId !== restaurant.id ||
    account.metadata?.platform !== "flavouros" ||
    account.id !== connect.accountId
  ) {
    throw new CheckoutError(
      "PAYMENTS_NOT_CONFIGURED",
      "Online payment is temporarily unavailable.",
      409,
    );
  }

  if (!account.charges_enabled || account.requirements?.disabled_reason) {
    throw new CheckoutError(
      "PAYMENTS_DISABLED",
      "Online payment is temporarily unavailable.",
      409,
    );
  }

  return account;
}

function safePaymentIntentClientSecret(intent: Stripe.PaymentIntent) {
  if (!intent.client_secret) {
    throw new CheckoutError(
      "STRIPE_ERROR",
      "Secure checkout could not be prepared.",
      502,
    );
  }

  return intent.client_secret;
}

export async function createPaidTableOrder({
  request,
  restaurantSlug,
  input,
}: {
  request: Request;
  restaurantSlug: string;
  input: TableCheckoutInput;
}): Promise<PreparedOrder> {
  const db = getAdminDb();

  if (!db) {
    throw new CheckoutError(
      "INTERNAL_ERROR",
      "Online payment is temporarily unavailable.",
      503,
    );
  }

  const restaurant = await resolveRestaurant(db, restaurantSlug);

  if (restaurant.isActive === false) {
    throw new CheckoutError(
      "PAYMENTS_DISABLED",
      "This restaurant is not accepting orders.",
      409,
    );
  }

  if (restaurant.ordering?.tableOrdersEnabled === false) {
    throw new CheckoutError(
      "PAYMENTS_DISABLED",
      "Table ordering is currently unavailable.",
      409,
    );
  }

  const entitlement = await getRestaurantPaymentEntitlement(db, restaurant);

  if (!entitlement.eligible) {
    throw new CheckoutError(
      "PREMIUM_REQUIRED",
      "Online payment is not available for this restaurant.",
      403,
    );
  }

  const connect = restaurant.stripeConnect;

  if (
    !connect?.paymentsEnabled ||
    !connect.chargesEnabled ||
    connect.status !== "active"
  ) {
    throw new CheckoutError(
      connect?.paymentsEnabled ? "PAYMENTS_NOT_CONFIGURED" : "PAYMENTS_DISABLED",
      "Online payment is temporarily unavailable.",
      409,
    );
  }

  const rateLimit = await enforceCheckoutRateLimit({
    db,
    request,
    restaurantId: restaurant.id,
    tableReference: input.tableId,
  });

  if (!rateLimit.allowed) {
    throw new CheckoutError(
      "RATE_LIMITED",
      `Too many checkout attempts. Try again in ${rateLimit.retryAfterSeconds} seconds.`,
      429,
    );
  }

  const table = await resolveTable(db, restaurant.id, input.tableId);
  const currency = (
    connect.defaultCurrency ||
    restaurant.defaultCurrency ||
    ""
  ).toLowerCase();

  if (!/^[a-z]{3}$/.test(currency)) {
    throw new CheckoutError(
      "PAYMENTS_NOT_CONFIGURED",
      "The restaurant currency is not configured.",
      409,
    );
  }

  if (
    restaurant.ordering?.requireCustomerName &&
    !input.customer.name
  ) {
    throw new CheckoutError(
      "INVALID_REQUEST",
      "Enter a name for this order.",
      400,
    );
  }

  if (
    restaurant.ordering?.requireCustomerPhone &&
    !input.customer.phone
  ) {
    throw new CheckoutError(
      "INVALID_REQUEST",
      "Enter a phone number for this order.",
      400,
    );
  }

  const combinedCart = new Map<
    string,
    { dishId: string; quantity: number; modifierOptionIds: string[] }
  >();

  for (const item of input.cart) {
    if (item.modifierOptionIds.length > 0) {
      throw new CheckoutError(
        "INVALID_MODIFIERS",
        "This menu item has unsupported options. Review your order.",
        400,
      );
    }

    const existing = combinedCart.get(item.dishId);
    const quantity = (existing?.quantity || 0) + item.quantity;

    if (quantity > 20) {
      throw new CheckoutError(
        "INVALID_REQUEST",
        "An item quantity is too large.",
        400,
      );
    }

    combinedCart.set(item.dishId, {
      dishId: item.dishId,
      quantity,
      modifierOptionIds: [],
    });
  }

  const cart = [...combinedCart.values()];
  const dishDocs = await Promise.all(
    cart.map((item) => db.collection("dishes").doc(item.dishId).get()),
  );
  const orderItems: RestaurantOrderItem[] = dishDocs.map((doc, index) => {
    const dish = doc.data();

    if (
      !doc.exists ||
      dish?.restaurantId !== restaurant.id ||
      dish?.isAvailable === false ||
      dish?.isActive === false
    ) {
      throw new CheckoutError(
        "ITEM_UNAVAILABLE",
        "An item is no longer available. Review your order.",
        409,
      );
    }

    const quantity = cart[index].quantity;
    const majorPrice = Number(dish.price);
    const unitPrice = toMinorUnits(majorPrice, currency);

    return {
      dishId: doc.id,
      name: sanitizeText(dish.name, "Menu item", 120),
      quantity,
      price: majorPrice,
      unitPrice,
      lineTotal: unitPrice * quantity,
      modifierOptionIds: [],
    };
  });

  const rawSubtotal = orderItems.reduce(
    (sum, item) => sum + (item.unitPrice || 0) * item.quantity,
    0,
  );
  const discount = await resolvePromotion(
    db,
    restaurant.id,
    input.promotionCode,
    rawSubtotal,
  );
  const feeConfig = getPlatformFeeConfig();
  let amounts: OrderAmounts;

  try {
    amounts = calculateOrderAmounts({
      items: orderItems.map((item) => ({
        unitPrice: item.unitPrice || 0,
        quantity: item.quantity,
      })),
      currency,
      discount,
      tax: restaurant.tax,
      serviceFeeBps: restaurant.serviceFeeBps || 0,
      tipSelection: input.tipSelection,
      acceptTips: connect.acceptTips,
      platformFeeBps: feeConfig.feeBps,
      minimumPlatformFeeCents: feeConfig.minimumFeeCents,
    });
  } catch {
    throw new CheckoutError(
      "INVALID_REQUEST",
      "The order total could not be calculated.",
      400,
    );
  }

  if (amounts.total <= 0) {
    throw new CheckoutError(
      "INVALID_REQUEST",
      "The order total must be greater than zero.",
      400,
    );
  }

  const stripe = getStripeServer();
  const account = await verifyConnectedAccount(stripe, restaurant);
  const liveMode = isStripeSecretKeyLiveMode();

  if (connect.testMode === liveMode) {
    throw new CheckoutError(
      "PAYMENTS_NOT_CONFIGURED",
      "The restaurant payment mode does not match the platform configuration.",
      409,
    );
  }

  if (
    account.default_currency &&
    account.default_currency.toLowerCase() !== currency
  ) {
    throw new CheckoutError(
      "PAYMENTS_NOT_CONFIGURED",
      "The restaurant currency does not match its Stripe account.",
      409,
    );
  }

  const orderId = createDeterministicWebOrderId(
    restaurant.id,
    input.requestId,
  );
  const orderRef = db.collection("restaurantOrders").doc(orderId);
  const orderNumber = `#${orderId.slice(-6).toUpperCase()}`;
  const accessToken = orderAccessToken(orderId, input.requestId);
  const requestDigest = createCheckoutRequestDigest({
    tableId: table.id,
    cart,
    customer: input.customer,
    tipSelection: input.tipSelection,
    promotionCode: input.promotionCode,
  });
  const created = await db.runTransaction(async (transaction) => {
    const existing = await transaction.get(orderRef);

    if (existing.exists) {
      const data = existing.data();
      const paymentIntentId =
        typeof data?.payment?.paymentIntentId === "string"
          ? data.payment.paymentIntentId
          : null;

      if (data?.requestDigest !== requestDigest) {
        throw new CheckoutError(
          "ORDER_TOTAL_CHANGED",
          "The order changed. Review the updated total.",
          409,
        );
      }

      if (
        !paymentIntentId &&
        !sameAuthoritativeOrderSnapshot({
          existingAmounts: data?.amounts,
          currentAmounts: amounts,
          existingItems: data?.items,
          currentItems: orderItems,
        })
      ) {
        throw new CheckoutError(
          "ORDER_TOTAL_CHANGED",
          "The order changed. Review the updated total.",
          409,
        );
      }

      return {
        paymentIntentId,
        amounts: data?.amounts as OrderAmounts,
      };
    }

    const divisor = 10 ** getCurrencyMinorUnit(currency);
    transaction.create(orderRef, {
      restaurantId: restaurant.id,
      locationId: restaurant.locationId || restaurant.id,
      orderNumber,
      type: "table",
      status: "abandoned",
      source: "customer_qr",
      orderType: "dine_in",
      tableId: table.id,
      tableLabel: sanitizeText(table.name, "Table", 80),
      customerName: input.customer.name || "Table guest",
      customerEmail: input.customer.email || "",
      customerPhone: input.customer.phone || "",
      customer: {
        name: input.customer.name || "",
        email: input.customer.email || "",
        phone: input.customer.phone || "",
      },
      items: orderItems,
      subtotal: amounts.subtotal / divisor,
      amounts,
      payment: {
        provider: "stripe",
        channel: "web",
        status: "awaiting_payment",
        connectedAccountId: account.id,
        amountAuthorized: amounts.total,
        amountCaptured: 0,
        amountRefunded: 0,
      },
      fulfillmentStatus: "draft",
      requestId: input.requestId,
      requestDigest,
      checkoutTokenHash: orderAccessTokenHash(accessToken),
      expiresAt: Timestamp.fromMillis(Date.now() + CHECKOUT_EXPIRY_MS),
      createdAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp(),
    });

    return {
      paymentIntentId: null,
      amounts,
    };
  });

  const paymentAmounts = created.amounts;
  let paymentIntent: Stripe.PaymentIntent;

  if (created.paymentIntentId) {
    paymentIntent = await stripe.paymentIntents.retrieve(
      created.paymentIntentId,
      {},
      { stripeAccount: account.id },
    );

    if (
      paymentIntent.metadata.orderId !== orderId ||
      paymentIntent.metadata.restaurantId !== restaurant.id ||
      paymentIntent.metadata.tableId !== table.id ||
      paymentIntent.currency.toLowerCase() !== currency ||
      paymentIntent.amount !== paymentAmounts.total
    ) {
      throw new CheckoutError(
        "ORDER_TOTAL_CHANGED",
        "The order changed. Review the updated total.",
        409,
      );
    }
  } else {
    try {
      paymentIntent = await stripe.paymentIntents.create(
        {
          amount: paymentAmounts.total,
          currency,
          automatic_payment_methods: { enabled: true },
          ...(paymentAmounts.platformFee > 0
            ? { application_fee_amount: paymentAmounts.platformFee }
            : {}),
          description: `${restaurant.name} ${orderNumber}`,
          ...(input.customer.email
            ? { receipt_email: input.customer.email }
            : {}),
          ...(connect.statementDescriptor
            ? {
                statement_descriptor_suffix:
                  connect.statementDescriptor,
              }
            : {}),
          metadata: {
            orderId,
            restaurantId: restaurant.id,
            locationId: restaurant.locationId || restaurant.id,
            tableId: table.id,
            environment: liveMode ? "live" : "test",
            source: "flavouros_web_table",
          },
        },
        {
          stripeAccount: account.id,
          idempotencyKey: createTableOrderIdempotencyKey(
            restaurant.id,
            input.requestId,
          ),
        },
      );
    } catch (error) {
      const stripeCode =
        error &&
        typeof error === "object" &&
        "code" in error &&
        typeof error.code === "string"
          ? error.code
          : "stripe_error";

      await orderRef.update({
        "payment.status": "failed",
        "payment.failureCode": stripeCode,
        "payment.failureMessage": "Secure checkout could not be prepared.",
        "payment.failedAt": FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp(),
      });

      throw new CheckoutError(
        "STRIPE_ERROR",
        "Secure checkout could not be prepared. Please try again.",
        502,
      );
    }

    await db.runTransaction(async (transaction) => {
      const snapshot = await transaction.get(orderRef);
      const currentId = snapshot.data()?.payment?.paymentIntentId;

      if (currentId && currentId !== paymentIntent.id) {
        throw new CheckoutError(
          "INTERNAL_ERROR",
          "Secure checkout could not be prepared.",
          500,
        );
      }

      transaction.update(orderRef, {
        "payment.paymentIntentId": paymentIntent.id,
        "payment.status": "awaiting_payment",
        updatedAt: FieldValue.serverTimestamp(),
      });
    });
  }

  await db
    .collection("analytics")
    .doc(`checkout_started_${orderId}`)
    .set(
      {
        restaurantId: restaurant.id,
        eventType: "checkout_started",
        orderType: "dine_in",
        tableOrder: true,
        currency,
        value: amounts.total,
        paymentChannel: "web",
        planTier: entitlement.plan,
        testMode: !liveMode,
        orderId,
        timestamp: FieldValue.serverTimestamp(),
      },
      { merge: true },
    );

  return {
    orderId,
    orderNumber,
    orderAccessToken: accessToken,
    table: {
      id: table.id,
      label: sanitizeText(table.name, "Table", 80),
    },
    amounts: paymentAmounts,
    connectedAccountId: account.id,
    clientSecret: safePaymentIntentClientSecret(paymentIntent),
    items: orderItems.map((item) => ({
      dishId: item.dishId,
      name: item.name,
      quantity: item.quantity,
      unitPrice: item.unitPrice || 0,
      lineTotal: item.lineTotal || 0,
    })),
  };
}
