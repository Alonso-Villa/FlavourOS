import "server-only";

import {
  createHash,
  timingSafeEqual,
} from "node:crypto";
import type {
  DocumentData,
  DocumentSnapshot,
  Firestore,
} from "firebase-admin/firestore";
import { CheckoutError } from "@/lib/orders/create-paid-table-order";

function hashToken(token: string) {
  return createHash("sha256").update(token).digest();
}

function tokenMatches(token: string, expectedHex: unknown) {
  if (
    !token ||
    typeof expectedHex !== "string" ||
    !/^[a-f0-9]{64}$/.test(expectedHex)
  ) {
    return false;
  }

  const actual = hashToken(token);
  const expected = Buffer.from(expectedHex, "hex");

  return (
    actual.length === expected.length &&
    timingSafeEqual(actual, expected)
  );
}

export async function requirePublicOrderAccess({
  db,
  request,
  restaurantSlug,
  orderId,
}: {
  db: Firestore;
  request: Request;
  restaurantSlug: string;
  orderId: string;
}): Promise<DocumentSnapshot<DocumentData>> {
  const token = request.headers.get("x-order-access-token") || "";
  const order = await db.collection("restaurantOrders").doc(orderId).get();
  const data = order.data();

  if (!order.exists || !data || !tokenMatches(token, data.checkoutTokenHash)) {
    throw new CheckoutError(
      "FORBIDDEN",
      "This order could not be found.",
      404,
    );
  }

  const restaurant = await db
    .collection("restaurants")
    .doc(String(data.restaurantId || ""))
    .get();

  if (!restaurant.exists || restaurant.data()?.slug !== restaurantSlug) {
    throw new CheckoutError(
      "FORBIDDEN",
      "This order could not be found.",
      404,
    );
  }

  return order;
}
