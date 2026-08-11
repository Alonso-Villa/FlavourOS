"use client";

import { doc, increment, updateDoc } from "firebase/firestore";
import { deleteObject, getDownloadURL, ref, uploadBytes } from "firebase/storage";
import { db, storage } from "./config";

export async function uploadRestaurantAsset({
  file,
  ownerId,
  restaurantId,
  kind,
}: {
  file: File;
  ownerId: string;
  restaurantId: string;
  kind: "logo" | "cover" | "cover-video" | "dish" | "dish-video";
}) {
  if (!storage) {
    throw new Error("Firebase Storage is not configured.");
  }

  const extension = file.name.split(".").pop() || "png";
  const storageRef = ref(
    storage,
    `restaurants/${ownerId}/${restaurantId}/${kind}/${crypto.randomUUID()}.${extension}`,
  );

  await uploadBytes(storageRef, file, {
    contentType: file.type,
  });

  if (db) {
    await updateDoc(doc(db, "restaurants", restaurantId), {
      storageUsedBytes: increment(file.size),
    }).catch(() => undefined);
  }

  return getDownloadURL(storageRef);
}

export async function deleteRestaurantAssetByUrl(url?: string | null) {
  if (!url || !storage) {
    return;
  }

  const isFirebaseStorageUrl =
    url.startsWith("gs://") || url.includes("firebasestorage.googleapis.com");

  if (!isFirebaseStorageUrl) {
    return;
  }

  await deleteObject(ref(storage, url));
}
