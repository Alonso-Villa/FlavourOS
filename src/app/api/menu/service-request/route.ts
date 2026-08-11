import { FieldValue } from "firebase-admin/firestore";
import { NextResponse } from "next/server";
import { getAdminDb } from "@/lib/firebase/admin";
import { canUse } from "@/lib/plans";
import { Restaurant, ServiceRequestType } from "@/types";

const allowedRequestTypes: ServiceRequestType[] = [
  "waiter",
  "check",
  "assistance",
  "water",
];

type ServiceRequestPayload = {
  restaurantId?: string;
  tableCode?: string;
  requestType?: ServiceRequestType;
};

function sanitizeText(value: unknown, fallback = "", max = 120) {
  return typeof value === "string" ? value.trim().slice(0, max) : fallback;
}

function permissionForRequest(type: ServiceRequestType) {
  if (type === "check") {
    return "requestCheck";
  }

  if (type === "assistance") {
    return "requestAssistance";
  }

  if (type === "water") {
    return "requestWater";
  }

  return "waiterCallButton";
}

export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as
    | ServiceRequestPayload
    | null;
  const restaurantId = sanitizeText(body?.restaurantId, "", 160);
  const tableCode = sanitizeText(body?.tableCode, "", 120);
  const requestType = body?.requestType;

  if (
    !restaurantId ||
    !tableCode ||
    !requestType ||
    !allowedRequestTypes.includes(requestType)
  ) {
    return NextResponse.json(
      { error: "Restaurant, table, and request type are required." },
      { status: 400 },
    );
  }

  try {
    const adminDb = getAdminDb();

    if (!adminDb) {
      return NextResponse.json(
        { error: "Firebase Admin is not configured." },
        { status: 503 },
      );
    }

    const restaurantDoc = await adminDb
      .collection("restaurants")
      .doc(restaurantId)
      .get();
    const restaurant = restaurantDoc.exists
      ? ({ id: restaurantDoc.id, ...restaurantDoc.data() } as Restaurant)
      : null;

    if (!restaurant || restaurant.isActive === false) {
      return NextResponse.json({ error: "Menu is not available." }, { status: 404 });
    }

    const activePlan = restaurant.subscriptionPlan || restaurant.plan;

    if (!canUse(activePlan, permissionForRequest(requestType))) {
      return NextResponse.json(
        { error: "This request is not enabled for this restaurant." },
        { status: 403 },
      );
    }

    const tableSnapshot = await adminDb
      .collection("restaurantTables")
      .where("restaurantId", "==", restaurantId)
      .where("code", "==", tableCode)
      .limit(1)
      .get();
    const tableDoc = tableSnapshot.docs[0];
    const table = tableDoc?.data();

    if (!tableDoc || table?.isActive === false) {
      return NextResponse.json(
        { error: "This table QR is not active." },
        { status: 400 },
      );
    }

    const serviceRequest = await adminDb.collection("serviceRequests").add({
      restaurantId,
      tableId: tableDoc.id,
      tableLabel: sanitizeText(table.name, "Table", 80),
      requestType,
      status: "open",
      createdAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp(),
    });

    return NextResponse.json({ requestId: serviceRequest.id });
  } catch (error) {
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Service request could not be sent.",
      },
      { status: 500 },
    );
  }
}
