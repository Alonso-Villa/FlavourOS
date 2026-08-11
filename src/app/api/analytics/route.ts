import { createHash } from "node:crypto";
import { FieldValue, Timestamp } from "firebase-admin/firestore";
import { NextResponse } from "next/server";
import { getAdminDb } from "@/lib/firebase/admin";
import { AnalyticsEventType } from "@/types";

const allowedEvents: AnalyticsEventType[] = [
  "menu_view",
  "menu_location",
  "dish_click",
  "category_click",
  "qr_download",
  "checkout_payment_method_shown",
];

function requestAddress(request: Request) {
  return (
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    request.headers.get("x-real-ip") ||
    "unknown"
  );
}

function isValidCoordinate(value: unknown, min: number, max: number) {
  return typeof value === "number" && Number.isFinite(value) && value >= min && value <= max;
}

export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  const isLocationEvent = body?.eventType === "menu_location";

  if (
    !body?.restaurantId ||
    !allowedEvents.includes(body.eventType as AnalyticsEventType) ||
    (isLocationEvent &&
      (!isValidCoordinate(body.latitude, -90, 90) ||
        !isValidCoordinate(body.longitude, -180, 180)))
  ) {
    return NextResponse.json({ error: "Invalid analytics payload." }, { status: 400 });
  }

  try {
    const adminDb = getAdminDb();

    if (!adminDb) {
      return NextResponse.json({ tracked: false, reason: "Firebase Admin missing." });
    }

    const restaurantId = String(body.restaurantId).slice(0, 160);
    const restaurant = await adminDb
      .collection("restaurants")
      .doc(restaurantId)
      .get();

    if (!restaurant.exists || restaurant.data()?.isActive === false) {
      return NextResponse.json(
        { error: "Analytics scope was not found." },
        { status: 404 },
      );
    }

    const rateKey = createHash("sha256")
      .update(
        `${requestAddress(request)}:${restaurantId}:${body.eventType}`,
      )
      .digest("hex");
    const rateRef = adminDb.collection("analyticsRateLimits").doc(rateKey);
    const allowed = await adminDb.runTransaction(async (transaction) => {
      const snapshot = await transaction.get(rateRef);
      const data = snapshot.data();
      const now = Date.now();
      const started =
        data?.windowStartedAt instanceof Timestamp
          ? data.windowStartedAt.toMillis()
          : 0;
      const sameWindow = now - started < 60_000;
      const count = sameWindow ? Number(data?.count || 0) : 0;

      if (count >= 60) {
        return false;
      }

      transaction.set(
        rateRef,
        {
          count: count + 1,
          windowStartedAt: Timestamp.fromMillis(
            sameWindow ? started : now,
          ),
          expiresAt: Timestamp.fromMillis(now + 120_000),
        },
        { merge: true },
      );

      return true;
    });

    if (!allowed) {
      return NextResponse.json(
        { error: "Too many analytics events." },
        { status: 429 },
      );
    }

    if (body.dishId) {
      const dish = await adminDb
        .collection("dishes")
        .doc(String(body.dishId).slice(0, 160))
        .get();

      if (!dish.exists || dish.data()?.restaurantId !== restaurantId) {
        return NextResponse.json(
          { error: "Analytics item was not found." },
          { status: 400 },
        );
      }
    }

    if (body.categoryId) {
      const category = await adminDb
        .collection("categories")
        .doc(String(body.categoryId).slice(0, 160))
        .get();

      if (
        !category.exists ||
        category.data()?.restaurantId !== restaurantId
      ) {
        return NextResponse.json(
          { error: "Analytics category was not found." },
          { status: 400 },
        );
      }
    }

    await adminDb.collection("analytics").add({
      restaurantId,
      eventType: body.eventType,
      dishId: body.dishId || null,
      categoryId: body.categoryId || null,
      latitude: isLocationEvent ? Math.round(body.latitude * 100) / 100 : null,
      longitude: isLocationEvent ? Math.round(body.longitude * 100) / 100 : null,
      accuracy:
        isLocationEvent && typeof body.accuracy === "number"
          ? Math.max(1000, Math.min(Math.round(body.accuracy), 50000))
          : null,
      timestamp: FieldValue.serverTimestamp(),
    });

    return NextResponse.json({ tracked: true });
  } catch (error) {
    console.error("Analytics write failed", {
      errorName: error instanceof Error ? error.name : "UnknownError",
    });

    return NextResponse.json(
      {
        tracked: false,
        error: "Analytics write failed.",
      },
      { status: 202 },
    );
  }
}
