import { createHash } from "crypto";
import { FieldValue } from "firebase-admin/firestore";
import { NextResponse } from "next/server";
import { requireFirebaseUser } from "@/lib/auth/server";
import {
  filterDelegatePermissions,
  normalizeDelegateEmail,
} from "@/lib/delegate-access";
import { getAdminDb } from "@/lib/firebase/admin";
import { DelegateAccess, Restaurant } from "@/types";

function delegateAccessId(restaurantId: string, email: string) {
  return createHash("sha256")
    .update(`${restaurantId}:${email}`)
    .digest("hex")
    .slice(0, 32);
}

function isValidEmail(value: string) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}

async function getOwnedRestaurant({
  restaurantId,
  ownerId,
}: {
  restaurantId: string;
  ownerId: string;
}) {
  const adminDb = getAdminDb();

  if (!adminDb) {
    return { restaurant: null, response: serverConfigError() };
  }

  const snapshot = await adminDb.collection("restaurants").doc(restaurantId).get();
  const restaurant = snapshot.exists
    ? ({ id: snapshot.id, ...snapshot.data() } as Restaurant)
    : null;

  if (!restaurant) {
    return {
      restaurant: null,
      response: NextResponse.json({ error: "Restaurant not found." }, { status: 404 }),
    };
  }

  if (restaurant.ownerId !== ownerId) {
    return {
      restaurant: null,
      response: NextResponse.json(
        { error: "Only the restaurant owner can manage delegates." },
        { status: 403 },
      ),
    };
  }

  return { restaurant, response: null };
}

function serverConfigError() {
  return NextResponse.json(
    { error: "Firebase Admin is not configured." },
    { status: 500 },
  );
}

function serializeDelegateAccess(snapshot: FirebaseFirestore.DocumentSnapshot) {
  return { id: snapshot.id, ...snapshot.data() } as DelegateAccess;
}

export async function GET(request: Request) {
  const { user, response } = await requireFirebaseUser(request);

  if (!user) {
    return response;
  }

  const adminDb = getAdminDb();

  if (!adminDb) {
    return serverConfigError();
  }

  const restaurantId = new URL(request.url).searchParams.get("restaurantId") || "";

  if (!restaurantId) {
    return NextResponse.json(
      { error: "Choose a restaurant before loading delegates." },
      { status: 400 },
    );
  }

  const ownership = await getOwnedRestaurant({ restaurantId, ownerId: user.uid });

  if (!ownership.restaurant) {
    return ownership.response;
  }

  const snapshot = await adminDb
    .collection("delegateAccess")
    .where("ownerId", "==", user.uid)
    .where("restaurantId", "==", restaurantId)
    .get();

  return NextResponse.json({
    delegates: snapshot.docs
      .map((item) => serializeDelegateAccess(item))
      .sort((a, b) => a.delegateEmail.localeCompare(b.delegateEmail)),
  });
}

export async function POST(request: Request) {
  const { user, response } = await requireFirebaseUser(request);

  if (!user) {
    return response;
  }

  const adminDb = getAdminDb();

  if (!adminDb) {
    return serverConfigError();
  }

  const body = await request.json().catch(() => null);
  const restaurantId = String(body?.restaurantId || "");
  const delegateEmail = normalizeDelegateEmail(String(body?.delegateEmail || ""));
  const delegateDisplayName = String(body?.delegateDisplayName || "").trim();
  const permissions = filterDelegatePermissions(body?.permissions);

  if (!restaurantId) {
    return NextResponse.json(
      { error: "Choose a restaurant before adding a delegate." },
      { status: 400 },
    );
  }

  if (!isValidEmail(delegateEmail)) {
    return NextResponse.json(
      { error: "Enter a valid delegate email." },
      { status: 400 },
    );
  }

  if (user.email && normalizeDelegateEmail(user.email) === delegateEmail) {
    return NextResponse.json(
      { error: "Use a different email than the owner account." },
      { status: 400 },
    );
  }

  if (!permissions.length) {
    return NextResponse.json(
      { error: "Choose at least one delegate scope." },
      { status: 400 },
    );
  }

  const ownership = await getOwnedRestaurant({ restaurantId, ownerId: user.uid });
  const restaurant = ownership.restaurant;

  if (!restaurant) {
    return ownership.response;
  }

  const ref = adminDb
    .collection("delegateAccess")
    .doc(delegateAccessId(restaurantId, delegateEmail));
  const existing = await ref.get();
  const now = FieldValue.serverTimestamp();
  const delegateUserId = String(existing.data()?.delegateUserId || "");
  const batch = adminDb.batch();

  batch.set(
    ref,
    {
      restaurantId,
      restaurantName: restaurant.name,
      ownerId: user.uid,
      ownerEmail: user.email || "",
      delegateEmail,
      delegateDisplayName: delegateDisplayName.slice(0, 80),
      permissions,
      status: "active",
      createdAt: existing.exists ? existing.data()?.createdAt || now : now,
      updatedAt: now,
      revokedAt: FieldValue.delete(),
    },
    { merge: true },
  );

  if (delegateUserId) {
    batch.set(
      adminDb
        .collection("restaurants")
        .doc(restaurantId)
        .collection("members")
        .doc(delegateUserId),
      {
        uid: delegateUserId,
        restaurantId,
        role: "DELEGATE",
        status: "active",
        permissions,
        delegateAccessId: ref.id,
        updatedAt: now,
      },
      { merge: true },
    );
  }

  await batch.commit();

  const updated = await ref.get();

  return NextResponse.json({ delegate: serializeDelegateAccess(updated) });
}

export async function DELETE(request: Request) {
  const { user, response } = await requireFirebaseUser(request);

  if (!user) {
    return response;
  }

  const adminDb = getAdminDb();

  if (!adminDb) {
    return serverConfigError();
  }

  const url = new URL(request.url);
  const delegateId = url.searchParams.get("id") || "";

  if (!delegateId) {
    return NextResponse.json(
      { error: "Choose a delegate before revoking access." },
      { status: 400 },
    );
  }

  const ref = adminDb.collection("delegateAccess").doc(delegateId);
  const snapshot = await ref.get();

  if (!snapshot.exists) {
    return NextResponse.json({ error: "Delegate not found." }, { status: 404 });
  }

  const delegate = serializeDelegateAccess(snapshot);
  const ownership = await getOwnedRestaurant({
    restaurantId: delegate.restaurantId,
    ownerId: user.uid,
  });

  if (!ownership.restaurant) {
    return ownership.response;
  }

  const batch = adminDb.batch();
  const now = FieldValue.serverTimestamp();

  batch.set(
    ref,
    {
      status: "revoked",
      updatedAt: now,
      revokedAt: now,
    },
    { merge: true },
  );

  if (delegate.delegateUserId) {
    batch.set(
      adminDb
        .collection("restaurants")
        .doc(delegate.restaurantId)
        .collection("members")
        .doc(delegate.delegateUserId),
      {
        uid: delegate.delegateUserId,
        restaurantId: delegate.restaurantId,
        role: "DELEGATE",
        status: "revoked",
        permissions: [],
        delegateAccessId: ref.id,
        updatedAt: now,
      },
      { merge: true },
    );
  }

  await batch.commit();

  const updated = await ref.get();

  return NextResponse.json({ delegate: serializeDelegateAccess(updated) });
}
