import "server-only";

import { createHash } from "node:crypto";
import { FieldValue } from "firebase-admin/firestore";
import { getAdminDb } from "@/lib/firebase/admin";
import { hasPermission } from "@/lib/plans";
import { canIssueRestaurantRefund } from "@/lib/stripe/refund-invariants";
import { getStripeServer } from "@/lib/stripe/server";
import {
  AppPermission,
  DelegateAccess,
  Restaurant,
  UserProfile,
  UserRole,
} from "@/types";

async function actorCanRefund({
  restaurant,
  actorUserId,
}: {
  restaurant: Restaurant;
  actorUserId: string;
}) {
  const db = getAdminDb();

  if (!db) {
    return false;
  }

  const profileSnapshot = await db
    .collection("users")
    .doc(actorUserId)
    .get();
  const profile = profileSnapshot.exists
    ? ({
        id: profileSnapshot.id,
        ...profileSnapshot.data(),
      } as UserProfile)
    : null;

  const isOwner = restaurant.ownerId === actorUserId;
  const isSuperAdmin = profile?.role === UserRole.SuperAdmin;
  const isAuthorizedPartner =
    profile?.role === UserRole.Partner &&
    (profile.restaurantIds?.includes(restaurant.id) ||
      Boolean(
        profile.partnerId &&
          profile.partnerId === restaurant.partnerId,
      ));
  const profileCanManageBilling = Boolean(
    profile && hasPermission(profile, AppPermission.ManageBilling),
  );

  if (
    canIssueRestaurantRefund({
      isOwner,
      isSuperAdmin,
      isAuthorizedPartner,
      profileCanManageBilling,
    })
  ) {
    return true;
  }

  const delegates = await db
    .collection("delegateAccess")
    .where("delegateUserId", "==", actorUserId)
    .limit(100)
    .get();
  const delegate = delegates.docs
    .map((doc) => ({ id: doc.id, ...doc.data() }) as DelegateAccess)
    .find(
      (item) =>
        item.restaurantId === restaurant.id &&
        item.status === "active",
    );

  return canIssueRestaurantRefund({
    isOwner,
    isSuperAdmin,
    isAuthorizedPartner,
    profileCanManageBilling,
    delegatePermissions: delegate?.permissions,
  });
}

function stripeRefundReason(
  reason: string,
): "duplicate" | "fraudulent" | "requested_by_customer" {
  if (reason === "duplicate" || reason === "fraudulent") {
    return reason;
  }

  return "requested_by_customer";
}

export async function refundOrderPayment({
  orderId,
  amount,
  reason,
  actorUserId,
  requestId,
}: {
  orderId: string;
  amount?: number;
  reason: string;
  actorUserId: string;
  requestId?: string;
}) {
  const db = getAdminDb();

  if (!db) {
    throw new Error("Firebase Admin is not configured.");
  }

  const orderSnapshot = await db
    .collection("restaurantOrders")
    .doc(orderId)
    .get();
  const order = orderSnapshot.data();

  if (!orderSnapshot.exists || !order) {
    throw new Error("Order not found.");
  }

  const restaurantSnapshot = await db
    .collection("restaurants")
    .doc(String(order.restaurantId || ""))
    .get();
  const restaurant = restaurantSnapshot.exists
    ? ({
        id: restaurantSnapshot.id,
        ...restaurantSnapshot.data(),
      } as Restaurant)
    : null;

  if (
    !restaurant ||
    !(await actorCanRefund({ restaurant, actorUserId }))
  ) {
    throw new Error("The actor is not authorized to refund this order.");
  }

  const payment = order.payment;
  const refundable =
    Number(payment?.amountCaptured || 0) -
    Number(payment?.amountRefunded || 0);
  const refundAmount = amount ?? refundable;

  if (
    !payment?.paymentIntentId ||
    !payment?.connectedAccountId ||
    !["paid", "partially_refunded"].includes(payment.status) ||
    !Number.isSafeInteger(refundAmount) ||
    refundAmount <= 0 ||
    refundAmount > refundable
  ) {
    throw new Error("This order does not have a refundable payment.");
  }

  const operationKey =
    requestId ||
    `${orderId}:${refundAmount}:${reason}:${actorUserId}`;
  const operationId = createHash("sha256")
    .update(operationKey)
    .digest("hex");
  const operationRef = db.collection("paymentRefunds").doc(operationId);
  const stripe = getStripeServer();
  const refund = await stripe.refunds.create(
    {
      payment_intent: payment.paymentIntentId,
      amount: refundAmount,
      reason: stripeRefundReason(reason),
      metadata: {
        orderId,
        restaurantId: restaurant.id,
        actorUserId,
        refundOperationId: operationId,
      },
    },
    {
      stripeAccount: payment.connectedAccountId,
      idempotencyKey: `refund-order:${operationId}`,
    },
  );
  const batch = db.batch();
  batch.set(
    operationRef,
    {
      operationId,
      restaurantId: restaurant.id,
      orderId,
      actorUserId,
      amount: refundAmount,
      reason: stripeRefundReason(reason),
      connectedAccountId: payment.connectedAccountId,
      stripeRefundId: refund.id,
      status: refund.status || "pending",
      createdAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp(),
    },
    { merge: true },
  );
  batch.set(
    restaurantSnapshot.ref
      .collection("auditLogs")
      .doc(`refund_${operationId}`),
    {
      action: "order_refund_initiated",
      actorType: "user",
      actorUserId,
      orderId,
      stripeEventId: null,
      createdAt: FieldValue.serverTimestamp(),
      metadata: {
        amount: refundAmount,
        reason: stripeRefundReason(reason),
      },
    },
    { merge: true },
  );
  await batch.commit();

  return {
    refundOperationId: operationId,
    stripeRefundId: refund.id,
    status: refund.status,
  };
}
