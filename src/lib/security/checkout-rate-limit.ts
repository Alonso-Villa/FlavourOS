import "server-only";

import { createHash } from "node:crypto";
import { Timestamp } from "firebase-admin/firestore";
import type { Firestore } from "firebase-admin/firestore";

const WINDOW_MS = 60_000;
const MAX_ATTEMPTS_PER_WINDOW = 12;

function requestAddress(request: Request) {
  const forwarded = request.headers.get("x-forwarded-for");

  return (
    forwarded?.split(",")[0]?.trim() ||
    request.headers.get("x-real-ip") ||
    request.headers.get("x-appengine-user-ip") ||
    "unknown"
  );
}

function hashRateLimitKey(parts: string[]) {
  return createHash("sha256").update(parts.join(":")).digest("hex");
}

export async function enforceCheckoutRateLimit({
  db,
  request,
  restaurantId,
  tableReference,
}: {
  db: Firestore;
  request: Request;
  restaurantId: string;
  tableReference: string;
}) {
  const now = Date.now();
  const key = hashRateLimitKey([
    requestAddress(request),
    restaurantId,
    tableReference,
  ]);
  const ref = db.collection("checkoutRateLimits").doc(key);

  return db.runTransaction(async (transaction) => {
    const snapshot = await transaction.get(ref);
    const data = snapshot.data();
    const windowStartedAt =
      data?.windowStartedAt instanceof Timestamp
        ? data.windowStartedAt.toMillis()
        : 0;
    const sameWindow = now - windowStartedAt < WINDOW_MS;
    const attempts = sameWindow ? Number(data?.attempts || 0) : 0;

    if (sameWindow && attempts >= MAX_ATTEMPTS_PER_WINDOW) {
      return {
        allowed: false as const,
        retryAfterSeconds: Math.max(
          1,
          Math.ceil((WINDOW_MS - (now - windowStartedAt)) / 1000),
        ),
      };
    }

    transaction.set(
      ref,
      {
        attempts: attempts + 1,
        windowStartedAt: Timestamp.fromMillis(
          sameWindow ? windowStartedAt : now,
        ),
        expiresAt: Timestamp.fromMillis(now + WINDOW_MS * 2),
      },
      { merge: true },
    );

    return {
      allowed: true as const,
      retryAfterSeconds: 0,
    };
  });
}
