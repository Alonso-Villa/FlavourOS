"use client";

import { DelegatesManager } from "@/components/dashboard/delegates-manager";
import { useDashboardData } from "@/components/dashboard/dashboard-data-provider";
import { useLocale } from "@/components/i18n/locale-provider";
import {
  DashboardError,
  DashboardLoading,
  EmptyRestaurantState,
} from "@/components/dashboard/dashboard-state";
import { Badge } from "@/components/ui/badge";
import { PageHeader } from "@/components/ui/section";
import { canManageDelegates } from "@/lib/plans";

export default function DelegatesPage() {
  const { locale } = useLocale();
  const { restaurant, userProfile, loading, error } = useDashboardData();

  if (loading) {
    return <DashboardLoading />;
  }

  if (error) {
    return <DashboardError message={error} />;
  }

  if (!restaurant) {
    return <EmptyRestaurantState />;
  }

  if (!canManageDelegates(userProfile)) {
    return (
      <DashboardError
        message={
          locale === "es"
            ? "Solo la cuenta propietaria puede administrar el acceso delegado."
            : "Only the restaurant owner can manage delegate access."
        }
      />
    );
  }

  return (
    <div className="grid gap-8">
      <PageHeader
        eyebrow="Access"
        title="Delegate access"
        description="Give an agency or operator scoped access to this restaurant while billing, subscriptions, approvals, and delegate management stay with the owner."
        action={<Badge>{restaurant.name}</Badge>}
      />

      <DelegatesManager key={restaurant.id} restaurant={restaurant} />
    </div>
  );
}
