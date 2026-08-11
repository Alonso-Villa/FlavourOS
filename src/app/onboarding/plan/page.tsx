import type { Metadata } from "next";
import { Suspense } from "react";
import { SubscriptionOnboarding } from "@/components/auth/subscription-onboarding";

export const metadata: Metadata = {
  title: "Choose a subscription",
  robots: {
    index: false,
    follow: false,
    googleBot: {
      index: false,
      follow: false,
    },
  },
};

export default function OnboardingPlanPage() {
  return (
    <Suspense
      fallback={
        <main className="grid min-h-screen place-items-center bg-brand-cream px-5 text-sm font-semibold text-brand-charcoal/70">
          Preparing subscription setup...
        </main>
      }
    >
      <SubscriptionOnboarding />
    </Suspense>
  );
}
