import "server-only";

import { FieldValue } from "firebase-admin/firestore";
import type { Firestore } from "firebase-admin/firestore";

export type AuditActorType = "user" | "system" | "stripe";

export async function writeRestaurantAuditLog({
  db,
  restaurantId,
  action,
  actorType,
  actorUserId,
  orderId,
  stripeEventId,
  metadata = {},
  deterministicId,
}: {
  db: Firestore;
  restaurantId: string;
  action: string;
  actorType: AuditActorType;
  actorUserId?: string;
  orderId?: string;
  stripeEventId?: string;
  metadata?: Record<string, string | number | boolean | null>;
  deterministicId?: string;
}) {
  const collection = db
    .collection("restaurants")
    .doc(restaurantId)
    .collection("auditLogs");
  const ref = deterministicId
    ? collection.doc(deterministicId)
    : collection.doc();

  await ref.set(
    {
      action,
      actorType,
      actorUserId: actorUserId || null,
      orderId: orderId || null,
      stripeEventId: stripeEventId || null,
      createdAt: FieldValue.serverTimestamp(),
      metadata,
    },
    { merge: true },
  );
}
