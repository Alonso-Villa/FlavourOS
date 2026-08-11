import { FieldValue } from "firebase-admin/firestore";
import { NextResponse } from "next/server";
import { requireFirebaseUser } from "@/lib/auth/server";
import { getAdminDb } from "@/lib/firebase/admin";
import { PLAN_DETAILS, isSelfServePlan } from "@/lib/plans";
import { getStripe, getStripePriceId, planFromValue } from "@/lib/stripe/server";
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

  const body = await request.json().catch(() => null);
  const plan = planFromValue(body?.plan || null);
  const checkoutContext =
    body?.context === "onboarding" ? "onboarding" : "dashboard";
  const priceId = getStripePriceId(plan);

  if (!isSelfServePlan(plan)) {
    return NextResponse.json(
      { error: "Enterprise plans require a sales-assisted demo." },
      { status: 400 },
    );
  }

  if (!priceId) {
    return NextResponse.json(
      { error: `${PLAN_DETAILS[plan].stripePriceEnv} is missing.` },
      { status: 400 },
    );
  }

  const userRef = adminDb.collection("users").doc(user.uid);
  const userSnapshot = await userRef.get();
  const userData = userSnapshot.data() || {};
  let stripeCustomerId = userData.stripeCustomerId as string | undefined;

  if (!stripeCustomerId) {
    const customer = await stripe.customers.create({
      email: user.email,
      name: user.name,
      metadata: {
        userId: user.uid,
      },
    });
    stripeCustomerId = customer.id;
    await userRef.set(
      {
        id: user.uid,
        email: user.email || "",
        displayName: user.name || user.email || "Restaurant owner",
        stripeCustomerId,
        updatedAt: FieldValue.serverTimestamp(),
        createdAt: userData.createdAt || FieldValue.serverTimestamp(),
      },
      { merge: true },
    );
  }

  const session = await stripe.checkout.sessions.create({
    mode: "subscription",
    customer: stripeCustomerId,
    client_reference_id: user.uid,
    line_items: [
      {
        price: priceId,
        quantity: 1,
      },
    ],
    allow_promotion_codes: true,
    billing_address_collection: "auto",
    success_url: absoluteUrl(
      checkoutContext === "onboarding"
        ? "/onboarding/plan?checkout=success"
        : "/dashboard/billing?checkout=success",
    ),
    cancel_url: absoluteUrl(
      checkoutContext === "onboarding"
        ? "/onboarding/plan?checkout=cancelled"
        : "/dashboard/billing?checkout=cancelled",
    ),
    metadata: {
      userId: user.uid,
      plan,
      checkoutContext,
    },
    subscription_data: {
      metadata: {
        userId: user.uid,
        plan,
        checkoutContext,
      },
    },
  });

  return NextResponse.json({ url: session.url });
}
