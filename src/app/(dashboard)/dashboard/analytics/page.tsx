"use client";

import dynamic from "next/dynamic";
import { BarChart3, MapPin, MousePointerClick, Star, Tags } from "lucide-react";
import { MetricCard } from "@/components/dashboard/metric-card";
import {
  DashboardError,
  DashboardLoading,
  EmptyRestaurantState,
} from "@/components/dashboard/dashboard-state";
import { useDashboardData } from "@/components/dashboard/dashboard-data-provider";
import { useLocale } from "@/components/i18n/locale-provider";
import { Badge } from "@/components/ui/badge";
import { PageHeader, Panel } from "@/components/ui/section";
import { canViewAnalytics } from "@/lib/plans";

const AnalyticsMap = dynamic(
  () =>
    import("@/components/dashboard/analytics-map").then(
      (module) => module.AnalyticsMap,
    ),
  {
    ssr: false,
    loading: () => <AnalyticsMapLoading />,
  },
);

function AnalyticsMapLoading() {
  const { t } = useLocale();

  return (
    <div className="grid h-[420px] place-items-center rounded-lg bg-brand-cream text-sm font-semibold text-brand-charcoal/60">
      {t("analytics.loadingMap", "Loading map...")}
    </div>
  );
}

function countById(values: Array<string | undefined>) {
  return values.reduce<Record<string, number>>((accumulator, value) => {
    if (!value) {
      return accumulator;
    }

    accumulator[value] = (accumulator[value] || 0) + 1;
    return accumulator;
  }, {});
}

export default function AnalyticsPage() {
  const { t } = useLocale();
  const { restaurant, categories, dishes, analytics, userProfile, loading, error } =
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

  if (!canViewAnalytics(userProfile)) {
    return (
      <DashboardError
        message={t(
          "analytics.permissionDenied",
          "You do not have permission to view analytics.",
        )}
      />
    );
  }

  const menuViews = analytics.filter((event) => event.eventType === "menu_view").length;
  const dishClicks = analytics.filter((event) => event.eventType === "dish_click");
  const categoryClicks = analytics.filter(
    (event) => event.eventType === "category_click",
  );
  const locationViews = analytics.filter(
    (event) =>
      event.eventType === "menu_location" &&
      typeof event.latitude === "number" &&
      typeof event.longitude === "number",
  );
  const dishViews = Object.entries(countById(dishClicks.map((event) => event.dishId)))
    .map(([dishId, views]) => ({ dishId, views }))
    .sort((a, b) => b.views - a.views);
  const categoryViews = Object.entries(
    countById(categoryClicks.map((event) => event.categoryId)),
  )
    .map(([categoryId, views]) => ({ categoryId, views }))
    .sort((a, b) => b.views - a.views);

  const mostViewedDish = dishes.find((dish) => dish.id === dishViews[0]?.dishId);
  const topDishViews = Math.max(dishViews[0]?.views || 1, 1);
  const topCategoryViews = Math.max(categoryViews[0]?.views || 1, 1);

  return (
    <div className="grid gap-8">
      <PageHeader
        eyebrow="Analytics"
        title="Your Menu Website Intelligence"
        description="See how customers explore your menu, which dishes earn attention, and where opted-in visits originate."
        action={
          <Badge>
            {restaurant.plan} {t("dashboard.analytics", "analytics")}
          </Badge>
        }
      />

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        <MetricCard
          label={t("analytics.menuViews", "Menu views")}
          value={menuViews.toLocaleString()}
          detail={t(
            "analytics.menuViewsDetail",
            "Menu open events from public menu visits.",
          )}
          icon={BarChart3}
        />
        <MetricCard
          label={t("analytics.dishClicks", "Dish clicks")}
          value={dishClicks.length.toLocaleString()}
          detail={t(
            "analytics.dishClicksDetail",
            "Dish card interactions tracked by dish ID.",
          )}
          icon={MousePointerClick}
        />
        <MetricCard
          label={t("analytics.topDish", "Top dish")}
          value={mostViewedDish?.name || t("analytics.noClicks", "No clicks yet")}
          detail={t(
            "analytics.topDishDetail",
            "Most viewed item in the analytics set.",
          )}
          icon={Star}
        />
        <MetricCard
          label={t("analytics.categoryClicks", "Category clicks")}
          value={categoryClicks.length.toLocaleString()}
          detail={t(
            "analytics.categoryClicksDetail",
            "Sticky navigation interactions by category.",
          )}
          icon={Tags}
        />
      </div>
      <div className="grid gap-6 lg:grid-cols-2">
        <Panel className="p-5">
          <h2 className="text-lg font-semibold text-brand-charcoal">
            {t("analytics.mostViewed", "Most viewed dishes")}
          </h2>
          <div className="mt-5 grid gap-4">
            {dishViews.length ? (
              dishViews.map((item) => {
                const dish = dishes.find((entry) => entry.id === item.dishId);
                const percent = Math.round((item.views / topDishViews) * 100);
                return (
                  <div key={item.dishId}>
                    <div className="mb-2 flex items-center justify-between gap-3 text-sm">
                      <span className="font-semibold text-brand-charcoal">
                        {dish?.name || item.dishId}
                      </span>
                      <span className="font-semibold text-brand-charcoal/60">
                        {item.views}
                      </span>
                    </div>
                    <div className="h-2 rounded-full bg-brand-mint/20">
                      <div
                        className="h-2 rounded-full bg-brand-navy"
                        style={{ width: `${percent}%` }}
                      />
                    </div>
                  </div>
                );
              })
            ) : (
              <p className="text-sm leading-6 text-brand-charcoal/60">
                {t(
                  "analytics.noDishClicks",
                  "Dish clicks will appear here after customers tap menu items.",
                )}
              </p>
            )}
          </div>
        </Panel>

        <Panel className="p-5">
          <h2 className="text-lg font-semibold text-brand-charcoal">
            {t("analytics.popularCategories", "Popular categories")}
          </h2>
          <div className="mt-5 grid gap-4">
            {categoryViews.length ? (
              categoryViews.map((item) => {
                const category = categories.find(
                  (entry) => entry.id === item.categoryId,
                );
                const percent = Math.round((item.views / topCategoryViews) * 100);
                return (
                  <div key={item.categoryId}>
                    <div className="mb-2 flex items-center justify-between gap-3 text-sm">
                      <span className="font-semibold text-brand-charcoal">
                        {category?.name || item.categoryId}
                      </span>
                      <span className="font-semibold text-brand-charcoal/60">
                        {item.views}
                      </span>
                    </div>
                    <div className="h-2 rounded-full bg-brand-mint/20">
                      <div
                        className="h-2 rounded-full bg-brand-mint"
                        style={{ width: `${percent}%` }}
                      />
                    </div>
                  </div>
                );
              })
            ) : (
              <p className="text-sm leading-6 text-brand-charcoal/60">
                {t(
                  "analytics.noCategoryClicks",
                  "Category clicks will appear here after customers use the sticky menu navigation.",
                )}
              </p>
            )}
          </div>
        </Panel>
      </div>

      <Panel className="p-5">
        <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="flex items-center gap-2">
              <MapPin className="size-5 text-brand-navy" />
              <h2 className="text-lg font-semibold text-brand-charcoal">
                {t("analytics.locations", "Menu load locations")}
              </h2>
            </div>
            <p className="mt-1 text-sm leading-6 text-brand-charcoal/60">
              {t(
                "analytics.locationsDetail",
                "Approximate locations shared by visitors who viewed your menu.",
              )}
            </p>
          </div>
          <Badge>
            {locationViews.length}{" "}
            {t("analytics.locatedViews", "located views")}
          </Badge>
        </div>
        <AnalyticsMap events={locationViews} />
      </Panel>


    </div>
  );
}
