import { NextResponse } from "next/server";
import { requireFirebaseUser } from "@/lib/auth/server";
import { getAdminDb } from "@/lib/firebase/admin";
import { getStripe } from "@/lib/stripe/server";
import { absoluteUrl } from "@/lib/utils";

export async function POST(request: Request) {
  const { user, response } = await requireFirebaseUser(request);

  if (!user) {
    return response;
  }

  const stripe = getStripe();
  const adminDb = getAdminDb();

  if (!stripe || !adminDb) {
    return NextResponse.json(
      { error: "Stripe or Firebase Admin is not configured." },
      { status: 500 },
    );
  }

  const userSnapshot = await adminDb.collection("users").doc(user.uid).get();
  const stripeCustomerId = userSnapshot.data()?.stripeCustomerId as string | undefined;

  if (!stripeCustomerId) {
    return NextResponse.json(
      { error: "No Stripe customer is linked to this user yet." },
      { status: 400 },
    );
  }

  const session = await stripe.billingPortal.sessions.create({
    customer: stripeCustomerId,
    return_url: absoluteUrl("/dashboard/billing"),
  });

  return NextResponse.json({ url: session.url });
}
