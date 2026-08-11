"use client";

import { CategoriesManager } from "@/components/dashboard/categories-manager";
import {
  DashboardError,
  DashboardLoading,
  EmptyRestaurantState,
} from "@/components/dashboard/dashboard-state";
import { useDashboardData } from "@/components/dashboard/dashboard-data-provider";
import { useLocale } from "@/components/i18n/locale-provider";
import { PageHeader } from "@/components/ui/section";
import { canManageMenu } from "@/lib/plans";

export default function CategoriesPage() {
  const { locale } = useLocale();
  const { restaurant, categories, userProfile, loading, error } =
    useDashboardData();

  if (loading) {
    return <DashboardLoading />;
  }

  if (error) {
    return <DashboardError message={error} />;
  }

  if (!restaurant) {
    return <EmptyRestaurantState />;
  }

  if (!canManageMenu(userProfile)) {
    return (
      <DashboardError
        message={
          locale === "es"
            ? "No tienes permiso para administrar categorías."
            : "You do not have permission to manage categories."
        }
      />
    );
  }

  return (
    <div className="grid gap-8">
      <PageHeader
        eyebrow="Menu"
        title="Categories"
        description="Create, edit, hide, delete, and reorder menu sections for the customer-facing sticky navigation."
      />
      <CategoriesManager
        key={`${restaurant.id}-${categories.length}`}
        initialCategories={categories}
        restaurantId={restaurant.id}
        plan={restaurant.plan}
        userProfile={userProfile}
        firebaseReady
      />
    </div>
  );
}
