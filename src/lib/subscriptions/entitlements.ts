import "server-only";

import type { Firestore } from "firebase-admin/firestore";
import {
  Restaurant,
  SubscriptionRecord,
  SubscriptionTier,
} from "@/types";
import { restaurantHasWebPaymentEntitlement } from "@/lib/subscription-access";

function timestampMillis(value: unknown) {
  if (
    value &&
    typeof value === "object" &&
    "toMillis" in value &&
    typeof value.toMillis === "function"
  ) {
    return value.toMillis();
  }

  return 0;
}

export async function getRestaurantOwnerSubscription(
  db: Firestore,
  restaurant: Pick<
    Restaurant,
    "ownerId" | "plan" | "subscriptionPlan" | "subscriptionStatus" | "isActive"
  >,
) {
  const snapshot = await db
    .collection("subscriptions")
    .where("userId", "==", restaurant.ownerId)
    .limit(20)
    .get();
  const subscriptions = snapshot.docs
    .map(
      (doc) =>
        ({
          id: doc.id,
          ...doc.data(),
        }) as SubscriptionRecord,
    )
    .sort(
      (left, right) =>
        timestampMillis(right.updatedAt) - timestampMillis(left.updatedAt),
    );

  return (
    subscriptions.find((item) =>
      restaurantHasWebPaymentEntitlement(restaurant, item),
    ) ||
    subscriptions[0] ||
    null
  );
}

export async function getRestaurantPaymentEntitlement(
  db: Firestore,
  restaurant: Pick<
    Restaurant,
    "ownerId" | "plan" | "subscriptionPlan" | "subscriptionStatus" | "isActive"
  >,
) {
  const subscription = await getRestaurantOwnerSubscription(db, restaurant);
  const eligible = restaurantHasWebPaymentEntitlement(
    restaurant,
    subscription,
  );
  const plan =
    subscription?.plan ||
    restaurant.subscriptionPlan ||
    restaurant.plan ||
    SubscriptionTier.Starter;

  return {
    eligible,
    plan,
    status: subscription?.status || restaurant.subscriptionStatus || null,
    subscription,
  };
}
