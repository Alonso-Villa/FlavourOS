"use client";

import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from "firebase/firestore";
import { Category, Dish, Restaurant, UserProfile } from "@/types";
import { auth, db } from "./config";

function requireDb() {
  if (!db) {
    throw new Error("Firebase is not configured. Add NEXT_PUBLIC_FIREBASE_* values.");
  }

  return db;
}

export async function createUserProfile(
  user: Pick<UserProfile, "id" | "email" | "displayName">,
) {
  const currentUser = auth?.currentUser;

  if (!currentUser || currentUser.uid !== user.id) {
    throw new Error("Sign in before preparing your account profile.");
  }

  const response = await fetch("/api/profile", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${await currentUser.getIdToken()}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ displayName: user.displayName }),
  });
  const payload = (await response.json().catch(() => null)) as {
    error?: string;
  } | null;

  if (!response.ok) {
    throw new Error(payload?.error || "Could not prepare the account profile.");
  }
}

export async function upsertRestaurant(restaurant: Partial<Restaurant> & { id: string }) {
  const firestore = requireDb();
  const editableFields: Array<keyof Restaurant> = [
    "slug",
    "name",
    "logo",
    "coverImage",
    "coverVideo",
    "primaryColor",
    "secondaryColor",
    "backgroundColor",
    "titleColor",
    "subtitleColor",
    "buttonColor",
    "containerColor",
    "fontFamily",
    "menuStyle",
    "description",
    "socialLinks",
    "actionLinks",
  ];
  const content = Object.fromEntries(
    editableFields.flatMap((field) =>
      restaurant[field] === undefined
        ? []
        : [[field, restaurant[field]]],
    ),
  );

  await setDoc(
    doc(firestore, "restaurants", restaurant.id),
    {
      ...content,
      updatedAt: serverTimestamp(),
    },
    { merge: true },
  );
}

export async function createPartnerRestaurant({
  sourceRestaurantId,
  restaurant,
}: {
  sourceRestaurantId: string;
  restaurant: Restaurant;
}) {
  const user = auth?.currentUser;

  if (!user) {
    throw new Error("Sign in before creating another restaurant.");
  }

  const response = await fetch("/api/restaurants", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${await user.getIdToken()}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      sourceRestaurantId,
      restaurant: {
        id: restaurant.id,
        name: restaurant.name,
        slug: restaurant.slug,
      },
    }),
  });
  const payload = (await response.json().catch(() => null)) as {
    restaurantId?: string;
    error?: string;
  } | null;

  if (!response.ok || !payload?.restaurantId) {
    throw new Error(payload?.error || "Could not create the restaurant.");
  }

  return payload.restaurantId;
}

export async function createCategory(
  category: Omit<Category, "id" | "createdAt">,
) {
  const firestore = requireDb();
  const ref = await addDoc(collection(firestore, "categories"), {
    ...category,
    createdAt: serverTimestamp(),
  });

  return ref.id;
}

export async function updateCategory(id: string, category: Partial<Category>) {
  const firestore = requireDb();
  await updateDoc(doc(firestore, "categories", id), category);
}

export async function deleteCategory(id: string) {
  const firestore = requireDb();
  await deleteDoc(doc(firestore, "categories", id));
}

export async function createDish(dish: Omit<Dish, "id" | "createdAt">) {
  const firestore = requireDb();
  const ref = await addDoc(collection(firestore, "dishes"), {
    ...dish,
    createdAt: serverTimestamp(),
  });

  return ref.id;
}

export async function updateDish(id: string, dish: Partial<Dish>) {
  const firestore = requireDb();
  await updateDoc(doc(firestore, "dishes", id), dish);
}

export async function deleteDish(id: string) {
  const firestore = requireDb();
  await deleteDoc(doc(firestore, "dishes", id));
}

export async function listOwnerRestaurants(ownerId: string) {
  const firestore = requireDb();
  const snapshot = await getDocs(
    query(collection(firestore, "restaurants"), where("ownerId", "==", ownerId), limit(10)),
  );

  return snapshot.docs.map((item) => ({ id: item.id, ...item.data() }) as Restaurant);
}

export async function listRestaurantCategories(restaurantId: string) {
  const firestore = requireDb();
  const snapshot = await getDocs(
    query(
      collection(firestore, "categories"),
      where("restaurantId", "==", restaurantId),
      orderBy("sortOrder", "asc"),
    ),
  );

  return snapshot.docs.map((item) => ({ id: item.id, ...item.data() }) as Category);
}

export async function listRestaurantDishes(restaurantId: string) {
  const firestore = requireDb();
  const snapshot = await getDocs(
    query(
      collection(firestore, "dishes"),
      where("restaurantId", "==", restaurantId),
      orderBy("sortOrder", "asc"),
    ),
  );

  return snapshot.docs.map((item) => ({ id: item.id, ...item.data() }) as Dish);
}
