"use client";

import { PremiumOperationsManager } from "@/components/dashboard/premium-operations-manager";
import {
  DashboardError,
  DashboardLoading,
  EmptyRestaurantState,
} from "@/components/dashboard/dashboard-state";
import { useDashboardData } from "@/components/dashboard/dashboard-data-provider";
import { useLocale } from "@/components/i18n/locale-provider";
import { canManageOrders, canViewRevenue } from "@/lib/plans";
import { SubscriptionTier } from "@/types";

export default function OperationsPage() {
  const { locale } = useLocale();
  const {
    restaurant,
    dishes,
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

  const activePlan = isDelegateWorkspace
    ? restaurant.subscriptionPlan ||
      restaurant.plan ||
      SubscriptionTier.Starter
    : subscription?.plan ||
      restaurant.subscriptionPlan ||
      restaurant.plan ||
      userProfile?.plan ||
      SubscriptionTier.Starter;
  const canUseOperations =
    canManageOrders(activePlan, userProfile) || canViewRevenue(activePlan, userProfile);

  if (!canUseOperations) {
    return (
      <DashboardError
        message={
          locale === "es"
            ? "Las operaciones premium requieren el plan Premium o superior."
            : "Premium operations require the Premium plan or higher."
        }
      />
    );
  }

  return (
    <PremiumOperationsManager
      restaurant={restaurant}
      dishes={dishes}
      planLabel={activePlan}
    />
  );
}
