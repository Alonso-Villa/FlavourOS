import { FieldValue } from "firebase-admin/firestore";
import { apiError, apiSuccess } from "@/lib/api/responses";
import { getAdminDb } from "@/lib/firebase/admin";
import { CheckoutError } from "@/lib/orders/create-paid-table-order";
import { getPreparedOrderCancellationDecision } from "@/lib/orders/order-status";
import { requirePublicOrderAccess } from "@/lib/orders/public-order-access";
import { getStripeServer } from "@/lib/stripe/server";

export const runtime = "nodejs";

export async function POST(
  request: Request,
  context: {
    params: Promise<{ restaurantSlug: string; orderId: string }>;
  },
) {
  try {
    const db = getAdminDb();

    if (!db) {
      return apiError(
        "INTERNAL_ERROR",
        "Checkout could not be cancelled.",
        503,
      );
    }

    const { restaurantSlug, orderId } = await context.params;
    const orderSnapshot = await requirePublicOrderAccess({
      db,
      request,
      restaurantSlug,
      orderId,
    });
    const order = orderSnapshot.data() || {};
    const paymentStatus = order.payment?.status;

    if (
      getPreparedOrderCancellationDecision({
        fulfillmentStatus: order.fulfillmentStatus,
        paymentStatus,
      }) === "payment_final"
    ) {
      return apiError(
        "FORBIDDEN",
        "A completed payment cannot be cancelled.",
        409,
      );
    }

    const paymentIntentId = order.payment?.paymentIntentId;
    const connectedAccountId = order.payment?.connectedAccountId;

    if (paymentIntentId && connectedAccountId) {
      const stripe = getStripeServer();

      let intent;

      try {
        intent = await stripe.paymentIntents.cancel(
          paymentIntentId,
          {},
          {
            stripeAccount: connectedAccountId,
            idempotencyKey: `cancel-order:${orderId}`,
          },
        );
      } catch (error) {
        const code =
          error &&
          typeof error === "object" &&
          "code" in error &&
          typeof error.code === "string"
            ? error.code
            : "";

        if (code !== "payment_intent_unexpected_state") {
          throw error;
        }

        intent = await stripe.paymentIntents.retrieve(
          paymentIntentId,
          {},
          { stripeAccount: connectedAccountId },
        );
      }

      if (intent.status !== "canceled") {
        return apiError(
          "FORBIDDEN",
          intent.status === "succeeded"
            ? "This payment has already completed."
            : "This payment is still processing and cannot be cancelled.",
          409,
        );
      }
    }

    const cancellation = await db.runTransaction(async (transaction) => {
      const currentSnapshot = await transaction.get(orderSnapshot.ref);
      const current = currentSnapshot.data();

      if (!currentSnapshot.exists || !current) {
        return "fulfillment_advanced" as const;
      }

      const decision = getPreparedOrderCancellationDecision({
        fulfillmentStatus: current.fulfillmentStatus,
        paymentStatus: current.payment?.status,
      });

      if (decision !== "cancel") {
        return decision;
      }

      transaction.update(orderSnapshot.ref, {
        "payment.status": "cancelled",
        fulfillmentStatus: "cancelled",
        status: "cancelled",
        updatedAt: FieldValue.serverTimestamp(),
      });

      return "cancel" as const;
    });

    if (
      cancellation === "payment_final" ||
      cancellation === "fulfillment_advanced"
    ) {
      return apiError(
        "FORBIDDEN",
        cancellation === "payment_final"
          ? "This payment has already completed."
          : "This order can no longer be cancelled from checkout.",
        409,
      );
    }

    return apiSuccess({ cancelled: true });
  } catch (error) {
    if (error instanceof CheckoutError) {
      return apiError(error.code, error.message, error.status);
    }

    return apiError(
      "INTERNAL_ERROR",
      "Checkout could not be cancelled.",
      500,
    );
  }
}
