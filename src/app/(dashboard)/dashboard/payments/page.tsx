"use client";

import { PaymentSetupCard } from "@/components/dashboard/operations/payment-setup-card";
import {
  DashboardError,
  DashboardLoading,
  EmptyRestaurantState,
} from "@/components/dashboard/dashboard-state";
import { useDashboardData } from "@/components/dashboard/dashboard-data-provider";
import { useLocale } from "@/components/i18n/locale-provider";
import { PageHeader } from "@/components/ui/section";
import { canManageBilling, canUseOperationsWebPayments } from "@/lib/plans";
import { SubscriptionTier } from "@/types";

export default function PaymentsPage() {
  const { locale } = useLocale();
  const {
    restaurant,
    subscription,
    userProfile,
    isDelegateWorkspace,
    loading,
    error,
  } = useDashboardData();

  if (loading) {
    return <DashboardLoading />;
  }

  if (error) {
    return <DashboardError message={error} />;
  }

  if (!restaurant) {
    return <EmptyRestaurantState />;
  }

  if (!canManageBilling(userProfile)) {
    return (
      <DashboardError
        message={
          locale === "es"
            ? "No tienes permiso para administrar pagos."
            : "You don't have permission to manage payments."
        }
      />
    );
  }

  const activePlan = isDelegateWorkspace
    ? restaurant.subscriptionPlan ||
      restaurant.plan ||
      SubscriptionTier.Starter
    : subscription?.plan ||
      restaurant.subscriptionPlan ||
      restaurant.plan ||
      userProfile?.plan ||
      SubscriptionTier.Starter;

  return (
    <div className="grid gap-6">
      <PageHeader
        eyebrow={locale === "es" ? "Pagos y depósitos" : "Payments"}
        title={locale === "es" ? "Pagos y depósitos" : "Payments and payouts"}
        description={
          locale === "es"
            ? "Conecta Stripe, activa pagos en línea y recibe depósitos automáticos."
            : "Connect Stripe, enable online payments, and receive automatic payouts."
        }
      />
      <PaymentSetupCard
        eligible={canUseOperationsWebPayments(activePlan)}
        restaurant={restaurant}
      />
    </div>
  );
}
