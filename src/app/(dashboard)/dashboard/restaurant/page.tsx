"use client";

import { useDashboardData } from "@/components/dashboard/dashboard-data-provider";
import {
  DashboardError,
  DashboardLoading,
  EmptyRestaurantState,
} from "@/components/dashboard/dashboard-state";
import { QrGenerator } from "@/components/dashboard/qr-generator";
import { RestaurantProfileForm } from "@/components/dashboard/restaurant-profile-form";
import { useLocale } from "@/components/i18n/locale-provider";
import { PageHeader } from "@/components/ui/section";
import { canManageRestaurant } from "@/lib/plans";
import { absoluteUrl } from "@/lib/utils";

export default function RestaurantPage() {
  const { t } = useLocale();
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

  if (!canManageRestaurant(userProfile)) {
    return (
      <DashboardError
        message={t(
          "profile.permissionDenied",
          "You do not have permission to edit this restaurant.",
        )}
      />
    );
  }

  return (
    <div className="grid gap-8">
      <PageHeader
        eyebrow="My Restaurant"
        title="Restaurant Profile and QR"
        description="Manage your restaurant profile, public menu branding, links, and guest-facing QR codes."
      />

      <RestaurantProfileForm
        key={restaurant.id}
        restaurant={restaurant}
        userProfile={userProfile}
      />

      <QrGenerator
        restaurantId={restaurant.id}
        url={absoluteUrl(`/menu/${restaurant.slug}`)}
      />
    </div>
  );
}
