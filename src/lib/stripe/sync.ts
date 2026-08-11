import { FieldValue } from "firebase-admin/firestore";
import Stripe from "stripe";
import { getAdminDb } from "@/lib/firebase/admin";
import { getDefaultRoleForPlan } from "@/lib/plans";
import { getPlanFromStripePriceId, getStripe } from "@/lib/stripe/server";
import { SubscriptionRecord, SubscriptionTier, UserRole } from "@/types";

const ACTIVE_STATUSES = new Set<Stripe.Subscription.Status>([
  "active",
  "trialing",
]);

function statusRank(status: Stripe.Subscription.Status) {
  if (status === "active") {
    return 4;
  }

  if (status === "trialing") {
    return 3;
  }

  if (status === "past_due") {
    return 2;
  }

  if (status === "incomplete" || status === "unpaid") {
    return 1;
  }

  return 0;
}

function getSubscriptionUpdatedAt(subscription: Stripe.Subscription) {
  return subscription.created || 0;
}

function getSubscriptionPeriod(subscription: Stripe.Subscription) {
  const period = subscription as Stripe.Subscription & {
    current_period_start?: number;
    current_period_end?: number;
  };
  const nextPeriod: Pick<
    SubscriptionRecord,
    "currentPeriodStart" | "currentPeriodEnd"
  > = {};

  if (period.current_period_start) {
    nextPeriod.currentPeriodStart = new Date(
      period.current_period_start * 1000,
    ).toISOString();
  }

  if (period.current_period_end) {
    nextPeriod.currentPeriodEnd = new Date(
      period.current_period_end * 1000,
    ).toISOString();
  }

  return nextPeriod;
}

function toSubscriptionRecord({
  subscription,
  userId,
}: {
  subscription: Stripe.Subscription;
  userId: string;
}): SubscriptionRecord {
  const firstItem = subscription.items.data[0];
  const plan = getPlanFromStripePriceId(firstItem?.price.id);
  const period = getSubscriptionPeriod(subscription);

  return {
    id: subscription.id,
    userId,
    stripeCustomerId: String(subscription.customer),
    stripeSubscriptionId: subscription.id,
    plan,
    currentPlan: plan,
    status: subscription.status as SubscriptionRecord["status"],
    ...period,
    createdAt: new Date(subscription.created * 1000).toISOString(),
    updatedAt: new Date(getSubscriptionUpdatedAt(subscription) * 1000).toISOString(),
  };
}

async function findCustomerId({
  userId,
  email,
  existingCustomerId,
}: {
  userId: string;
  email?: string;
  existingCustomerId?: string;
}) {
  const stripe = getStripe();

  if (!stripe) {
    return null;
  }

  if (existingCustomerId) {
    return existingCustomerId;
  }

  const byMetadata = await stripe.customers.search({
    query: `metadata['userId']:'${userId}'`,
    limit: 1,
  });

  if (byMetadata.data[0]) {
    return byMetadata.data[0].id;
  }

  if (email) {
    const byEmail = await stripe.customers.search({
      query: `email:'${email}'`,
      limit: 1,
    });

    if (byEmail.data[0]) {
      return byEmail.data[0].id;
    }
  }

  return null;
}

export async function syncStripeSubscriptionForUser({
  userId,
  email,
}: {
  userId: string;
  email?: string;
}) {
  const stripe = getStripe();
  const adminDb = getAdminDb();

  if (!stripe || !adminDb) {
    throw new Error("Stripe or Firebase Admin is not configured.");
  }

  const userRef = adminDb.collection("users").doc(userId);
  const userSnapshot = await userRef.get();
  const userData = userSnapshot.data() || {};
  const stripeCustomerId = await findCustomerId({
    userId,
    email: email || (userData.email as string | undefined),
    existingCustomerId: userData.stripeCustomerId as string | undefined,
  });

  if (!stripeCustomerId) {
    return {
      stripeCustomerId: null,
      subscription: null,
      plan: (userData.plan as SubscriptionTier) || SubscriptionTier.Starter,
    };
  }

  await userRef.set(
    {
      stripeCustomerId,
      updatedAt: FieldValue.serverTimestamp(),
    },
    { merge: true },
  );

  const subscriptions = await stripe.subscriptions.list({
    customer: stripeCustomerId,
    status: "all",
    limit: 20,
  });

  const currentSubscription =
    subscriptions.data
      .filter((subscription) => subscription.status !== "canceled")
      .sort((a, b) => {
        const rankDiff = statusRank(b.status) - statusRank(a.status);

        if (rankDiff !== 0) {
          return rankDiff;
        }

        return getSubscriptionUpdatedAt(b) - getSubscriptionUpdatedAt(a);
      })[0] || null;

  if (!currentSubscription) {
    await userRef.set(
      {
        plan: SubscriptionTier.Starter,
        updatedAt: FieldValue.serverTimestamp(),
      },
      { merge: true },
    );

    const restaurantSnapshot = await adminDb
      .collection("restaurants")
      .where("ownerId", "==", userId)
      .get();

    await Promise.all(
      restaurantSnapshot.docs.map((restaurant) =>
        restaurant.ref.set(
          {
            plan: SubscriptionTier.Starter,
            subscriptionPlan: SubscriptionTier.Starter,
            subscriptionStatus: "canceled",
            updatedAt: FieldValue.serverTimestamp(),
          },
          { merge: true },
        ),
      ),
    );

    return {
      stripeCustomerId,
      subscription: null,
      plan: SubscriptionTier.Starter,
    };
  }

  const record = toSubscriptionRecord({
    subscription: currentSubscription,
    userId,
  });
  const syncedPlan = ACTIVE_STATUSES.has(currentSubscription.status)
    ? record.plan
    : SubscriptionTier.Starter;

  await adminDb.collection("subscriptions").doc(record.stripeSubscriptionId).set(
    {
      ...record,
      plan: syncedPlan,
      currentPlan: syncedPlan,
      storageUsedBytes: userData.storageUsedBytes || 0,
      restaurantCount: userData.restaurantIds?.length || 1,
      updatedAt: FieldValue.serverTimestamp(),
      createdAt: FieldValue.serverTimestamp(),
    },
    { merge: true },
  );

  await userRef.set(
    {
      plan: syncedPlan,
      role:
        userData.role && userData.role !== UserRole.Owner
          ? userData.role
          : getDefaultRoleForPlan(syncedPlan),
      stripeCustomerId,
      updatedAt: FieldValue.serverTimestamp(),
    },
    { merge: true },
  );

  const restaurantSnapshot = await adminDb
    .collection("restaurants")
    .where("ownerId", "==", userId)
    .get();

  await Promise.all(
    restaurantSnapshot.docs.map((restaurant) =>
      restaurant.ref.set(
        {
          plan: syncedPlan,
          subscriptionPlan: syncedPlan,
          subscriptionStatus: currentSubscription.status,
          updatedAt: FieldValue.serverTimestamp(),
        },
        { merge: true },
      ),
    ),
  );

  return {
    stripeCustomerId,
    subscription: {
      ...record,
      plan: syncedPlan,
    },
    plan: syncedPlan,
  };
}
