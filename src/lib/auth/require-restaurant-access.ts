import "server-only";

import type { DecodedIdToken } from "firebase-admin/auth";
import type {
  DocumentReference,
  Firestore,
} from "firebase-admin/firestore";
import { requireFirebaseUser } from "@/lib/auth/server";
import { getAdminDb } from "@/lib/firebase/admin";
import {
  hasPermission,
} from "@/lib/plans";
import { getRestaurantPaymentEntitlement } from "@/lib/subscriptions/entitlements";
import { stripeApiError } from "@/lib/stripe/errors";
import {
  AppPermission,
  DelegateAccess,
  Restaurant,
  SubscriptionTier,
  UserProfile,
  UserRole,
} from "@/types";

export type RestaurantAccessContext = {
  db: Firestore;
  user: DecodedIdToken;
  restaurant: Restaurant;
  restaurantRef: DocumentReference;
  profile: UserProfile;
};

type RestaurantAccessResult =
  | {
      ok: true;
      context: RestaurantAccessContext;
    }
  | {
      ok: false;
      response: ReturnType<typeof stripeApiError>;
    };

function normalizedRestaurantId(value: unknown) {
  return typeof value === "string" ? value.trim().slice(0, 160) : "";
}

async function getActiveDelegateAccess({
  db,
  restaurantId,
  userId,
}: {
  db: Firestore;
  restaurantId: string;
  userId: string;
}) {
  const snapshot = await db
    .collection("delegateAccess")
    .where("delegateUserId", "==", userId)
    .limit(100)
    .get();

  const match = snapshot.docs.find((document) => {
    const delegate = document.data() as DelegateAccess;

    return (
      delegate.restaurantId === restaurantId &&
      delegate.status === "active"
    );
  });

  return match
    ? ({ id: match.id, ...match.data() } as DelegateAccess)
    : null;
}

export async function requireRestaurantAccess(
  request: Request,
  restaurantIdValue: unknown,
  permission: AppPermission = AppPermission.ManageBilling,
): Promise<RestaurantAccessResult> {
  const restaurantId = normalizedRestaurantId(restaurantIdValue);

  if (!restaurantId) {
    return {
      ok: false,
      response: stripeApiError(
        "INVALID_REQUEST",
        "Choose a restaurant before managing payments.",
        400,
      ),
    };
  }

  const { user } = await requireFirebaseUser(request);

  if (!user) {
    return {
      ok: false,
      response: stripeApiError(
        "UNAUTHENTICATED",
        "Sign in before managing restaurant payments.",
        401,
      ),
    };
  }

  const db = getAdminDb();

  if (!db) {
    return {
      ok: false,
      response: stripeApiError(
        "INTERNAL_ERROR",
        "Payment management is temporarily unavailable.",
        500,
      ),
    };
  }

  const restaurantRef = db.collection("restaurants").doc(restaurantId);
  const [restaurantSnapshot, profileSnapshot] = await Promise.all([
    restaurantRef.get(),
    db.collection("users").doc(user.uid).get(),
  ]);

  if (!restaurantSnapshot.exists) {
    return {
      ok: false,
      response: stripeApiError(
        "NOT_FOUND",
        "Restaurant not found.",
        404,
      ),
    };
  }

  const restaurant = {
    id: restaurantSnapshot.id,
    ...restaurantSnapshot.data(),
  } as Restaurant;
  const storedProfile = profileSnapshot.exists
    ? ({
        id: profileSnapshot.id,
        ...profileSnapshot.data(),
      } as UserProfile)
    : null;
  const isOwner = restaurant.ownerId === user.uid;
  const isSuperAdmin = storedProfile?.role === UserRole.SuperAdmin;
  const isPartnerRestaurant =
    storedProfile?.role === UserRole.Partner &&
    (Boolean(
      storedProfile.partnerId &&
        restaurant.partnerId === storedProfile.partnerId,
    ) ||
      Boolean(storedProfile.restaurantIds?.includes(restaurant.id)));
  const delegateAccess =
    isOwner || isSuperAdmin || isPartnerRestaurant
      ? null
      : await getActiveDelegateAccess({
          db,
          restaurantId: restaurant.id,
          userId: user.uid,
        });
  const hasRestaurantAccess =
    isOwner ||
    isSuperAdmin ||
    isPartnerRestaurant ||
    Boolean(delegateAccess);

  if (!hasRestaurantAccess) {
    return {
      ok: false,
      response: stripeApiError(
        "FORBIDDEN",
        "You do not have access to this restaurant.",
        403,
      ),
    };
  }

  const profile: UserProfile = delegateAccess
    ? {
        ...(storedProfile || {
          id: user.uid,
          email: user.email || "",
          displayName: user.name || user.email || "Restaurant delegate",
          plan: SubscriptionTier.Starter,
          createdAt: "",
        }),
        role: UserRole.Delegate,
        permissions: delegateAccess.permissions || [],
      }
    : storedProfile || {
        id: user.uid,
        email: user.email || "",
        displayName: user.name || user.email || "Restaurant owner",
        plan: restaurant.subscriptionPlan || restaurant.plan,
        role: isSuperAdmin ? UserRole.SuperAdmin : UserRole.Owner,
        permissions: [],
        createdAt: "",
      };

  if (!hasPermission(profile, permission)) {
    return {
      ok: false,
      response: stripeApiError(
        "FORBIDDEN",
        "You do not have permission to manage restaurant billing.",
        403,
      ),
    };
  }

  return {
    ok: true,
    context: {
      db,
      user,
      restaurant,
      restaurantRef,
      profile,
    },
  };
}

export async function requireWebPaymentsEntitlement(
  context: RestaurantAccessContext,
) {
  const restaurantState = context.restaurant as Restaurant & {
    isSuspended?: boolean;
    suspended?: boolean;
  };

  if (
    context.restaurant.isActive === false ||
    restaurantState.isSuspended === true ||
    restaurantState.suspended === true
  ) {
    return stripeApiError(
      "FORBIDDEN",
      "Payments are unavailable while this restaurant is inactive.",
      403,
    );
  }

  const entitlement = await getRestaurantPaymentEntitlement(
    context.db,
    context.restaurant,
  );

  if (!entitlement.eligible) {
    return stripeApiError(
      "PREMIUM_REQUIRED",
      "An active Premium subscription or higher is required for online payments.",
      403,
    );
  }

  return null;
}
