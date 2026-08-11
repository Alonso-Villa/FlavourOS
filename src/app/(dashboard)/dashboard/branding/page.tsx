"use client";

import { BrandingManager } from "@/components/dashboard/branding-manager";
import {
  DashboardError,
  DashboardLoading,
  EmptyRestaurantState,
} from "@/components/dashboard/dashboard-state";
import { useDashboardData } from "@/components/dashboard/dashboard-data-provider";
import { useLocale } from "@/components/i18n/locale-provider";
import { PageHeader } from "@/components/ui/section";
import { canManageBranding } from "@/lib/plans";

export default function BrandingPage() {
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

  if (!canManageBranding(userProfile)) {
    return (
      <DashboardError
        message={
          locale === "es"
            ? "No tienes permiso para administrar la marca."
            : "You do not have permission to manage branding."
        }
      />
    );
  }

  return (
    <div className="grid gap-8">
      <PageHeader
        eyebrow="Branding"
        title="Menu identity"
        description="Tune the brand colors, font, and menu presentation style with a live preview before publishing."
      />
      <BrandingManager key={restaurant.id} restaurant={restaurant} firebaseReady />
    </div>
  );
}
