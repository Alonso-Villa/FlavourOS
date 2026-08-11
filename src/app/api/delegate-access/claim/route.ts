import { FieldValue } from "firebase-admin/firestore";
import { NextResponse } from "next/server";
import { requireFirebaseUser } from "@/lib/auth/server";
import { normalizeDelegateEmail } from "@/lib/delegate-access";
import { getAdminDb } from "@/lib/firebase/admin";
import { DelegateAccess } from "@/types";

function serializeDelegateAccess(snapshot: FirebaseFirestore.DocumentSnapshot) {
  return { id: snapshot.id, ...snapshot.data() } as DelegateAccess;
}

export async function POST(request: Request) {
  const { user, response } = await requireFirebaseUser(request);

  if (!user) {
    return response;
  }

  const adminDb = getAdminDb();

  if (!adminDb) {
    return NextResponse.json(
      { error: "Firebase Admin is not configured." },
      { status: 500 },
    );
  }

  if (!user.email) {
    return NextResponse.json({ delegates: [] });
  }

  const delegateEmail = normalizeDelegateEmail(user.email);
  const snapshot = await adminDb
    .collection("delegateAccess")
    .where("delegateEmail", "==", delegateEmail)
    .where("status", "==", "active")
    .get();

  const batch = adminDb.batch();
  let changed = false;

  snapshot.docs.forEach((item) => {
    const delegate = serializeDelegateAccess(item);

    if (delegate.delegateUserId && delegate.delegateUserId !== user.uid) {
      return;
    }

    batch.set(
      item.ref,
      {
        delegateUserId: user.uid,
        delegateDisplayName:
          delegate.delegateDisplayName || user.name || user.email || delegateEmail,
        acceptedAt: delegate.acceptedAt || FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp(),
      },
      { merge: true },
    );
    batch.set(
      adminDb
        .collection("restaurants")
        .doc(delegate.restaurantId)
        .collection("members")
        .doc(user.uid),
      {
        uid: user.uid,
        restaurantId: delegate.restaurantId,
        role: "DELEGATE",
        status: "active",
        permissions: delegate.permissions || [],
        delegateAccessId: item.id,
        updatedAt: FieldValue.serverTimestamp(),
      },
      { merge: true },
    );
    changed = true;
  });

  if (changed) {
    await batch.commit();
  }

  const claimedSnapshot = await adminDb
    .collection("delegateAccess")
    .where("delegateUserId", "==", user.uid)
    .where("status", "==", "active")
    .get();

  return NextResponse.json({
    delegates: claimedSnapshot.docs.map((item) => serializeDelegateAccess(item)),
  });
}
