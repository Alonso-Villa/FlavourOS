import { DashboardSnapshot, Restaurant } from "@/types";
import { getPublicPaymentConfig } from "@/lib/orders/public-payment-config";
import { getAdminDb } from "./admin";
import type { QueryDocumentSnapshot } from "firebase-admin/firestore";

export type PublicRestaurantSitemapEntry = {
  slug: string;
  updatedAt?: string;
};

export type PublicRestaurantSummary = DashboardSnapshot["restaurant"];

function serializeFirestoreValue(value: unknown): unknown {
  if (!value) {
    return value;
  }

  if (
    typeof value === "object" &&
    "toDate" in value &&
    typeof value.toDate === "function"
  ) {
    return value.toDate().toISOString();
  }

  if (Array.isArray(value)) {
    return value.map(serializeFirestoreValue);
  }

  if (typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value).map(([key, entry]) => [
        key,
        serializeFirestoreValue(entry),
      ]),
    );
  }

  return value;
}

function serializeDoc<T>(snapshot: QueryDocumentSnapshot) {
  return serializeFirestoreValue({
    id: snapshot.id,
    ...snapshot.data(),
  }) as T;
}

/**
 * Public menu pages are rendered with the Admin SDK, so Firestore rules cannot
 * protect fields accidentally serialized into the page. Keep this projection
 * explicit and never expose the connected account ID or Stripe requirements.
 */
function projectPublicRestaurant(restaurant: Restaurant): Restaurant {
  return {
    id: restaurant.id,
    // Required by the shared Restaurant type but deliberately blank in the
    // public DTO. Owner/partner IDs and all Stripe internals stay server-only.
    ownerId: "",
    slug: restaurant.slug,
    name: restaurant.name,
    logo: restaurant.logo,
    coverImage: restaurant.coverImage,
    coverVideo: restaurant.coverVideo,
    primaryColor: restaurant.primaryColor,
    secondaryColor: restaurant.secondaryColor,
    backgroundColor: restaurant.backgroundColor,
    titleColor: restaurant.titleColor,
    subtitleColor: restaurant.subtitleColor,
    buttonColor: restaurant.buttonColor,
    containerColor: restaurant.containerColor,
    fontFamily: restaurant.fontFamily,
    menuStyle: restaurant.menuStyle,
    description: restaurant.description,
    socialLinks: restaurant.socialLinks,
    actionLinks: restaurant.actionLinks,
    plan: restaurant.plan,
    subscriptionPlan: restaurant.subscriptionPlan,
    defaultCurrency: restaurant.defaultCurrency,
    publicPaymentConfig: getPublicPaymentConfig(restaurant),
    isActive: restaurant.isActive,
    createdAt: "",
    updatedAt: "",
  };
}

export async function getPublicMenuBySlug(
  slug: string,
): Promise<DashboardSnapshot | null> {
  const adminDb = getAdminDb();

  if (!adminDb) {
    return null;
  }

  const restaurantSnapshot = await adminDb
    .collection("restaurants")
    .where("slug", "==", slug)
    .limit(1)
    .get();

  const restaurantDoc = restaurantSnapshot.docs[0];

  if (!restaurantDoc) {
    return null;
  }

  const restaurant = projectPublicRestaurant(
    serializeDoc<DashboardSnapshot["restaurant"]>(restaurantDoc),
  );

  if (restaurant.isActive === false) {
    return null;
  }

  const [categorySnapshot, dishSnapshot] = await Promise.all([
    adminDb
      .collection("categories")
      .where("restaurantId", "==", restaurant.id)
      .get(),
    adminDb.collection("dishes").where("restaurantId", "==", restaurant.id).get(),
  ]);

  const categories = categorySnapshot.docs
    .map((item) => serializeDoc<DashboardSnapshot["categories"][number]>(item))
    .sort((a, b) => a.sortOrder - b.sortOrder);
  const dishes = dishSnapshot.docs
    .map((item) => serializeDoc<DashboardSnapshot["dishes"][number]>(item))
    .sort((a, b) => a.sortOrder - b.sortOrder);

  return {
    restaurant,
    categories,
    dishes,
    analytics: [],
  };
}

export async function getPublicRestaurantBySlug(
  slug: string,
): Promise<PublicRestaurantSummary | null> {
  const adminDb = getAdminDb();

  if (!adminDb) {
    return null;
  }

  const restaurantSnapshot = await adminDb
    .collection("restaurants")
    .where("slug", "==", slug)
    .limit(1)
    .get();

  const restaurantDoc = restaurantSnapshot.docs[0];

  if (!restaurantDoc) {
    return null;
  }

  const restaurant = projectPublicRestaurant(
    serializeDoc<PublicRestaurantSummary>(restaurantDoc),
  );

  if (restaurant.isActive === false) {
    return null;
  }

  return restaurant;
}

export async function getPublicRestaurantSitemapEntries(): Promise<
  PublicRestaurantSitemapEntry[]
> {
  const adminDb = getAdminDb();

  if (!adminDb) {
    return [];
  }

  const snapshot = await adminDb.collection("restaurants").limit(500).get();

  return snapshot.docs
    .map((item) => serializeDoc<DashboardSnapshot["restaurant"]>(item))
    .filter((restaurant) => restaurant.slug && restaurant.isActive !== false)
    .map((restaurant) => ({
      slug: restaurant.slug,
      updatedAt:
        typeof restaurant.updatedAt === "string"
          ? restaurant.updatedAt
          : undefined,
    }))
    .sort((a, b) => a.slug.localeCompare(b.slug));
}
