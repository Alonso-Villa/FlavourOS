import { FieldValue } from "firebase-admin/firestore";
import { NextResponse } from "next/server";
import { z } from "zod";
import { requireFirebaseUser } from "@/lib/auth/server";
import { getAdminDb } from "@/lib/firebase/admin";
import {
  canManageMultipleRestaurants,
  getDefaultRoleForPlan,
  getPlanDetails,
  PLAN_ORDER,
} from "@/lib/plans";
import {
  sanitizeRestaurantLinks,
  sanitizeRestaurantSocialLinks,
} from "@/lib/restaurant-links";
import {
  Restaurant,
  SubscriptionRecord,
  SubscriptionTier,
  UserProfile,
  UserRole,
} from "@/types";

const createRestaurantSchema = z
  .object({
    sourceRestaurantId: z.string().trim().min(1).max(160),
    restaurant: z
      .object({
        id: z
          .string()
          .trim()
          .min(12)
          .max(160)
          .regex(/^restaurant_[a-zA-Z0-9_-]+$/),
        name: z.string().trim().min(2).max(160),
        slug: z
          .string()
          .trim()
          .min(2)
          .max(160)
          .regex(/^[a-z0-9-]+$/),
      })
      .strict(),
  })
  .strict();

const eligibleSubscriptionStatuses = new Set(["active", "trialing"]);

class RestaurantCreationError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly code: string,
  ) {
    super(message);
  }
}

function planRank(plan: SubscriptionTier) {
  return PLAN_ORDER.indexOf(plan);
}

function selectAgencySubscription(
  subscriptions: SubscriptionRecord[],
) {
  return (
    subscriptions
      .filter((subscription) =>
        eligibleSubscriptionStatuses.has(subscription.status),
      )
      .sort((left, right) => planRank(right.plan) - planRank(left.plan))[0] ||
    null
  );
}

function safeString(value: unknown, fallback: string, maxLength: number) {
  return typeof value === "string"
    ? value.trim().slice(0, maxLength)
    : fallback;
}

function buildRestaurant({
  id,
  name,
  slug,
  ownerId,
  source,
  plan,
  subscriptionStatus,
  partnerId,
}: {
  id: string;
  name: string;
  slug: string;
  ownerId: string;
  source: Restaurant;
  plan: SubscriptionTier;
  subscriptionStatus: Restaurant["subscriptionStatus"];
  partnerId?: string;
}) {
  const restaurant: Omit<Restaurant, "createdAt" | "updatedAt"> & {
    createdAt: FirebaseFirestore.FieldValue;
    updatedAt: FirebaseFirestore.FieldValue;
  } = {
    id,
    ownerId,
    ...(partnerId ? { partnerId } : {}),
    slug,
    name,
    logo: safeString(source.logo, "", 2048),
    coverImage: safeString(source.coverImage, "", 2048),
    coverVideo: safeString(source.coverVideo, "", 2048),
    primaryColor: safeString(source.primaryColor, "#1F2D60", 64),
    secondaryColor: safeString(source.secondaryColor, "#363636", 64),
    backgroundColor: safeString(source.backgroundColor, "#F7F8FA", 64),
    titleColor: safeString(source.titleColor, "#323232", 64),
    subtitleColor: safeString(source.subtitleColor, "#737373", 64),
    buttonColor: safeString(source.buttonColor, "#1F2D60", 64),
    containerColor: safeString(source.containerColor, "#FFFFFF", 64),
    fontFamily: safeString(source.fontFamily, "Poppins", 120),
    menuStyle: ["editorial", "minimal", "immersive"].includes(
      source.menuStyle,
    )
      ? source.menuStyle
      : "editorial",
    description: safeString(source.description, "", 5000),
    socialLinks: sanitizeRestaurantSocialLinks(source.socialLinks),
    actionLinks: sanitizeRestaurantLinks(
      source.actionLinks,
      "action",
      8,
    ),
    plan,
    subscriptionPlan: plan,
    subscriptionStatus,
    locationId: id,
    defaultCurrency: safeString(source.defaultCurrency, "usd", 8).toLowerCase(),
    ordering: {
      tableOrdersEnabled: false,
      paymentMode: "pay_at_restaurant",
      ...(typeof source.ordering?.requireCustomerName === "boolean"
        ? { requireCustomerName: source.ordering.requireCustomerName }
        : {}),
      ...(typeof source.ordering?.requireCustomerPhone === "boolean"
        ? { requireCustomerPhone: source.ordering.requireCustomerPhone }
        : {}),
    },
    ...(source.tax ? { tax: source.tax } : {}),
    serviceFeeBps: Math.max(
      0,
      Math.min(10_000, Math.trunc(source.serviceFeeBps || 0)),
    ),
    storageUsedBytes: 0,
    isActive: true,
    createdAt: FieldValue.serverTimestamp(),
    updatedAt: FieldValue.serverTimestamp(),
  };

  return restaurant;
}

export async function POST(request: Request) {
  const { user, response } = await requireFirebaseUser(request);

  if (!user) {
    return response;
  }

  const parsed = createRestaurantSchema.safeParse(
    await request.json().catch(() => null),
  );

  if (!parsed.success) {
    return NextResponse.json(
      {
        code: "INVALID_REQUEST",
        error: "Review the restaurant name and URL, then try again.",
      },
      { status: 400 },
    );
  }

  const db = getAdminDb();

  if (!db) {
    return NextResponse.json(
      {
        code: "SERVER_NOT_CONFIGURED",
        error: "Restaurant creation is temporarily unavailable.",
      },
      { status: 503 },
    );
  }

  try {
    const input = parsed.data;
    const [profileSnapshot, sourceSnapshot, subscriptionSnapshot, ownedSnapshot] =
      await Promise.all([
        db.collection("users").doc(user.uid).get(),
        db.collection("restaurants").doc(input.sourceRestaurantId).get(),
        db
          .collection("subscriptions")
          .where("userId", "==", user.uid)
          .limit(20)
          .get(),
        db.collection("restaurants").where("ownerId", "==", user.uid).get(),
      ]);
    const profile = profileSnapshot.exists
      ? ({
          id: profileSnapshot.id,
          ...profileSnapshot.data(),
        } as UserProfile)
      : null;
    const source = sourceSnapshot.exists
      ? ({
          id: sourceSnapshot.id,
          ...sourceSnapshot.data(),
        } as Restaurant)
      : null;

    if (!profile || !source || source.ownerId !== user.uid) {
      throw new RestaurantCreationError(
        "Only the restaurant owner can create another restaurant.",
        403,
        "FORBIDDEN",
      );
    }

    const subscription = selectAgencySubscription(
      subscriptionSnapshot.docs.map(
        (document) =>
          ({
            id: document.id,
            ...document.data(),
          }) as SubscriptionRecord,
      ),
    );
    const isSuperAdmin =
      user.role === UserRole.SuperAdmin || user.superAdmin === true;
    const plan =
      subscription?.plan ||
      (isSuperAdmin ? profile.plan : SubscriptionTier.Starter);
    const authorizationProfile: UserProfile = isSuperAdmin
      ? { ...profile, role: UserRole.SuperAdmin }
      : { ...profile, role: getDefaultRoleForPlan(plan) };

    if (
      !isSuperAdmin &&
      (!subscription ||
        !canManageMultipleRestaurants(plan, authorizationProfile))
    ) {
      throw new RestaurantCreationError(
        "An active Partner or Enterprise subscription is required.",
        403,
        "AGENCY_PLAN_REQUIRED",
      );
    }

    const restaurantLimit = getPlanDetails(plan).permissions.restaurants;
    const knownRestaurantIds = new Set(
      ownedSnapshot.docs.map((document) => document.id),
    );
    const userRef = db.collection("users").doc(user.uid);
    const restaurantRef = db
      .collection("restaurants")
      .doc(input.restaurant.id);
    const subscriptionRef = subscription
      ? db.collection("subscriptions").doc(subscription.id)
      : null;
    const restaurant = buildRestaurant({
      ...input.restaurant,
      ownerId: user.uid,
      source,
      plan,
      subscriptionStatus:
        subscription?.status || source.subscriptionStatus || "active",
      partnerId: profile.partnerId,
    });

    const result = await db.runTransaction(async (transaction) => {
      const [currentProfile, existingRestaurant] = await Promise.all([
        transaction.get(userRef),
        transaction.get(restaurantRef),
      ]);

      if (!currentProfile.exists) {
        throw new RestaurantCreationError(
          "Your account profile could not be found.",
          404,
          "PROFILE_NOT_FOUND",
        );
      }

      if (existingRestaurant.exists) {
        const existing = existingRestaurant.data();

        if (
          existing?.ownerId === user.uid &&
          existing?.slug === input.restaurant.slug
        ) {
          return { alreadyExists: true };
        }

        throw new RestaurantCreationError(
          "That restaurant identifier is already in use.",
          409,
          "RESTAURANT_EXISTS",
        );
      }

      const profileRestaurantIds = currentProfile.data()?.restaurantIds;

      if (Array.isArray(profileRestaurantIds)) {
        const unverifiedRestaurantIds = [
          ...new Set(
            profileRestaurantIds.filter(
              (restaurantId): restaurantId is string =>
                typeof restaurantId === "string" &&
                restaurantId !== input.restaurant.id &&
                !knownRestaurantIds.has(restaurantId),
            ),
          ),
        ].slice(0, 100);
        const linkedRestaurants = await Promise.all(
          unverifiedRestaurantIds.map((restaurantId) =>
            transaction.get(db.collection("restaurants").doc(restaurantId)),
          ),
        );

        linkedRestaurants.forEach((restaurantSnapshot) => {
          if (restaurantSnapshot.data()?.ownerId === user.uid) {
            knownRestaurantIds.add(restaurantSnapshot.id);
          }
        });
      }

      if (
        Number.isFinite(restaurantLimit) &&
        knownRestaurantIds.size >= restaurantLimit
      ) {
        throw new RestaurantCreationError(
          `Your ${plan} plan supports up to ${restaurantLimit} restaurants.`,
          409,
          "RESTAURANT_LIMIT_REACHED",
        );
      }

      const nextRestaurantCount = knownRestaurantIds.size + 1;
      const nextRestaurantIds = [
        ...knownRestaurantIds,
        input.restaurant.id,
      ].slice(0, 100);

      transaction.create(restaurantRef, restaurant);
      transaction.set(
        userRef,
        {
          restaurantIds: nextRestaurantIds,
          updatedAt: FieldValue.serverTimestamp(),
        },
        { merge: true },
      );

      if (subscriptionRef) {
        transaction.set(
          subscriptionRef,
          { restaurantCount: nextRestaurantCount },
          { merge: true },
        );
      }

      return { alreadyExists: false };
    });

    return NextResponse.json(
      {
        restaurantId: input.restaurant.id,
        alreadyExists: result.alreadyExists,
      },
      { status: result.alreadyExists ? 200 : 201 },
    );
  } catch (error) {
    if (error instanceof RestaurantCreationError) {
      return NextResponse.json(
        { code: error.code, error: error.message },
        { status: error.status },
      );
    }

    console.error("Partner restaurant creation failed", {
      name: error instanceof Error ? error.name : "UnknownError",
    });

    return NextResponse.json(
      {
        code: "INTERNAL_ERROR",
        error: "The restaurant could not be created.",
      },
      { status: 500 },
    );
  }
}
