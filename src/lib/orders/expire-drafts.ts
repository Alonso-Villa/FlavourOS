import "server-only";

import {
  FieldValue,
  Timestamp,
} from "firebase-admin/firestore";
import type { Firestore } from "firebase-admin/firestore";
import { getStripeServer } from "@/lib/stripe/server";

export async function expireDraftOrders({
  db,
  limit = 100,
}: {
  db: Firestore;
  limit?: number;
}) {
  const now = Timestamp.now();
  const snapshot = await db
    .collection("restaurantOrders")
    .where("fulfillmentStatus", "==", "draft")
    .where("expiresAt", "<=", now)
    .orderBy("expiresAt", "asc")
    .limit(Math.max(1, Math.min(limit, 250)))
    .get();
  const stripe = getStripeServer();
  let expired = 0;
  let skipped = 0;
  let failed = 0;

  for (const orderSnapshot of snapshot.docs) {
    const order = orderSnapshot.data();

    if (
      order.payment?.status === "paid" ||
      order.fulfillmentStatus !== "draft"
    ) {
      skipped += 1;
      continue;
    }

    try {
      const paymentIntentId = order.payment?.paymentIntentId;
      const connectedAccountId = order.payment?.connectedAccountId;

      if (paymentIntentId && connectedAccountId) {
        const intent = await stripe.paymentIntents.retrieve(
          paymentIntentId,
          {},
          { stripeAccount: connectedAccountId },
        );

        if (!["succeeded", "canceled"].includes(intent.status)) {
          await stripe.paymentIntents.cancel(
            paymentIntentId,
            {},
            {
              stripeAccount: connectedAccountId,
              idempotencyKey: `expire-order:${orderSnapshot.id}`,
            },
          );
        }

        if (intent.status === "succeeded") {
          skipped += 1;
          continue;
        }
      }

      const marked = await db.runTransaction(async (transaction) => {
        const current = await transaction.get(orderSnapshot.ref);
        const data = current.data();
        const expiresAt =
          data?.expiresAt instanceof Timestamp
            ? data.expiresAt.toMillis()
            : Number.POSITIVE_INFINITY;

        if (
          !current.exists ||
          data?.fulfillmentStatus !== "draft" ||
          data?.payment?.status === "paid" ||
          expiresAt > Date.now()
        ) {
          return false;
        }

        transaction.update(orderSnapshot.ref, {
          fulfillmentStatus: "expired",
          status: "abandoned",
          "payment.status": "cancelled",
          expiredAt: FieldValue.serverTimestamp(),
          updatedAt: FieldValue.serverTimestamp(),
        });
        transaction.set(
          db
            .collection("restaurants")
            .doc(String(data.restaurantId))
            .collection("auditLogs")
            .doc(`order_expired_${orderSnapshot.id}`),
          {
            action: "table_order_abandoned",
            actorType: "system",
            actorUserId: null,
            orderId: orderSnapshot.id,
            stripeEventId: null,
            createdAt: FieldValue.serverTimestamp(),
            metadata: { reason: "checkout_expired" },
          },
          { merge: true },
        );
        transaction.set(
          db
            .collection("analytics")
            .doc(`table_order_abandoned_${orderSnapshot.id}`),
          {
            restaurantId: data.restaurantId,
            eventType: "table_order_abandoned",
            orderId: orderSnapshot.id,
            orderType: "dine_in",
            tableOrder: true,
            currency: data.amounts?.currency || null,
            value: data.amounts?.total || 0,
            paymentChannel: "web",
            timestamp: FieldValue.serverTimestamp(),
          },
          { merge: true },
        );

        return true;
      });

      if (marked) {
        expired += 1;
      } else {
        skipped += 1;
      }
    } catch (error) {
      failed += 1;
      console.error("Draft order expiry failed", {
        orderId: orderSnapshot.id,
        errorName: error instanceof Error ? error.name : "UnknownError",
      });
    }
  }

  return {
    scanned: snapshot.size,
    expired,
    skipped,
    failed,
  };
}
