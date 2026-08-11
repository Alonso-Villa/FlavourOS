import { FieldValue } from "firebase-admin/firestore";
import { NextResponse } from "next/server";
import { z } from "zod";
import { requireFirebaseUser } from "@/lib/auth/server";
import { getAdminDb } from "@/lib/firebase/admin";
import {
  getDefaultRoleForPlan,
  normalizeSubscriptionTier,
  PLAN_ORDER,
} from "@/lib/plans";
import {
  AppPermission,
  SubscriptionRecord,
  SubscriptionTier,
  UserRole,
} from "@/types";

const profileSchema = z
  .object({
    displayName: z.string().trim().max(120).optional(),
  })
  .strict();

const activeStatuses = new Set(["active", "trialing"]);
const validRoles = new Set(Object.values(UserRole));
const validPermissions = new Set(Object.values(AppPermission));

function selectActivePlan(subscriptions: SubscriptionRecord[]) {
  return subscriptions
    .filter((subscription) => activeStatuses.has(subscription.status))
    .sort(
      (left, right) =>
        PLAN_ORDER.indexOf(right.plan) - PLAN_ORDER.indexOf(left.plan),
    )[0]?.plan;
}

export async function POST(request: Request) {
  const { user, response } = await requireFirebaseUser(request);

  if (!user) {
    return response;
  }

  const parsed = profileSchema.safeParse(
    await request.json().catch(() => ({})),
  );

  if (!parsed.success) {
    return NextResponse.json(
      { error: "Review the profile information and try again." },
      { status: 400 },
    );
  }

  const db = getAdminDb();

  if (!db) {
    return NextResponse.json(
      { error: "Profile setup is temporarily unavailable." },
      { status: 503 },
    );
  }

  const userRef = db.collection("users").doc(user.uid);

  try {
    const [profileSnapshot, subscriptionsSnapshot, restaurantsSnapshot] =
      await Promise.all([
        userRef.get(),
        db
          .collection("subscriptions")
          .where("userId", "==", user.uid)
          .limit(20)
          .get(),
        db.collection("restaurants").where("ownerId", "==", user.uid).get(),
      ]);
    const current = profileSnapshot.data() || {};
    const subscriptions = subscriptionsSnapshot.docs.map(
      (document) =>
        ({
          id: document.id,
          ...document.data(),
        }) as SubscriptionRecord,
    );
    const activePlan = selectActivePlan(subscriptions);
    const plan = activePlan
      ? normalizeSubscriptionTier(activePlan)
      : current.plan
        ? normalizeSubscriptionTier(current.plan)
        : SubscriptionTier.Starter;
    const role =
      typeof current.role === "string" &&
      validRoles.has(current.role as UserRole)
        ? (current.role as UserRole)
        : getDefaultRoleForPlan(plan);
    const restaurantIds = [
      ...new Set(
        restaurantsSnapshot.docs.map((restaurant) => restaurant.id),
      ),
    ].slice(0, 100);
    const permissions = Array.isArray(current.permissions)
      ? current.permissions.filter(
          (permission): permission is AppPermission =>
            typeof permission === "string" &&
            validPermissions.has(permission as AppPermission),
        )
      : [];
    const email =
      typeof user.email === "string"
        ? user.email.slice(0, 320)
        : typeof current.email === "string"
          ? current.email.slice(0, 320)
          : "";
    const displayName = (
      parsed.data.displayName ||
      user.name ||
      (typeof current.displayName === "string"
        ? current.displayName
        : "") ||
      email ||
      "Restaurant owner"
    ).slice(0, 120);

    await userRef.set({
      id: user.uid,
      email,
      displayName,
      plan,
      role,
      restaurantIds,
      permissions,
      ...(typeof current.partnerId === "string"
        ? { partnerId: current.partnerId.slice(0, 160) }
        : {}),
      ...(typeof current.stripeCustomerId === "string"
        ? { stripeCustomerId: current.stripeCustomerId.slice(0, 160) }
        : {}),
      ...(typeof current.storageUsedBytes === "number"
        ? {
            storageUsedBytes: Math.max(
              0,
              Math.min(10_000_000_000_000, current.storageUsedBytes),
            ),
          }
        : {}),
      createdAt: current.createdAt || FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp(),
    });

    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("Profile setup failed", {
      name: error instanceof Error ? error.name : "UnknownError",
    });

    return NextResponse.json(
      { error: "The account profile could not be prepared." },
      { status: 500 },
    );
  }
}
