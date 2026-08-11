import { NextResponse } from "next/server";
import { requireFirebaseUser } from "@/lib/auth/server";
import { PLAN_DETAILS, PLAN_ORDER, isSelfServePlan } from "@/lib/plans";
import { createPlanChangePortalSession } from "@/lib/stripe/portal";
import { getStripe, getStripePriceId } from "@/lib/stripe/server";
import { syncStripeSubscriptionForUser } from "@/lib/stripe/sync";
import { absoluteUrl } from "@/lib/utils";

const CHANGEABLE_SUBSCRIPTION_STATUSES = new Set([
  "active",
  "trialing",
]);

function parseRequestedPlan(value: unknown) {
  if (typeof value !== "string") {
    return null;
  }

  return PLAN_ORDER.find((plan) => plan === value) || null;
}

export async function GET(request: Request) {
  const { user, response } = await requireFirebaseUser(request);

  if (!user) {
    return response;
  }

  try {
    const result = await syncStripeSubscriptionForUser({
      userId: user.uid,
      email: user.email,
    });

    return NextResponse.json(result);
  } catch (error) {
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Could not sync Stripe subscription.",
      },
      { status: 500 },
    );
  }
}

export async function POST(request: Request) {
  const { user, response } = await requireFirebaseUser(request);

  if (!user) {
    return response;
  }

  const stripe = getStripe();

  if (!stripe) {
    return NextResponse.json(
      { error: "Stripe is not configured." },
      { status: 500 },
    );
  }

  const body = await request.json().catch(() => null);
  const requestedPlan = parseRequestedPlan(body?.plan);
  const locale = body?.locale === "es" ? "es" : "en";

  if (!requestedPlan) {
    return NextResponse.json(
      { error: "Choose a valid subscription plan." },
      { status: 400 },
    );
  }

  if (!isSelfServePlan(requestedPlan)) {
    return NextResponse.json(
      { error: "Enterprise plans require a sales-assisted demo." },
      { status: 400 },
    );
  }

  const priceId = getStripePriceId(requestedPlan);

  if (!priceId) {
    return NextResponse.json(
      { error: `${PLAN_DETAILS[requestedPlan].stripePriceEnv} is missing.` },
      { status: 400 },
    );
  }

  try {
    const currentSync = await syncStripeSubscriptionForUser({
      userId: user.uid,
      email: user.email,
    });
    const subscriptionId = currentSync.subscription?.stripeSubscriptionId;
    const stripeCustomerId = currentSync.stripeCustomerId;

    if (!subscriptionId || !stripeCustomerId) {
      return NextResponse.json(
        { error: "Start a subscription before changing plans." },
        { status: 400 },
      );
    }

    const subscription = await stripe.subscriptions.retrieve(subscriptionId);

    if (!CHANGEABLE_SUBSCRIPTION_STATUSES.has(subscription.status)) {
      return NextResponse.json(
        {
          error:
            "This Stripe subscription must be active before it can change plans.",
        },
        { status: 400 },
      );
    }

    const currentItem = subscription.items.data[0];

    if (!currentItem) {
      return NextResponse.json(
        { error: "No Stripe subscription item was found to update." },
        { status: 400 },
      );
    }

    if (currentItem.price.id === priceId) {
      return NextResponse.json(
        { error: "This is already the active Stripe plan." },
        { status: 400 },
      );
    }

    const session = await createPlanChangePortalSession({
      stripe,
      customerId: stripeCustomerId,
      subscription,
      item: currentItem,
      priceId,
      locale,
      returnUrl: absoluteUrl("/dashboard/billing"),
    });

    return NextResponse.json({ url: session.url });
  } catch (error) {
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Could not update Stripe subscription.",
      },
      { status: 500 },
    );
  }
}
