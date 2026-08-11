"use client";

import { DishesManager } from "@/components/dashboard/dishes-manager";
import {
  DashboardError,
  DashboardLoading,
  EmptyRestaurantState,
} from "@/components/dashboard/dashboard-state";
import { useDashboardData } from "@/components/dashboard/dashboard-data-provider";
import { useLocale } from "@/components/i18n/locale-provider";
import { PageHeader } from "@/components/ui/section";
import { canManageMenu } from "@/lib/plans";

export default function DishesPage() {
  const { locale } = useLocale();
  const { restaurant, categories, dishes, userProfile, loading, error } =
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
            ? "No tienes permiso para administrar platos."
            : "You do not have permission to manage dishes."
        }
      />
    );
  }

  return (
    <div className="grid gap-8">
      <PageHeader
        eyebrow="Menu"
        title="Dishes"
        description="Manage dish details, pricing, availability, photo and video uploads, featured merchandising, and sort order."
      />
      <DishesManager
        key={`${restaurant.id}-${categories.length}-${dishes.length}`}
        restaurant={restaurant}
        categories={categories}
        initialDishes={dishes}
        userProfile={userProfile}
        firebaseReady
      />
    </div>
  );
}
