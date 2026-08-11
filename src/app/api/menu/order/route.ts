import {
  createHash,
} from "node:crypto";
import {
  FieldValue,
} from "firebase-admin/firestore";
import { z } from "zod";
import { apiError, apiSuccess } from "@/lib/api/responses";
import { getAdminDb } from "@/lib/firebase/admin";
import {
  calculateOrderAmounts,
  getCurrencyMinorUnit,
  toMinorUnits,
} from "@/lib/orders/money";
import { canUse } from "@/lib/plans";
import { enforceCheckoutRateLimit } from "@/lib/security/checkout-rate-limit";
import {
  Restaurant,
  RestaurantOrderItem,
} from "@/types";

const orderSchema = z
  .object({
    restaurantId: z.string().trim().min(1).max(160),
    tableCode: z.string().trim().min(1).max(160),
    requestId: z.string().trim().min(16).max(128),
    customerName: z.string().trim().max(80).optional().default(""),
    customerEmail: z
      .union([z.literal(""), z.string().trim().email().max(160)])
      .optional()
      .default(""),
    customerPhone: z.string().trim().max(40).optional().default(""),
    items: z
      .array(
        z.object({
          dishId: z.string().trim().min(1).max(160),
          quantity: z.number().int().min(1).max(20),
          modifierOptionIds: z
            .array(z.string().trim().min(1).max(160))
            .max(30)
            .optional()
            .default([]),
        }),
      )
      .min(1)
      .max(30),
  })
  .strict();

function hash(value: string) {
  return createHash("sha256").update(value).digest("hex");
}

function safeName(value: unknown, fallback: string, max: number) {
  return typeof value === "string"
    ? value.trim().slice(0, max) || fallback
    : fallback;
}

export async function POST(request: Request) {
  const parsed = orderSchema.safeParse(
    await request.json().catch(() => null),
  );

  if (!parsed.success) {
    return apiError(
      "INVALID_REQUEST",
      "Review the table order information and try again.",
      400,
    );
  }

  const input = parsed.data;

  try {
    const db = getAdminDb();

    if (!db) {
      return apiError(
        "INTERNAL_ERROR",
        "Table ordering is temporarily unavailable.",
        503,
      );
    }

    const restaurantDoc = await db
      .collection("restaurants")
      .doc(input.restaurantId)
      .get();
    const restaurant = restaurantDoc.exists
      ? ({
          id: restaurantDoc.id,
          ...restaurantDoc.data(),
        } as Restaurant)
      : null;

    if (!restaurant || restaurant.isActive === false) {
      return apiError(
        "PAYMENTS_DISABLED",
        "This restaurant is not accepting orders.",
        404,
      );
    }

    const activePlan = restaurant.subscriptionPlan || restaurant.plan;

    if (!canUse(activePlan, "tableOrdering")) {
      return apiError(
        "PREMIUM_REQUIRED",
        "Table ordering is not enabled for this restaurant.",
        403,
      );
    }

    if (
      restaurant.ordering?.tableOrdersEnabled === false ||
      restaurant.ordering?.paymentMode === "pay_online_required"
    ) {
      return apiError(
        "PAYMENTS_DISABLED",
        restaurant.ordering?.paymentMode === "pay_online_required"
          ? "This restaurant requires online payment."
          : "Table ordering is currently unavailable.",
        409,
      );
    }

    const rateLimit = await enforceCheckoutRateLimit({
      db,
      request,
      restaurantId: restaurant.id,
      tableReference: input.tableCode,
    });

    if (!rateLimit.allowed) {
      return apiError(
        "RATE_LIMITED",
        "Too many order attempts. Wait a moment and try again.",
        429,
      );
    }

    const tableSnapshot = await db
      .collection("restaurantTables")
      .where("restaurantId", "==", restaurant.id)
      .where("code", "==", input.tableCode)
      .limit(1)
      .get();
    const tableDoc = tableSnapshot.docs[0];
    const table = tableDoc?.data();

    if (!tableDoc) {
      return apiError(
        "TABLE_NOT_FOUND",
        "This table QR code is no longer valid.",
        404,
      );
    }

    if (table?.isActive === false) {
      return apiError(
        "TABLE_INACTIVE",
        "This table QR code is no longer active.",
        409,
      );
    }

    const combined = new Map<string, number>();

    for (const item of input.items) {
      if (item.modifierOptionIds.length) {
        return apiError(
          "INVALID_MODIFIERS",
          "This menu item has unsupported options. Review your order.",
          400,
        );
      }

      const quantity = (combined.get(item.dishId) || 0) + item.quantity;

      if (quantity > 20) {
        return apiError(
          "INVALID_REQUEST",
          "An item quantity is too large.",
          400,
        );
      }

      combined.set(item.dishId, quantity);
    }

    const cart = [...combined.entries()].map(([dishId, quantity]) => ({
      dishId,
      quantity,
    }));
    const currency = (
      restaurant.defaultCurrency ||
      restaurant.stripeConnect?.defaultCurrency ||
      "usd"
    ).toLowerCase();
    const dishDocs = await Promise.all(
      cart.map((item) => db.collection("dishes").doc(item.dishId).get()),
    );
    const orderItems: RestaurantOrderItem[] = [];

    for (let index = 0; index < dishDocs.length; index += 1) {
      const dishDoc = dishDocs[index];
      const dish = dishDoc.data();

      if (
        !dishDoc.exists ||
        dish?.restaurantId !== restaurant.id ||
        dish?.isAvailable === false ||
        dish?.isActive === false
      ) {
        return apiError(
          "ITEM_UNAVAILABLE",
          "An item is no longer available. Review your order.",
          409,
        );
      }

      const quantity = cart[index].quantity;
      const majorPrice = Number(dish.price);
      const unitPrice = toMinorUnits(majorPrice, currency);
      orderItems.push({
        dishId: dishDoc.id,
        name: safeName(dish.name, "Menu item", 120),
        quantity,
        price: majorPrice,
        unitPrice,
        lineTotal: unitPrice * quantity,
        modifierOptionIds: [],
      });
    }

    const amounts = calculateOrderAmounts({
      items: orderItems.map((item) => ({
        unitPrice: item.unitPrice || 0,
        quantity: item.quantity,
      })),
      currency,
      tax: restaurant.tax,
      serviceFeeBps: restaurant.serviceFeeBps || 0,
      acceptTips: false,
      platformFeeBps: 0,
      minimumPlatformFeeCents: 0,
    });
    const requestDigest = hash(
      JSON.stringify({
        restaurantId: restaurant.id,
        tableId: tableDoc.id,
        cart,
        customerName: input.customerName,
        customerEmail: input.customerEmail,
        customerPhone: input.customerPhone,
      }),
    );
    const orderId = `offline_${hash(
      `${restaurant.id}:${input.requestId}`,
    ).slice(0, 40)}`;
    const orderRef = db.collection("restaurantOrders").doc(orderId);
    const orderNumber = `#${orderId.slice(-6).toUpperCase()}`;
    const customerIdentity =
      input.customerEmail || input.customerPhone || input.customerName;
    const customerId = customerIdentity
      ? hash(`${restaurant.id}:${customerIdentity.trim().toLowerCase()}`)
      : "";
    const divisor = 10 ** getCurrencyMinorUnit(currency);

    const result = await db.runTransaction(async (transaction) => {
      const existing = await transaction.get(orderRef);

      if (existing.exists) {
        const data = existing.data();

        if (data?.requestDigest !== requestDigest) {
          return { conflict: true as const };
        }

        return {
          conflict: false as const,
          orderNumber: String(data?.orderNumber || orderNumber),
          amounts: data?.amounts || amounts,
        };
      }

      transaction.create(orderRef, {
        restaurantId: restaurant.id,
        locationId: restaurant.locationId || restaurant.id,
        orderNumber,
        type: "table",
        status: "new",
        source: "customer_qr",
        orderType: "dine_in",
        fulfillmentStatus: "submitted",
        tableId: tableDoc.id,
        tableLabel: safeName(table?.name, "Table", 80),
        customerId,
        customerName: input.customerName || "Table guest",
        customerEmail: input.customerEmail,
        customerPhone: input.customerPhone,
        customer: {
          name: input.customerName,
          email: input.customerEmail,
          phone: input.customerPhone,
        },
        items: orderItems,
        subtotal: amounts.subtotal / divisor,
        amounts,
        requestId: input.requestId,
        requestDigest,
        submittedAt: FieldValue.serverTimestamp(),
        createdAt: FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp(),
      });

      if (customerId) {
        transaction.set(
          db.collection("customerProfiles").doc(customerId),
          {
            restaurantId: restaurant.id,
            name: input.customerName || "Guest",
            email: input.customerEmail,
            phone: input.customerPhone,
            visits: 0,
            totalSpend: 0,
            createdAt: FieldValue.serverTimestamp(),
            updatedAt: FieldValue.serverTimestamp(),
          },
          { merge: true },
        );
      }

      return {
        conflict: false as const,
        orderNumber,
        amounts,
      };
    });

    if (result.conflict) {
      return apiError(
        "ORDER_TOTAL_CHANGED",
        "The order changed. Review the updated order.",
        409,
      );
    }

    return apiSuccess({
      orderId,
      orderNumber: result.orderNumber,
      amounts: result.amounts,
    });
  } catch (error) {
    console.error("Pay-at-restaurant order failed", {
      name: error instanceof Error ? error.name : "UnknownError",
    });

    return apiError(
      "INTERNAL_ERROR",
      "The order could not be submitted.",
      500,
    );
  }
}
