import "server-only";

import { createHash } from "node:crypto";
import {
  FieldValue,
  Timestamp,
} from "firebase-admin/firestore";
import type {
  DocumentReference,
  Firestore,
} from "firebase-admin/firestore";
import Stripe from "stripe";
import { getAdminDb } from "@/lib/firebase/admin";
import { getCurrencyMinorUnit } from "@/lib/orders/money";
import { getDefaultRoleForPlan } from "@/lib/plans";
import { getSubscriptionGrantedPlan } from "@/lib/subscription-access";
import { isStripeSecretKeyLiveMode } from "@/lib/stripe/config";
import {
  assertStripeAccountOwnership,
  normalizeStripeConnectStatus,
} from "@/lib/stripe/connect";
import {
  assertConnectedPaymentOrder,
  assertSucceededPaymentMatchesOrder,
  normalizeStripeWebhookAction,
  shouldApplyPaymentIntentFailure,
  stripeWebhookActionRequiresConnectedAccount,
} from "@/lib/stripe/webhook-invariants";
import { getRefundPaymentReconciliation } from "@/lib/stripe/refund-invariants";
import { getPlanFromStripePriceId, getStripeServer } from "@/lib/stripe/server";
import {
  Restaurant,
  SubscriptionStatus,
  SubscriptionTier,
  UserRole,
} from "@/types";

const PROCESSING_LEASE_MS = 5 * 60 * 1000;

class WebhookInProgressError extends Error {}

function safeSubscriptionStatus(
  status: Stripe.Subscription.Status | string,
): SubscriptionStatus {
  if (
    [
      "trialing",
      "active",
      "past_due",
      "canceled",
      "incomplete",
      "unpaid",
    ].includes(status)
  ) {
    return status as SubscriptionStatus;
  }

  return status === "incomplete_expired" ? "canceled" : "unpaid";
}

function getSubscriptionPeriod(subscription: Stripe.Subscription) {
  const period = subscription as Stripe.Subscription & {
    current_period_start?: number;
    current_period_end?: number;
  };

  return {
    ...(period.current_period_start
      ? {
          currentPeriodStart: new Date(
            period.current_period_start * 1000,
          ).toISOString(),
        }
      : {}),
    ...(period.current_period_end
      ? {
          currentPeriodEnd: new Date(
            period.current_period_end * 1000,
          ).toISOString(),
        }
      : {}),
  };
}

async function syncOwnerPlan({
  db,
  userId,
  stripeCustomerId,
  plan,
  status,
}: {
  db: Firestore;
  userId: string;
  stripeCustomerId: string;
  plan: SubscriptionTier;
  status: SubscriptionStatus;
}) {
  if (!userId || userId === "pending_user_link") {
    return;
  }

  const activePlan = getSubscriptionGrantedPlan(plan, status);
  const userRef = db.collection("users").doc(userId);
  const userSnapshot = await userRef.get();
  const userRole = userSnapshot.data()?.role;

  await userRef.set(
    {
      plan: activePlan,
      role:
        userRole && userRole !== UserRole.Owner
          ? userRole
          : getDefaultRoleForPlan(activePlan),
      stripeCustomerId,
      updatedAt: FieldValue.serverTimestamp(),
    },
    { merge: true },
  );

  const restaurants = await db
    .collection("restaurants")
    .where("ownerId", "==", userId)
    .get();

  await Promise.all(
    restaurants.docs.map((restaurant) =>
      restaurant.ref.set(
        {
          plan: activePlan,
          subscriptionPlan: activePlan,
          subscriptionStatus: status,
          updatedAt: FieldValue.serverTimestamp(),
        },
        { merge: true },
      ),
    ),
  );
}

async function processSubscriptionEvent(
  db: Firestore,
  stripe: Stripe,
  event: Stripe.Event,
) {
  if (event.account) {
    return;
  }

  if (event.type === "checkout.session.completed") {
    const session = event.data.object as Stripe.Checkout.Session;

    if (!session.customer || !session.subscription) {
      return;
    }

    const subscriptionId = String(session.subscription);
    const subscription = await stripe.subscriptions.retrieve(subscriptionId);
    const subscriptionCustomerId = String(subscription.customer);
    const sessionCustomerId = String(session.customer);

    if (subscriptionCustomerId !== sessionCustomerId) {
      throw new Error(
        "Checkout Session customer does not match its subscription.",
      );
    }

    const firstItem = subscription.items.data[0];
    const plan = getPlanFromStripePriceId(firstItem?.price.id);
    const status = safeSubscriptionStatus(subscription.status);
    const userId =
      subscription.metadata.userId ||
      session.metadata?.userId ||
      session.client_reference_id ||
      "pending_user_link";
    const subscriptionRef = db.collection("subscriptions").doc(subscriptionId);
    const existing = await subscriptionRef.get();

    await subscriptionRef.set(
      {
        id: subscriptionId,
        userId,
        stripeCustomerId: subscriptionCustomerId,
        stripeSubscriptionId: subscriptionId,
        plan,
        currentPlan: plan,
        status,
        ...getSubscriptionPeriod(subscription),
        ...(existing.exists
          ? {}
          : { createdAt: FieldValue.serverTimestamp() }),
        updatedAt: FieldValue.serverTimestamp(),
      },
      { merge: true },
    );

    await syncOwnerPlan({
      db,
      userId,
      stripeCustomerId: subscriptionCustomerId,
      plan,
      status,
    });
    return;
  }

  if (
    event.type !== "customer.subscription.updated" &&
    event.type !== "customer.subscription.deleted" &&
    event.type !== "customer.subscription.created"
  ) {
    return;
  }

  // Stripe does not guarantee webhook delivery order. Re-read the current
  // subscription so a delayed older event cannot restore a stale paid status
  // or incorrectly revoke an already-recovered subscription.
  const eventSubscription = event.data.object as Stripe.Subscription;
  const subscription = await stripe.subscriptions.retrieve(
    eventSubscription.id,
  );
  const firstItem = subscription.items.data[0];
  const plan = getPlanFromStripePriceId(firstItem?.price.id);
  const userId = subscription.metadata.userId || "pending_user_link";
  const status = safeSubscriptionStatus(subscription.status);
  const ref = db.collection("subscriptions").doc(subscription.id);
  const existing = await ref.get();

  await ref.set(
    {
      id: subscription.id,
      userId,
      stripeCustomerId: String(subscription.customer),
      stripeSubscriptionId: subscription.id,
      plan,
      currentPlan: plan,
      status,
      ...getSubscriptionPeriod(subscription),
      ...(existing.exists
        ? {}
        : { createdAt: FieldValue.serverTimestamp() }),
      updatedAt: FieldValue.serverTimestamp(),
    },
    { merge: true },
  );

  await syncOwnerPlan({
    db,
    userId,
    stripeCustomerId: String(subscription.customer),
    plan,
    status,
  });
}

async function findRestaurantForConnectedAccount(
  db: Firestore,
  accountId: string,
) {
  const mapping = await db
    .collection("stripeConnectedAccounts")
    .doc(accountId)
    .get();
  const mappedRestaurantId = mapping.data()?.restaurantId;

  if (typeof mappedRestaurantId === "string") {
    const mappedRestaurant = await db
      .collection("restaurants")
      .doc(mappedRestaurantId)
      .get();

    if (
      mappedRestaurant.exists &&
      mappedRestaurant.data()?.stripeConnect?.accountId === accountId
    ) {
      return mappedRestaurant;
    }
  }

  const query = await db
    .collection("restaurants")
    .where("stripeConnect.accountId", "==", accountId)
    .limit(1)
    .get();

  return query.docs[0] || null;
}

async function processAccountEvent({
  db,
  stripe,
  event,
}: {
  db: Firestore;
  stripe: Stripe;
  event: Stripe.Event;
}) {
  if (
    event.type !== "account.updated" &&
    event.type !== "capability.updated"
  ) {
    return;
  }

  let account: Stripe.Account;

  if (event.type === "account.updated") {
    account = event.data.object as Stripe.Account;
  } else {
    const capability = event.data.object as Stripe.Capability;
    const accountId =
      typeof capability.account === "string"
        ? capability.account
        : event.account;

    if (!accountId) {
      throw new Error("Connected account event is missing an account.");
    }

    account = await stripe.accounts.retrieve(accountId);
  }

  if (event.account && event.account !== account.id) {
    throw new Error("Connected account context does not match the account.");
  }

  const restaurantDoc = await findRestaurantForConnectedAccount(db, account.id);

  if (!restaurantDoc) {
    throw new Error("Connected account is not mapped to a restaurant.");
  }

  const restaurant = {
    id: restaurantDoc.id,
    ...restaurantDoc.data(),
  } as Restaurant;

  assertStripeAccountOwnership(account, restaurant.id);

  if (restaurant.stripeConnect?.accountId !== account.id) {
    throw new Error("Connected account ownership check failed.");
  }

  const previousStatus =
    restaurant.stripeConnect?.status || "not_connected";
  const status = normalizeStripeConnectStatus(account);
  const requirements = account.requirements;
  const update: Record<string, unknown> = {
    "stripeConnect.status": status,
    "stripeConnect.chargesEnabled": account.charges_enabled,
    "stripeConnect.payoutsEnabled": account.payouts_enabled,
    "stripeConnect.detailsSubmitted": account.details_submitted,
    "stripeConnect.currentlyDue": requirements?.currently_due || [],
    "stripeConnect.eventuallyDue": requirements?.eventually_due || [],
    "stripeConnect.pastDue": requirements?.past_due || [],
    "stripeConnect.disabledReason": requirements?.disabled_reason || null,
    "stripeConnect.country": account.country || null,
    "stripeConnect.defaultCurrency": account.default_currency || null,
    "stripeConnect.lastSyncedAt": FieldValue.serverTimestamp(),
    "stripeConnect.testMode": !isStripeSecretKeyLiveMode(),
    updatedAt: FieldValue.serverTimestamp(),
  };

  if (status === "active" && !restaurant.stripeConnect?.connectedAt) {
    update["stripeConnect.connectedAt"] = FieldValue.serverTimestamp();
  }

  await restaurantDoc.ref.update(update);
  await db.collection("stripeConnectedAccounts").doc(account.id).set(
    {
      accountId: account.id,
      restaurantId: restaurant.id,
      livemode: isStripeSecretKeyLiveMode(),
      updatedAt: FieldValue.serverTimestamp(),
    },
    { merge: true },
  );

  const auditAction =
    status === "active" && previousStatus !== "active"
      ? "stripe_connect_completed"
      : status === "requirements_due" || status === "restricted"
        ? "stripe_connect_requirements_due"
        : "stripe_connect_status_synced";

  await restaurantDoc.ref
    .collection("auditLogs")
    .doc(`stripe_${event.id}`)
    .set(
      {
        action: auditAction,
        actorType: "stripe",
        actorUserId: null,
        orderId: null,
        stripeEventId: event.id,
        createdAt: FieldValue.serverTimestamp(),
        metadata: {
          status,
          chargesEnabled: account.charges_enabled,
          payoutsEnabled: account.payouts_enabled,
          testMode: !isStripeSecretKeyLiveMode(),
        },
      },
      { merge: true },
    );

  if (
    auditAction === "stripe_connect_completed" ||
    auditAction === "stripe_connect_requirements_due"
  ) {
    await db
      .collection("analytics")
      .doc(`${auditAction}_${restaurant.id}`)
      .set(
        {
          restaurantId: restaurant.id,
          eventType: auditAction,
          planTier:
            restaurant.subscriptionPlan || restaurant.plan,
          testMode: !isStripeSecretKeyLiveMode(),
          timestamp: FieldValue.serverTimestamp(),
        },
        { merge: true },
      );
  }
}

function customerProfileId(
  restaurantId: string,
  customer: Record<string, unknown>,
) {
  const identity = String(
    customer.email || customer.phone || customer.name || "",
  )
    .trim()
    .toLowerCase();

  if (!identity || identity === "table guest") {
    return null;
  }

  return createHash("sha256")
    .update(`${restaurantId}:${identity}`)
    .digest("hex");
}

async function processPaymentIntentSucceeded(
  db: Firestore,
  event: Stripe.Event,
  intent: Stripe.PaymentIntent,
) {
  const orderId = intent.metadata.orderId;

  if (!orderId) {
    throw new Error("PaymentIntent is missing order metadata.");
  }

  const orderRef = db.collection("restaurantOrders").doc(orderId);
  const result = await db.runTransaction(async (transaction) => {
    const orderSnapshot = await transaction.get(orderRef);
    const order = orderSnapshot.data();

    if (!orderSnapshot.exists || !order) {
      throw new Error("Payment order was not found.");
    }

    assertSucceededPaymentMatchesOrder({
      order,
      eventAccountId: event.account,
      metadataRestaurantId: intent.metadata.restaurantId,
      paymentIntentId: intent.id,
      currency: intent.currency,
      amountReceived: intent.amount_received,
    });

    if (order.payment?.successEventId === event.id) {
      return { newlyPaid: false, shouldWriteSideEffects: true, order };
    }

    if (
      order.payment?.successEventId ||
      ["paid", "partially_refunded", "refunded"].includes(
        order.payment?.status,
      )
    ) {
      return { newlyPaid: false, shouldWriteSideEffects: false, order };
    }

    const customer = (order.customer || {
      name: order.customerName,
      email: order.customerEmail,
      phone: order.customerPhone,
    }) as Record<string, unknown>;
    const profileId = customerProfileId(order.restaurantId, customer);
    let profileRef: DocumentReference | null = null;
    let profileExists = false;

    if (profileId) {
      profileRef = db.collection("customerProfiles").doc(profileId);
      const profile = await transaction.get(profileRef);
      profileExists = profile.exists;
    }

    const latestChargeId =
      typeof intent.latest_charge === "string"
        ? intent.latest_charge
        : intent.latest_charge?.id || null;
    transaction.update(orderRef, {
      status: "new",
      fulfillmentStatus: "submitted",
      "payment.status": "paid",
      "payment.amountAuthorized": intent.amount,
      "payment.amountCaptured": intent.amount_received,
      "payment.latestChargeId": latestChargeId,
      "payment.paymentMethodType":
        intent.payment_method_types[0] || "card",
      "payment.paidAt": FieldValue.serverTimestamp(),
      "payment.successEventId": event.id,
      submittedAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp(),
    });

    if (profileRef) {
      const divisor =
        10 **
        getCurrencyMinorUnit(String(order.amounts?.currency || "usd"));
      transaction.set(
        profileRef,
        {
          restaurantId: order.restaurantId,
          name: String(customer.name || "Guest").slice(0, 80),
          email: String(customer.email || "").slice(0, 160),
          phone: String(customer.phone || "").slice(0, 40),
          visits: FieldValue.increment(1),
          totalSpend: FieldValue.increment(intent.amount_received / divisor),
          lastOrderAt: FieldValue.serverTimestamp(),
          ...(profileExists
            ? {}
            : { createdAt: FieldValue.serverTimestamp() }),
          updatedAt: FieldValue.serverTimestamp(),
        },
        { merge: true },
      );
    }

    return {
      newlyPaid: true,
      shouldWriteSideEffects: true,
      order: {
        ...order,
        payment: {
          ...order.payment,
          status: "paid",
          amountCaptured: intent.amount_received,
        },
      },
    };
  });

  if (!result.shouldWriteSideEffects) {
    return;
  }

  const order = result.order;
  await Promise.all([
    db
      .collection("analytics")
      .doc(`checkout_payment_succeeded_${event.id}`)
      .set(
        {
          restaurantId: order.restaurantId,
          eventType: "checkout_payment_succeeded",
          orderId,
          orderType: "dine_in",
          tableOrder: true,
          currency: intent.currency,
          value: intent.amount_received,
          paymentChannel: "web",
          testMode: !event.livemode,
          timestamp: FieldValue.serverTimestamp(),
        },
        { merge: true },
      ),
    db
      .collection("analytics")
      .doc(`table_order_submitted_${event.id}`)
      .set(
        {
          restaurantId: order.restaurantId,
          eventType: "table_order_submitted",
          orderId,
          orderType: "dine_in",
          tableOrder: true,
          currency: intent.currency,
          value: intent.amount_received,
          paymentChannel: "web",
          testMode: !event.livemode,
          timestamp: FieldValue.serverTimestamp(),
        },
        { merge: true },
      ),
    db
      .collection("restaurants")
      .doc(order.restaurantId)
      .collection("auditLogs")
      .doc(`stripe_${event.id}`)
      .set(
        {
          action: "order_payment_succeeded",
          actorType: "stripe",
          actorUserId: null,
          orderId,
          stripeEventId: event.id,
          createdAt: FieldValue.serverTimestamp(),
          metadata: {
            currency: intent.currency,
            amountCaptured: intent.amount_received,
            testMode: !event.livemode,
          },
        },
        { merge: true },
      ),
  ]);
}

async function processPaymentIntentFailure(
  db: Firestore,
  event: Stripe.Event,
  intent: Stripe.PaymentIntent,
  status: "failed" | "cancelled",
) {
  const orderId = intent.metadata.orderId;

  if (!orderId) {
    throw new Error("PaymentIntent is missing order metadata.");
  }

  const failureCode =
    status === "failed"
      ? intent.last_payment_error?.code || "payment_failed"
      : "payment_cancelled";
  const orderRef = db.collection("restaurantOrders").doc(orderId);
  const result = await db.runTransaction(async (transaction) => {
    const snapshot = await transaction.get(orderRef);
    const order = snapshot.data();

    if (!snapshot.exists || !order) {
      throw new Error("Payment order was not found.");
    }

    assertConnectedPaymentOrder({
      order,
      eventAccountId: event.account,
      metadataRestaurantId: intent.metadata.restaurantId,
      paymentIntentId: intent.id,
    });

    if (!shouldApplyPaymentIntentFailure(order, status)) {
      return { updated: false, order };
    }

    const terminalFulfillment = ["cancelled", "expired"].includes(
      order.fulfillmentStatus,
    );
    transaction.update(orderRef, {
      "payment.status": status,
      "payment.failureCode": failureCode,
      "payment.failureMessage":
        status === "failed"
          ? "The payment could not be completed."
          : "The payment was cancelled.",
      ...(status === "failed"
        ? { "payment.failedAt": FieldValue.serverTimestamp() }
        : {}),
      fulfillmentStatus: terminalFulfillment
        ? order.fulfillmentStatus
        : "draft",
      status:
        order.fulfillmentStatus === "cancelled"
          ? "cancelled"
          : "abandoned",
      updatedAt: FieldValue.serverTimestamp(),
    });

    return { updated: true, order };
  });

  if (!result.updated) {
    return;
  }

  const order = result.order;
  await Promise.all([
    db
      .collection("analytics")
      .doc(`checkout_payment_failed_${event.id}`)
      .set(
        {
          restaurantId: order.restaurantId,
          eventType: "checkout_payment_failed",
          orderId,
          orderType: "dine_in",
          tableOrder: true,
          currency: intent.currency,
          value: intent.amount,
          paymentChannel: "web",
          failureCode,
          testMode: !event.livemode,
          timestamp: FieldValue.serverTimestamp(),
        },
        { merge: true },
      ),
    db
      .collection("restaurants")
      .doc(order.restaurantId)
      .collection("auditLogs")
      .doc(`stripe_${event.id}`)
      .set(
        {
          action:
            status === "failed"
              ? "order_payment_failed"
              : "order_payment_cancelled",
          actorType: "stripe",
          actorUserId: null,
          orderId,
          stripeEventId: event.id,
          createdAt: FieldValue.serverTimestamp(),
          metadata: { failureCode, testMode: !event.livemode },
        },
        { merge: true },
      ),
  ]);
}

async function findOrderForCharge(db: Firestore, charge: Stripe.Charge) {
  const metadataOrderId = charge.metadata.orderId;

  if (metadataOrderId) {
    return db.collection("restaurantOrders").doc(metadataOrderId).get();
  }

  const paymentIntentId =
    typeof charge.payment_intent === "string"
      ? charge.payment_intent
      : charge.payment_intent?.id;

  if (!paymentIntentId) {
    return null;
  }

  const query = await db
    .collection("restaurantOrders")
    .where("payment.paymentIntentId", "==", paymentIntentId)
    .limit(1)
    .get();

  return query.docs[0] || null;
}

async function processChargeRefunded(
  db: Firestore,
  event: Stripe.Event,
  charge: Stripe.Charge,
) {
  const orderSnapshot = await findOrderForCharge(db, charge);
  const order = orderSnapshot?.data();

  if (!orderSnapshot || !order) {
    throw new Error("Refunded order was not found.");
  }

  assertConnectedPaymentOrder({
    order,
    eventAccountId: event.account,
  });

  const amountCaptured = Number(
    order.payment?.amountCaptured || charge.amount || 0,
  );
  const reconciliation = getRefundPaymentReconciliation({
    amountCaptured,
    amountRefunded: charge.amount_refunded,
  });

  if (!reconciliation) {
    return;
  }

  await orderSnapshot.ref.update({
    "payment.status": reconciliation.status,
    "payment.amountRefunded": reconciliation.amountRefunded,
    ...(reconciliation.fullyRefunded
      ? { "payment.refundedAt": FieldValue.serverTimestamp() }
      : {}),
    updatedAt: FieldValue.serverTimestamp(),
  });

  await db
    .collection("restaurants")
    .doc(order.restaurantId)
    .collection("auditLogs")
    .doc(`stripe_${event.id}`)
    .set(
      {
        action: reconciliation.fullyRefunded
          ? "order_refund_completed"
          : "order_refund_partially_completed",
        actorType: "stripe",
        actorUserId: null,
        orderId: orderSnapshot.id,
        stripeEventId: event.id,
        createdAt: FieldValue.serverTimestamp(),
        metadata: {
          amountRefunded: reconciliation.amountRefunded,
          currency: charge.currency,
          testMode: !event.livemode,
        },
      },
      { merge: true },
    );
}

async function processEvent(
  db: Firestore,
  stripe: Stripe,
  event: Stripe.Event,
) {
  const action = normalizeStripeWebhookAction(event.type);

  if (
    stripeWebhookActionRequiresConnectedAccount(action) &&
    !event.account
  ) {
    return;
  }

  if (action === "subscription") {
    await processSubscriptionEvent(db, stripe, event);
    return;
  }

  if (action === "connect_account") {
    await processAccountEvent({ db, stripe, event });
    return;
  }

  if (action === "payment_succeeded") {
    await processPaymentIntentSucceeded(
      db,
      event,
      event.data.object as Stripe.PaymentIntent,
    );
    return;
  }

  if (action === "payment_failed") {
    await processPaymentIntentFailure(
      db,
      event,
      event.data.object as Stripe.PaymentIntent,
      "failed",
    );
    return;
  }

  if (action === "payment_cancelled") {
    await processPaymentIntentFailure(
      db,
      event,
      event.data.object as Stripe.PaymentIntent,
      "cancelled",
    );
    return;
  }

  if (action === "refund_updated") {
    const object = event.data.object;
    const refund = object.object === "refund"
      ? (object as Stripe.Refund)
      : null;

    if (refund?.metadata?.refundOperationId) {
      await db
        .collection("paymentRefunds")
        .doc(refund.metadata.refundOperationId)
        .set(
          {
            stripeRefundId: refund.id,
            status: refund.status || "pending",
            amount: refund.amount,
            updatedAt: FieldValue.serverTimestamp(),
          },
          { merge: true },
        );
    }

    const refundChargeId = refund
      ? typeof refund.charge === "string"
        ? refund.charge
        : refund.charge?.id
      : null;

    if (refund && !refundChargeId) {
      throw new Error("Refund event is missing its charge.");
    }

    const charge =
      refund
        ? await stripe.charges.retrieve(
            String(refundChargeId),
            {},
            event.account ? { stripeAccount: event.account } : undefined,
          )
        : (object as Stripe.Charge);
    await processChargeRefunded(db, event, charge);
  }
}

async function claimEvent(db: Firestore, event: Stripe.Event) {
  const ref = db.collection("stripeWebhookEvents").doc(event.id);

  return db.runTransaction(async (transaction) => {
    const snapshot = await transaction.get(ref);
    const data = snapshot.data();

    if (data?.status === "processed") {
      return false;
    }

    const lastAttemptAt =
      data?.lastAttemptAt instanceof Timestamp
        ? data.lastAttemptAt.toMillis()
        : 0;

    if (
      data?.status === "processing" &&
      Date.now() - lastAttemptAt < PROCESSING_LEASE_MS
    ) {
      throw new WebhookInProgressError();
    }

    transaction.set(
      ref,
      {
        eventId: event.id,
        type: event.type,
        accountId: event.account || null,
        livemode: event.livemode,
        status: "processing",
        attempts: FieldValue.increment(1),
        ...(snapshot.exists
          ? {}
          : { receivedAt: FieldValue.serverTimestamp() }),
        lastAttemptAt: FieldValue.serverTimestamp(),
        errorCode: null,
      },
      { merge: true },
    );

    return true;
  });
}

export async function handleStripeWebhookRequest(request: Request) {
  const webhookSecrets = Array.from(
    new Set(
      [
        process.env.STRIPE_WEBHOOK_SECRET,
        process.env.STRIPE_CONNECT_WEBHOOK_SECRET,
      ].filter((secret): secret is string => Boolean(secret?.trim())),
    ),
  );

  if (webhookSecrets.length === 0) {
    return Response.json(
      { error: "Stripe webhook is not configured." },
      { status: 503 },
    );
  }

  const signature = request.headers.get("stripe-signature");

  if (!signature) {
    return Response.json(
      { error: "Missing Stripe signature." },
      { status: 400 },
    );
  }

  const body = await request.text();
  const stripe = getStripeServer();
  let event: Stripe.Event | null = null;

  for (const webhookSecret of webhookSecrets) {
    try {
      event = stripe.webhooks.constructEvent(body, signature, webhookSecret);
      break;
    } catch {
      // Platform and connected-account event destinations have independent
      // signing secrets. Try each configured destination secret.
    }
  }

  if (!event) {
    return Response.json(
      { error: "Invalid Stripe signature." },
      { status: 400 },
    );
  }

  const db = getAdminDb();

  if (!db) {
    return Response.json(
      { error: "Webhook storage is not configured." },
      { status: 503 },
    );
  }

  let claimed: boolean;

  try {
    claimed = await claimEvent(db, event);
  } catch (error) {
    if (error instanceof WebhookInProgressError) {
      return Response.json(
        { received: false, retry: true },
        { status: 409 },
      );
    }

    return Response.json(
      { error: "Webhook event could not be claimed." },
      { status: 500 },
    );
  }

  if (!claimed) {
    return Response.json({ received: true, duplicate: true });
  }

  const eventRef = db.collection("stripeWebhookEvents").doc(event.id);

  try {
    await processEvent(db, stripe, event);
    await eventRef.update({
      status: "processed",
      processedAt: FieldValue.serverTimestamp(),
      errorCode: null,
    });

    return Response.json({ received: true });
  } catch (error) {
    console.error("Stripe webhook processing failed", {
      eventId: event.id,
      type: event.type,
      errorName: error instanceof Error ? error.name : "UnknownError",
    });
    await eventRef.update({
      status: "failed",
      errorCode: "handler_failed",
      failedAt: FieldValue.serverTimestamp(),
    });

    return Response.json(
      { error: "Webhook processing failed." },
      { status: 500 },
    );
  }
}
