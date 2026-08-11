"use client";

import {
  collection,
  doc,
  getDoc,
  onSnapshot,
  query,
  serverTimestamp,
  where,
  writeBatch,
} from "firebase/firestore";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useAuth } from "@/components/auth/auth-provider";
import { db } from "@/lib/firebase/config";
import { createUserProfile } from "@/lib/firebase/firestore";
import { seedCategories, seedDishes, seedRestaurant } from "@/lib/seed";
import { hasDashboardAccess } from "@/lib/subscription-access";
import { slugify } from "@/lib/utils";
import {
  AnalyticsEvent,
  Category,
  DashboardSnapshot,
  DelegateAccess,
  Dish,
  Restaurant,
  SubscriptionRecord,
  SubscriptionTier,
  UserProfile,
  UserRole,
} from "@/types";

type DashboardDataContextValue = {
  loading: boolean;
  error: string | null;
  restaurant: Restaurant | null;
  restaurants: Restaurant[];
  ownerRestaurants: Restaurant[];
  delegatedRestaurants: Restaurant[];
  activeRestaurantId: string | null;
  setActiveRestaurantId: (restaurantId: string) => void;
  categories: Category[];
  dishes: Dish[];
  analytics: AnalyticsEvent[];
  subscription: SubscriptionRecord | null;
  userProfile: UserProfile | null;
  delegateAccess: DelegateAccess[];
  activeDelegateAccess: DelegateAccess | null;
  isDelegateWorkspace: boolean;
  snapshot: DashboardSnapshot | null;
};

const DashboardDataContext = createContext<DashboardDataContextValue | null>(null);

function convertDoc<T>(snapshot: { id: string; data: () => object }) {
  return { id: snapshot.id, ...snapshot.data() } as T;
}

function dateValue(value: unknown) {
  if (typeof value === "string") {
    return Date.parse(value);
  }

  if (value instanceof Date) {
    return value.getTime();
  }

  if (
    value &&
    typeof value === "object" &&
    "seconds" in value &&
    typeof value.seconds === "number"
  ) {
    return value.seconds * 1000;
  }

  return 0;
}

function hasCompleteUserProfile(profile: Record<string, unknown>) {
  return (
    typeof profile.id === "string" &&
    typeof profile.email === "string" &&
    typeof profile.displayName === "string" &&
    typeof profile.plan === "string" &&
    typeof profile.role === "string" &&
    Array.isArray(profile.restaurantIds) &&
    Array.isArray(profile.permissions) &&
    Boolean(profile.createdAt)
  );
}

async function createInitialWorkspace({
  userId,
  email,
  displayName,
}: {
  userId: string;
  email: string;
  displayName: string;
}) {
  if (!db) {
    return;
  }

  const firestore = db;
  const userRef = doc(firestore, "users", userId);
  const userSnapshot = await getDoc(userRef);

  if (!userSnapshot.exists()) {
    throw new Error("The account profile is not ready yet.");
  }

  const profilePlan =
    (userSnapshot.data()?.plan as SubscriptionTier | undefined) ||
    SubscriptionTier.Starter;
  const batch = writeBatch(firestore);
  const restaurantId = `restaurant_${userId}`;
  const slugBase = slugify(displayName || email.split("@")[0] || "restaurant");
  const slug = `${slugBase || "restaurant"}-${userId.slice(0, 6).toLowerCase()}`;

  const restaurant: Restaurant = {
    ...seedRestaurant,
    id: restaurantId,
    ownerId: userId,
    subscriptionPlan: profilePlan,
    slug,
    name: displayName ? `${displayName}'s Restaurant` : seedRestaurant.name,
    socialLinks: {
      instagram: "",
      facebook: "",
      linkedin: "",
      custom: [],
    },
    actionLinks: [],
    plan: profilePlan,
    subscriptionStatus: "incomplete",
    storageUsedBytes: 0,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };

  batch.set(
    userRef,
    {
      restaurantIds: [restaurantId],
      updatedAt: serverTimestamp(),
    },
    { merge: true },
  );

  batch.set(doc(firestore, "restaurants", restaurantId), {
    ...restaurant,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  const categoryMap = new Map<string, string>();
  seedCategories.forEach((category) => {
    const categoryId = `${restaurantId}_${category.id.replace(/^cat_/, "")}`;
    categoryMap.set(category.id, categoryId);
    batch.set(doc(firestore, "categories", categoryId), {
      ...category,
      id: categoryId,
      restaurantId,
      createdAt: serverTimestamp(),
    });
  });

  seedDishes.forEach((dish) => {
    const dishId = `${restaurantId}_${dish.id.replace(/^dish_/, "")}`;
    batch.set(doc(firestore, "dishes", dishId), {
      ...dish,
      id: dishId,
      restaurantId,
      categoryId: categoryMap.get(dish.categoryId) || dish.categoryId,
      isFeatured: false,
      videoUrl: "",
      createdAt: serverTimestamp(),
    });
  });

  await batch.commit();
}

export function DashboardDataProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const { user, firebaseReady, loading: authLoading } = useAuth();
  const [restaurant, setRestaurant] = useState<Restaurant | null>(null);
  const [restaurants, setRestaurants] = useState<Restaurant[]>([]);
  const [ownerRestaurants, setOwnerRestaurants] = useState<Restaurant[]>([]);
  const [delegatedRestaurants, setDelegatedRestaurants] = useState<Restaurant[]>([]);
  const [activeRestaurantId, setActiveRestaurantIdState] = useState<string | null>(null);
  const [categories, setCategories] = useState<Category[]>([]);
  const [dishes, setDishes] = useState<Dish[]>([]);
  const [analytics, setAnalytics] = useState<AnalyticsEvent[]>([]);
  const [subscription, setSubscription] = useState<SubscriptionRecord | null>(null);
  const [subscriptionLoaded, setSubscriptionLoaded] = useState(false);
  const [baseUserProfile, setBaseUserProfile] = useState<UserProfile | null>(null);
  const [delegateAccess, setDelegateAccess] = useState<DelegateAccess[]>([]);
  const [delegateClaimLoaded, setDelegateClaimLoaded] = useState(false);
  const [ownerRestaurantsLoaded, setOwnerRestaurantsLoaded] = useState(false);
  const [delegateAccessLoaded, setDelegateAccessLoaded] = useState(false);
  const [delegatedRestaurantsLoaded, setDelegatedRestaurantsLoaded] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const bootstrappingUser = useRef<string | null>(null);
  const repairingProfileUser = useRef<string | null>(null);

  useEffect(() => {
    if (authLoading) {
      return;
    }

    if (!firebaseReady || !db || !user) {
      queueMicrotask(() => {
        setLoading(false);
        setRestaurant(null);
        setRestaurants([]);
        setOwnerRestaurants([]);
        setDelegatedRestaurants([]);
        setActiveRestaurantIdState(null);
        setCategories([]);
        setDishes([]);
        setAnalytics([]);
        setSubscription(null);
        setSubscriptionLoaded(true);
        setBaseUserProfile(null);
        setDelegateAccess([]);
        setDelegateClaimLoaded(true);
        setOwnerRestaurantsLoaded(true);
        setDelegateAccessLoaded(true);
        setDelegatedRestaurantsLoaded(true);
      });
      return;
    }

    const firestore = db;
    queueMicrotask(() => {
      setLoading(true);
      setSubscriptionLoaded(false);
      setDelegateClaimLoaded(false);
      setOwnerRestaurantsLoaded(false);
      setDelegateAccessLoaded(false);
      setDelegatedRestaurantsLoaded(false);
      setOwnerRestaurants([]);
      setDelegatedRestaurants([]);
      setDelegateAccess([]);
      setError(null);
    });

    void user
      .getIdToken()
      .then((token) =>
        fetch("/api/delegate-access/claim", {
          method: "POST",
          headers: {
            Authorization: `Bearer ${token}`,
          },
        }),
      )
      .then(async (response) => {
        if (!response?.ok) {
          return;
        }

        const payload = (await response.json().catch(() => null)) as {
          delegates?: DelegateAccess[];
        } | null;

        if (payload?.delegates) {
          setDelegateAccess(payload.delegates);
        }
      })
      .catch(() => undefined)
      .finally(() => setDelegateClaimLoaded(true));

    const unsubProfile = onSnapshot(
      doc(firestore, "users", user.uid),
      (snapshot) => {
        if (snapshot.exists()) {
          const profile = convertDoc<UserProfile>(snapshot);
          setBaseUserProfile(profile);

          if (
            !hasCompleteUserProfile(snapshot.data()) &&
            repairingProfileUser.current !== user.uid
          ) {
            repairingProfileUser.current = user.uid;
            void createUserProfile({
              id: user.uid,
              email: user.email || "",
              displayName:
                user.displayName || user.email || "Restaurant owner",
            })
              .catch((caught: unknown) =>
                setError(
                  caught instanceof Error
                    ? caught.message
                    : "Profile setup failed.",
                ),
              )
              .finally(() => {
                repairingProfileUser.current = null;
              });
          }

          return;
        }

        if (repairingProfileUser.current !== user.uid) {
          repairingProfileUser.current = user.uid;
          void createUserProfile({
            id: user.uid,
            email: user.email || "",
            displayName:
              user.displayName || user.email || "Restaurant owner",
          })
            .catch((caught: unknown) =>
              setError(
                caught instanceof Error
                  ? caught.message
                  : "Profile setup failed.",
              ),
            )
            .finally(() => {
              repairingProfileUser.current = null;
            });
        }
      },
      (caught) => setError(caught.message),
    );

    const unsubRestaurants = onSnapshot(
      query(collection(firestore, "restaurants"), where("ownerId", "==", user.uid)),
      (snapshot) => {
        if (snapshot.empty) {
          setOwnerRestaurants([]);
          setOwnerRestaurantsLoaded(true);
          return;
        }

        const nextRestaurants = snapshot.docs
          .map((item) => convertDoc<Restaurant>(item))
          .sort((a, b) => dateValue(b.createdAt) - dateValue(a.createdAt));
        setOwnerRestaurants(nextRestaurants);
        setOwnerRestaurantsLoaded(true);
      },
      (caught) => {
        setError(caught.message);
        setOwnerRestaurantsLoaded(true);
      },
    );

    const unsubDelegateAccess = onSnapshot(
      query(
        collection(firestore, "delegateAccess"),
        where("delegateUserId", "==", user.uid),
        where("status", "==", "active"),
      ),
      (snapshot) => {
        setDelegateAccess(snapshot.docs.map((item) => convertDoc<DelegateAccess>(item)));
        setDelegateAccessLoaded(true);
      },
      (caught) => {
        setError(caught.message);
        setDelegateAccessLoaded(true);
      },
    );

    const unsubSubscriptions = onSnapshot(
      query(collection(firestore, "subscriptions"), where("userId", "==", user.uid)),
      (snapshot) => {
        const records = snapshot.docs
          .map((item) => convertDoc<SubscriptionRecord>(item))
          .sort((a, b) => dateValue(b.updatedAt || b.createdAt) - dateValue(a.updatedAt || a.createdAt));

        setSubscription(records[0] || null);
        setSubscriptionLoaded(true);
      },
      (caught) => {
        setError(caught.message);
        setSubscriptionLoaded(true);
      },
    );

    return () => {
      unsubProfile();
      unsubRestaurants();
      unsubDelegateAccess();
      unsubSubscriptions();
    };
  }, [authLoading, firebaseReady, user]);

  useEffect(() => {
    if (!db || !user || !delegateAccessLoaded) {
      if (!user) {
        queueMicrotask(() => {
          setDelegatedRestaurants([]);
          setDelegatedRestaurantsLoaded(true);
        });
      }
      return;
    }

    const restaurantIds = Array.from(
      new Set(
        delegateAccess
          .filter((item) => item.status === "active")
          .map((item) => item.restaurantId)
          .filter(Boolean),
      ),
    );

    if (!restaurantIds.length) {
      queueMicrotask(() => {
        setDelegatedRestaurants([]);
        setDelegatedRestaurantsLoaded(true);
      });
      return;
    }

    const firestore = db;
    const initialized = new Set<string>();
    queueMicrotask(() => {
      setDelegatedRestaurants([]);
      setDelegatedRestaurantsLoaded(false);
    });

    const unsubscribers = restaurantIds.map((restaurantId) =>
      onSnapshot(
        doc(firestore, "restaurants", restaurantId),
        (snapshot) => {
          setDelegatedRestaurants((current) => {
            const next = new Map(current.map((item) => [item.id, item]));

            if (snapshot.exists()) {
              const nextRestaurant = convertDoc<Restaurant>(snapshot);

              if (nextRestaurant.ownerId !== user.uid) {
                next.set(nextRestaurant.id, nextRestaurant);
              } else {
                next.delete(nextRestaurant.id);
              }
            } else {
              next.delete(restaurantId);
            }

            return Array.from(next.values()).sort(
              (a, b) => dateValue(b.createdAt) - dateValue(a.createdAt),
            );
          });

          initialized.add(restaurantId);

          if (initialized.size === restaurantIds.length) {
            setDelegatedRestaurantsLoaded(true);
          }
        },
        (caught) => {
          setError(caught.message);
          initialized.add(restaurantId);

          if (initialized.size === restaurantIds.length) {
            setDelegatedRestaurantsLoaded(true);
          }
        },
      ),
    );

    return () => {
      unsubscribers.forEach((unsubscribe) => unsubscribe());
    };
  }, [delegateAccess, delegateAccessLoaded, user]);

  useEffect(() => {
    if (
      authLoading ||
      !firebaseReady ||
      !db ||
      !user ||
      !baseUserProfile ||
      !delegateClaimLoaded ||
      !ownerRestaurantsLoaded ||
      !delegateAccessLoaded ||
      !delegatedRestaurantsLoaded
    ) {
      return;
    }

    if (
      ownerRestaurants.length === 0 &&
      delegatedRestaurants.length === 0 &&
      delegateAccess.length === 0 &&
      bootstrappingUser.current !== user.uid
    ) {
      bootstrappingUser.current = user.uid;
      void createInitialWorkspace({
        userId: user.uid,
        email: user.email || "",
        displayName: user.displayName || user.email || "Restaurant owner",
      }).catch((caught: unknown) => {
        setError(caught instanceof Error ? caught.message : "Workspace setup failed.");
        bootstrappingUser.current = null;
      });
    }
  }, [
    authLoading,
    baseUserProfile,
    delegateAccess,
    delegateClaimLoaded,
    delegateAccessLoaded,
    delegatedRestaurants,
    delegatedRestaurantsLoaded,
    firebaseReady,
    ownerRestaurants,
    ownerRestaurantsLoaded,
    user,
  ]);

  useEffect(() => {
    if (!user) {
      return;
    }

    const nextRestaurantMap = new Map<string, Restaurant>();

    ownerRestaurants.forEach((item) => nextRestaurantMap.set(item.id, item));
    delegatedRestaurants.forEach((item) => {
      if (!nextRestaurantMap.has(item.id)) {
        nextRestaurantMap.set(item.id, item);
      }
    });

    const preferDelegatedRestaurant =
      subscriptionLoaded &&
      !hasDashboardAccess(subscription) &&
      delegatedRestaurants.length > 0;
    const nextRestaurants = Array.from(nextRestaurantMap.values()).sort((a, b) => {
      const aOwned = a.ownerId === user.uid;
      const bOwned = b.ownerId === user.uid;

      if (aOwned !== bOwned) {
        if (preferDelegatedRestaurant) {
          return aOwned ? 1 : -1;
        }

        return aOwned ? -1 : 1;
      }

      return dateValue(b.createdAt) - dateValue(a.createdAt);
    });

    queueMicrotask(() => {
      setRestaurants(nextRestaurants);
      setActiveRestaurantIdState((current) => {
        if (!nextRestaurants.length) {
          setRestaurant(null);
          setLoading(
            !ownerRestaurantsLoaded ||
              !delegateAccessLoaded ||
              !delegatedRestaurantsLoaded,
          );
          return null;
        }

        const saved = window.localStorage.getItem(
          `flavouros.activeRestaurant.${user.uid}`,
        );
        const preferredId = current || saved;
        const preferred = nextRestaurants.find((item) => item.id === preferredId);
        const active = preferred || nextRestaurants[0];

        setRestaurant(active);
        setLoading(
          !ownerRestaurantsLoaded ||
            !delegateAccessLoaded ||
            !delegatedRestaurantsLoaded,
        );

        return active?.id || null;
      });
    });
  }, [
    delegateAccessLoaded,
    delegatedRestaurants,
    delegatedRestaurantsLoaded,
    ownerRestaurants,
    ownerRestaurantsLoaded,
    subscription,
    subscriptionLoaded,
    user,
  ]);

  const setActiveRestaurantId = useCallback(
    (restaurantId: string) => {
      const nextRestaurant = restaurants.find((item) => item.id === restaurantId);

      if (!nextRestaurant) {
        setActiveRestaurantIdState(restaurantId);

        if (user) {
          window.localStorage.setItem(
            `flavouros.activeRestaurant.${user.uid}`,
            restaurantId,
          );
        }

        return;
      }

      setActiveRestaurantIdState(restaurantId);
      setRestaurant(nextRestaurant);

      if (user) {
        window.localStorage.setItem(
          `flavouros.activeRestaurant.${user.uid}`,
          restaurantId,
        );
      }
    },
    [restaurants, user],
  );

  useEffect(() => {
    if (!db || !restaurant) {
      queueMicrotask(() => {
        setCategories([]);
        setDishes([]);
        setAnalytics([]);
      });
      return;
    }

    const firestore = db;
    const categoryQuery = query(
      collection(firestore, "categories"),
      where("restaurantId", "==", restaurant.id),
    );
    const dishQuery = query(
      collection(firestore, "dishes"),
      where("restaurantId", "==", restaurant.id),
    );
    const analyticsQuery = query(
      collection(firestore, "analytics"),
      where("restaurantId", "==", restaurant.id),
    );

    const unsubCategories = onSnapshot(
      categoryQuery,
      (snapshot) => {
        setCategories(
          snapshot.docs
            .map((item) => convertDoc<Category>(item))
            .sort((a, b) => a.sortOrder - b.sortOrder),
        );
      },
      (caught) => setError(caught.message),
    );

    const unsubDishes = onSnapshot(
      dishQuery,
      (snapshot) => {
        setDishes(
          snapshot.docs
            .map((item) => convertDoc<Dish>(item))
            .sort((a, b) => a.sortOrder - b.sortOrder),
        );
      },
      (caught) => setError(caught.message),
    );

    const unsubAnalytics = onSnapshot(
      analyticsQuery,
      (snapshot) => {
        setAnalytics(
          snapshot.docs
            .map((item) => convertDoc<AnalyticsEvent>(item))
            .sort((a, b) => dateValue(b.timestamp) - dateValue(a.timestamp)),
        );
      },
      (caught) => setError(caught.message),
    );

    return () => {
      unsubCategories();
      unsubDishes();
      unsubAnalytics();
    };
  }, [restaurant]);

  const activeDelegateAccess = useMemo(() => {
    if (!restaurant) {
      return null;
    }

    return (
      delegateAccess.find(
        (item) =>
          item.restaurantId === restaurant.id &&
          item.status === "active",
      ) || null
    );
  }, [delegateAccess, restaurant]);

  const isDelegateWorkspace = Boolean(
    restaurant && user && restaurant.ownerId !== user.uid,
  );

  const userProfile = useMemo<UserProfile | null>(() => {
    if (!baseUserProfile) {
      return null;
    }

    if (!isDelegateWorkspace) {
      return baseUserProfile;
    }

    return {
      ...baseUserProfile,
      role: UserRole.Delegate,
      permissions: activeDelegateAccess?.permissions || [],
    };
  }, [activeDelegateAccess, baseUserProfile, isDelegateWorkspace]);

  const value = useMemo<DashboardDataContextValue>(() => {
    const snapshot =
      restaurant === null
        ? null
        : {
            restaurant,
            categories,
            dishes,
            analytics,
          };

    return {
      loading:
        authLoading ||
        loading ||
        Boolean(
          firebaseReady &&
            db &&
            user &&
            (!subscriptionLoaded ||
              !delegateClaimLoaded ||
              !ownerRestaurantsLoaded ||
              !delegateAccessLoaded ||
              !delegatedRestaurantsLoaded),
        ),
      error,
      restaurant,
      restaurants,
      ownerRestaurants,
      delegatedRestaurants,
      activeRestaurantId,
      setActiveRestaurantId,
      categories,
      dishes,
      analytics,
      subscription,
      userProfile,
      delegateAccess,
      activeDelegateAccess,
      isDelegateWorkspace,
      snapshot,
    };
  }, [
    activeDelegateAccess,
    analytics,
    authLoading,
    categories,
    delegateAccess,
    delegateClaimLoaded,
    delegateAccessLoaded,
    delegatedRestaurants,
    delegatedRestaurantsLoaded,
    dishes,
    error,
    firebaseReady,
    isDelegateWorkspace,
    loading,
    ownerRestaurants,
    ownerRestaurantsLoaded,
    restaurant,
    restaurants,
    activeRestaurantId,
    setActiveRestaurantId,
    subscription,
    subscriptionLoaded,
    userProfile,
    user,
  ]);

  return (
    <DashboardDataContext.Provider value={value}>
      {children}
    </DashboardDataContext.Provider>
  );
}

export function useDashboardData() {
  const context = useContext(DashboardDataContext);

  if (!context) {
    throw new Error("useDashboardData must be used within DashboardDataProvider.");
  }

  return context;
}
