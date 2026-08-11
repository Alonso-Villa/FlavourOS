import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from "@firebase/rules-unit-testing";
import {
  doc,
  collection,
  getDoc,
  getDocs,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
} from "firebase/firestore";
import { readFileSync } from "node:fs";
import { afterAll, beforeAll, beforeEach, describe, it } from "vitest";

const projectId = "flavouros-rules-test";
const ownerId = "owner-user";
const otherUserId = "other-user";
const restaurantId = `restaurant_${ownerId}`;
let environment: RulesTestEnvironment;

function restaurantDocument() {
  const now = Timestamp.now();

  return {
    id: restaurantId,
    ownerId,
    slug: "owner-restaurant",
    name: "Owner Restaurant",
    logo: "",
    coverImage: "",
    coverVideo: "",
    primaryColor: "#1F2D60",
    secondaryColor: "#363636",
    fontFamily: "Poppins",
    menuStyle: "editorial",
    description: "",
    plan: "Premium",
    subscriptionPlan: "Premium",
    subscriptionStatus: "active",
    storageUsedBytes: 0,
    isActive: true,
    createdAt: now,
    updatedAt: now,
  };
}

async function seedRestaurant() {
  await environment.withSecurityRulesDisabled(async (context) => {
    const firestore = context.firestore();
    await setDoc(doc(firestore, "users", ownerId), {
      id: ownerId,
      email: "owner@example.com",
      displayName: "Owner",
      plan: "Premium",
      role: "OWNER",
      restaurantIds: [restaurantId],
      permissions: [],
      createdAt: Timestamp.now(),
    });
    await setDoc(
      doc(firestore, "restaurants", restaurantId),
      restaurantDocument(),
    );
  });
}

function authenticatedFirestore(
  userId: string,
  email = `${userId}@example.com`,
) {
  return environment
    .authenticatedContext(userId, { email, email_verified: true })
    .firestore();
}

beforeAll(async () => {
  environment = await initializeTestEnvironment({
    projectId,
    firestore: {
      rules: readFileSync("firestore.rules", "utf8"),
    },
  });
});

beforeEach(async () => {
  await environment.clearFirestore();
});

afterAll(async () => {
  await environment.cleanup();
});

describe("server-only boundaries", () => {
  it("denies anonymous database and queued-mail access", async () => {
    const firestore = environment.unauthenticatedContext().firestore();

    await assertFails(getDoc(doc(firestore, "restaurants", restaurantId)));
    await assertFails(
      setDoc(doc(firestore, "mail", "injected"), {
        to: ["victim@example.com"],
        message: { subject: "Spam", text: "Injected" },
      }),
    );
  });

  it("denies payment internals even to an authenticated owner", async () => {
    const firestore = authenticatedFirestore(
      ownerId,
      "owner@example.com",
    );

    await assertFails(
      setDoc(doc(firestore, "stripeWebhookEvents", "evt_123"), {
        status: "processed",
      }),
    );
    await assertFails(
      setDoc(doc(firestore, "paymentIdempotency", "request-123"), {
        orderId: "order-123",
      }),
    );
    await assertFails(
      setDoc(
        doc(
          firestore,
          "restaurants",
          restaurantId,
          "auditLogs",
          "log-123",
        ),
        { action: "payment.succeeded" },
      ),
    );
  });
});

describe("user identity and privilege integrity", () => {
  it("allows a user to create only a Starter owner profile", async () => {
    const firestore = authenticatedFirestore(
      otherUserId,
      "other@example.com",
    );

    await assertSucceeds(
      setDoc(doc(firestore, "users", otherUserId), {
        id: otherUserId,
        email: "other@example.com",
        displayName: "Other User",
        plan: "Starter",
        role: "OWNER",
        restaurantIds: [],
        permissions: [],
        createdAt: serverTimestamp(),
      }),
    );
  });

  it("rejects plan, role, permission, restaurant, and Stripe escalation", async () => {
    await seedRestaurant();
    const firestore = authenticatedFirestore(
      ownerId,
      "owner@example.com",
    );
    const profile = doc(firestore, "users", ownerId);

    await assertFails(updateDoc(profile, { plan: "Enterprise" }));
    await assertFails(updateDoc(profile, { role: "SUPER_ADMIN" }));
    await assertFails(
      updateDoc(profile, { permissions: ["manage_everything"] }),
    );
    await assertFails(
      updateDoc(profile, { restaurantIds: [restaurantId, "restaurant_victim"] }),
    );
    await assertFails(
      updateDoc(profile, { stripeCustomerId: "cus_attacker" }),
    );
  });

  it("permits the deterministic first-restaurant bootstrap only as one batch", async () => {
    const userId = "bootstrap-user";
    const firstRestaurantId = `restaurant_${userId}`;
    const firestore = authenticatedFirestore(userId, "bootstrap@example.com");

    await assertSucceeds(
      setDoc(doc(firestore, "users", userId), {
        id: userId,
        email: "bootstrap@example.com",
        displayName: "Bootstrap",
        plan: "Starter",
        role: "OWNER",
        restaurantIds: [],
        permissions: [],
        createdAt: serverTimestamp(),
      }),
    );

    const batch = writeBatch(firestore);
    batch.update(doc(firestore, "users", userId), {
      restaurantIds: [firstRestaurantId],
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(firestore, "restaurants", firstRestaurantId), {
      id: firstRestaurantId,
      ownerId: userId,
      slug: "bootstrap-restaurant",
      name: "Bootstrap Restaurant",
      logo: "",
      coverImage: "",
      coverVideo: "",
      primaryColor: "#1F2D60",
      secondaryColor: "#363636",
      fontFamily: "Poppins",
      menuStyle: "editorial",
      description: "",
      socialLinks: {
        instagram: "",
        facebook: "",
        linkedin: "",
        custom: [],
      },
      actionLinks: [],
      plan: "Starter",
      subscriptionPlan: "Starter",
      subscriptionStatus: "incomplete",
      storageUsedBytes: 0,
      isActive: true,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(firestore, "categories", "bootstrap-category"), {
      id: "bootstrap-category",
      restaurantId: firstRestaurantId,
      name: "Entrees",
      description: "",
      sortOrder: 0,
      isVisible: true,
      createdAt: serverTimestamp(),
    });
    batch.set(doc(firestore, "dishes", "bootstrap-dish"), {
      id: "bootstrap-dish",
      restaurantId: firstRestaurantId,
      categoryId: "bootstrap-category",
      name: "Dish",
      subtitle: "",
      description: "",
      imageUrl: "",
      videoUrl: "",
      price: 10,
      isAvailable: true,
      isFeatured: false,
      sortOrder: 0,
      createdAt: serverTimestamp(),
    });

    await assertSucceeds(batch.commit());
  });
});

describe("restaurant scoping", () => {
  it("allows the dashboard's restaurant-scoped collection queries", async () => {
    await seedRestaurant();
    await environment.withSecurityRulesDisabled(async (context) => {
      const firestore = context.firestore();

      await setDoc(doc(firestore, "categories", "query-category"), {
        id: "query-category",
        restaurantId,
        name: "Entrees",
        description: "",
        sortOrder: 1,
        isVisible: true,
        createdAt: Timestamp.now(),
      });
      await setDoc(doc(firestore, "dishes", "query-dish"), {
        id: "query-dish",
        restaurantId,
        categoryId: "query-category",
        name: "Dish",
        subtitle: "",
        description: "",
        imageUrl: "",
        videoUrl: "",
        price: 10,
        isAvailable: true,
        isFeatured: false,
        sortOrder: 1,
        createdAt: Timestamp.now(),
      });
      await setDoc(doc(firestore, "analytics", "query-event"), {
        restaurantId,
        eventType: "menu_view",
        timestamp: Timestamp.now(),
      });
      await setDoc(doc(firestore, "subscriptions", "query-subscription"), {
        userId: ownerId,
        plan: "Premium",
        status: "active",
      });
    });

    const ownerDb = authenticatedFirestore(ownerId, "owner@example.com");
    const otherDb = authenticatedFirestore(otherUserId);
    const scopedQueries = [
      query(
        collection(ownerDb, "restaurants"),
        where("ownerId", "==", ownerId),
      ),
      query(
        collection(ownerDb, "categories"),
        where("restaurantId", "==", restaurantId),
      ),
      query(
        collection(ownerDb, "dishes"),
        where("restaurantId", "==", restaurantId),
      ),
      query(
        collection(ownerDb, "analytics"),
        where("restaurantId", "==", restaurantId),
      ),
      query(
        collection(ownerDb, "subscriptions"),
        where("userId", "==", ownerId),
      ),
      ...[
        "restaurantTables",
        "restaurantOrders",
        "serviceRequests",
        "promotions",
        "customerProfiles",
      ].map((collectionName) =>
        query(
          collection(ownerDb, collectionName),
          where("restaurantId", "==", restaurantId),
        ),
      ),
    ];

    for (const scopedQuery of scopedQueries) {
      await assertSucceeds(getDocs(scopedQuery));
    }

    await assertFails(
      getDocs(
        query(
          collection(otherDb, "categories"),
          where("restaurantId", "==", restaurantId),
        ),
      ),
    );
  });

  it("allows the owner to read and update safe profile fields", async () => {
    await seedRestaurant();
    const firestore = authenticatedFirestore(
      ownerId,
      "owner@example.com",
    );
    const restaurant = doc(firestore, "restaurants", restaurantId);

    await assertSucceeds(getDoc(restaurant));
    await assertSucceeds(
      updateDoc(restaurant, {
        name: "Updated Restaurant",
        updatedAt: serverTimestamp(),
      }),
    );
  });

  it("denies other users and protects subscription, ownership, and Connect data", async () => {
    await seedRestaurant();
    const ownerDb = authenticatedFirestore(ownerId, "owner@example.com");
    const otherDb = authenticatedFirestore(otherUserId);
    const ownerRestaurant = doc(ownerDb, "restaurants", restaurantId);

    await assertFails(
      getDoc(doc(otherDb, "restaurants", restaurantId)),
    );
    await assertFails(
      updateDoc(ownerRestaurant, { ownerId: otherUserId }),
    );
    await assertFails(
      updateDoc(ownerRestaurant, { subscriptionPlan: "Enterprise" }),
    );
    await assertFails(
      updateDoc(ownerRestaurant, {
        stripeConnect: {
          accountId: "acct_attacker",
          status: "active",
          chargesEnabled: true,
        },
      }),
    );
  });

  it("supports server-issued delegate memberships without exposing the ACL", async () => {
    await seedRestaurant();
    await environment.withSecurityRulesDisabled(async (context) => {
      const firestore = context.firestore();

      await setDoc(
        doc(
          firestore,
          "restaurants",
          restaurantId,
          "members",
          otherUserId,
        ),
        {
          uid: otherUserId,
          restaurantId,
          status: "active",
          permissions: ["manage_menu"],
        },
      );
      await setDoc(doc(firestore, "categories", "delegate-category"), {
        id: "delegate-category",
        restaurantId,
        name: "Entrees",
        description: "",
        sortOrder: 0,
        isVisible: true,
        createdAt: Timestamp.now(),
      });
    });

    const delegateDb = authenticatedFirestore(otherUserId);

    await assertSucceeds(
      getDoc(doc(delegateDb, "restaurants", restaurantId)),
    );
    await assertSucceeds(
      updateDoc(doc(delegateDb, "categories", "delegate-category"), {
        name: "Mains",
      }),
    );
    await assertFails(
      updateDoc(
        doc(
          delegateDb,
          "restaurants",
          restaurantId,
          "members",
          otherUserId,
        ),
        { permissions: ["manage_everything"] },
      ),
    );
  });
});

describe("restaurant operations", () => {
  it("allows an operator to probe a missing customer without exposing existing PII", async () => {
    await seedRestaurant();
    await environment.withSecurityRulesDisabled(async (context) => {
      await setDoc(
        doc(context.firestore(), "customerProfiles", "existing-customer"),
        {
          restaurantId,
          name: "Existing Customer",
          email: "private@example.com",
          phone: "",
          visits: 1,
          totalSpend: 20,
          createdAt: Timestamp.now(),
          updatedAt: Timestamp.now(),
        },
      );
    });

    const ownerDb = authenticatedFirestore(ownerId, "owner@example.com");
    const otherDb = authenticatedFirestore(otherUserId);
    const anonymousDb = environment.unauthenticatedContext().firestore();

    await assertSucceeds(
      getDoc(doc(ownerDb, "customerProfiles", "missing-customer")),
    );
    await assertFails(
      getDoc(doc(anonymousDb, "customerProfiles", "missing-customer")),
    );
    await assertSucceeds(
      getDoc(doc(ownerDb, "customerProfiles", "existing-customer")),
    );
    await assertFails(
      getDoc(doc(otherDb, "customerProfiles", "existing-customer")),
    );
  });

  it("preserves scoped table creation and activation controls", async () => {
    await seedRestaurant();
    const firestore = authenticatedFirestore(
      ownerId,
      "owner@example.com",
    );
    const table = doc(firestore, "restaurantTables", "table-one");

    await assertSucceeds(
      setDoc(table, {
        restaurantId,
        name: "Table 1",
        code: "table-1-abcd",
        seats: 4,
        isActive: true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }),
    );
    await assertSucceeds(
      updateDoc(table, {
        isActive: false,
        updatedAt: serverTimestamp(),
      }),
    );
    await assertFails(updateDoc(table, { restaurantId: "restaurant_victim" }));
  });

  it("allows valid kitchen transitions but protects payment and order contents", async () => {
    await seedRestaurant();
    await environment.withSecurityRulesDisabled(async (context) => {
      await setDoc(doc(context.firestore(), "restaurantOrders", "order-one"), {
        restaurantId,
        orderNumber: "#000001",
        type: "table",
        status: "new",
        tableId: "table-one",
        tableLabel: "Table 1",
        customerId: "",
        customerName: "Guest",
        customerEmail: "",
        customerPhone: "",
        items: [
          {
            dishId: "dish-one",
            name: "Dish",
            quantity: 1,
            price: 10,
          },
        ],
        subtotal: 10,
        createdAt: Timestamp.now(),
        updatedAt: Timestamp.now(),
      });
    });

    const firestore = authenticatedFirestore(
      ownerId,
      "owner@example.com",
    );
    const order = doc(firestore, "restaurantOrders", "order-one");

    await assertSucceeds(
      updateDoc(order, {
        status: "preparing",
        updatedAt: serverTimestamp(),
      }),
    );
    await assertFails(
      updateDoc(order, {
        status: "completed",
        updatedAt: serverTimestamp(),
      }),
    );
    await assertFails(
      updateDoc(order, {
        items: [
          {
            dishId: "dish-one",
            name: "Dish",
            quantity: 100,
            price: 0,
          },
        ],
        updatedAt: serverTimestamp(),
      }),
    );
    await assertFails(
      updateDoc(order, {
        payment: {
          provider: "stripe",
          channel: "web",
          status: "paid",
          connectedAccountId: "acct_attacker",
        },
        updatedAt: serverTimestamp(),
      }),
    );

    await environment.withSecurityRulesDisabled(async (context) => {
      await setDoc(doc(context.firestore(), "restaurantOrders", "paid-order"), {
        restaurantId,
        orderNumber: "#000002",
        type: "table",
        status: "new",
        tableId: "table-one",
        tableLabel: "Table 1",
        customerName: "Guest",
        items: [
          {
            dishId: "dish-one",
            name: "Dish",
            quantity: 1,
            price: 10,
          },
        ],
        subtotal: 10,
        source: "customer_qr",
        orderType: "dine_in",
        locationId: "primary",
        customer: { name: "Guest" },
        amounts: {
          currency: "usd",
          subtotal: 1000,
          tax: 0,
          serviceFee: 0,
          discount: 0,
          tip: 0,
          platformFee: 5,
          total: 1000,
        },
        payment: {
          provider: "stripe",
          channel: "web",
          status: "paid",
          connectedAccountId: "acct_connected",
          paymentIntentId: "pi_paid",
          amountCaptured: 1000,
        },
        fulfillmentStatus: "submitted",
        createdAt: Timestamp.now(),
        updatedAt: Timestamp.now(),
      });
    });

    const paidOrder = doc(
      firestore,
      "restaurantOrders",
      "paid-order",
    );

    await assertSucceeds(
      updateDoc(paidOrder, {
        status: "preparing",
        fulfillmentStatus: "preparing",
        updatedAt: serverTimestamp(),
      }),
    );
    await assertFails(
      updateDoc(paidOrder, {
        payment: {
          provider: "stripe",
          channel: "web",
          status: "refunded",
          connectedAccountId: "acct_connected",
        },
        updatedAt: serverTimestamp(),
      }),
    );
  });
});
