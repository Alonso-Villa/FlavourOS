"use client";

import { useDashboardData } from "@/components/dashboard/dashboard-data-provider";
import {
  DashboardError,
  DashboardLoading,
  EmptyRestaurantState,
} from "@/components/dashboard/dashboard-state";
import { MetricCard } from "@/components/dashboard/metric-card";
import { RecentActivity } from "@/components/dashboard/recent-activity";
import { MenuHeroPreview } from "@/components/menu/menu-hero-preview";
import { Badge } from "@/components/ui/badge";
import { PageHeader, Panel } from "@/components/ui/section";
import { getPlanDetails } from "@/lib/plans";
import { useLocale } from "@/components/i18n/locale-provider";
import { Activity, Eye, Soup, Tags } from "lucide-react";

export default function OverviewPage() {
  const { t } = useLocale();
  const { restaurant, categories, dishes, analytics, loading, error } =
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

  const plan = getPlanDetails(restaurant.plan);
  const menuViews = analytics.filter((event) => event.eventType === "menu_view").length;
  const dishClicks = analytics.filter((event) => event.eventType === "dish_click").length;
  return (
    <div className="grid gap-8">
      <PageHeader
        eyebrow="My Dashboard"
        title={restaurant.name}
        description="Everything you need to keep your restaurant’s digital presence up to date."
      // action={<Badge>{restaurant.plan + " Plan"}</Badge>}
      />
      {/* Metric cards */}
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        <MetricCard
          label={t("overview.plan", "Plan")}
          value={restaurant.plan}
          detail={plan.headline}
          icon={Activity}
        />
        <MetricCard
          label={t("dashboard.dishes", "Dishes")}
          value={dishes.length}
          detail={t(
            "overview.dishesTracked",
            "All the dishes on your menu are tracked here.",
          )}
          icon={Soup}
        />
        <MetricCard
          label={t("overview.dishCategories", "Dish Categories")}
          value={categories.length}
          detail={t(
            "overview.categoriesTracked",
            "The number of categories used to organize your dishes.",
          )}
          icon={Tags}
        />
        <MetricCard
          label={t("overview.menuViews", "Menu views")}
          value={menuViews.toLocaleString()}
          detail={`${dishClicks.toLocaleString()} ${t(
            "overview.dishClicks",
            "dish clicks tracked so far.",
          )}`}
          icon={Eye}
        />
      </div>

      <div className="grid gap-6 lg:grid-cols-[1.08fr_0.92fr]">
        {/* Restaurant overview */}
        <Panel className="overflow-hidden">
          <MenuHeroPreview
            restaurant={restaurant}
            compact
            showMenuStub={false}
            className="rounded-none border-0 shadow-none"
          />
          <div className="p-5">
            <p className="text-sm font-bold uppercase text-brand-navy">
              {t("overview.previewUrl", "Your restaurant preview URL")}
            </p>
            <p className="mt-1 text-sm text-brand-charcoal/60">
              {t(
                "overview.previewUrlDescription",
                "Share this URL with your customers to access your menu and dishes.",
              )}
            </p>
            <h2 className="mt-2 text-1xl font-semibold text-brand-charcoal">
              https://FlavourOS.com/menu/{restaurant.slug}
            </h2>
            <p className="mt-3 text-sm leading-6 text-brand-charcoal/70">
              {t(
                "overview.previewDetail",
                "Customers can scan your menu, explore dishes, and discover what your restaurant has to offer in an interactive way.",
              )}
            </p>
          </div>
        </Panel>
        {/* Recent Activity */}
        <Panel className="p-5">
          <div className="flex items-center justify-between gap-4">
            <div>
              <h2 className="text-lg font-semibold text-brand-charcoal">
                {t("activity.title", "Recent activity")}
              </h2>
              <p className="mt-1 text-sm text-brand-charcoal/60">
                {t(
                  "activity.description",
                  "A running timeline of menu views, dish taps, category jumps, QR downloads, and location opt-ins.",
                )}
              </p>
            </div>
            <Badge>
              {analytics.length} {t("activity.events", "events")}
            </Badge>
          </div>
          <div className="mt-5 max-h-[32rem] overflow-y-auto pr-2">
            <RecentActivity
              analytics={analytics}
              categories={categories}
              dishes={dishes}
            />
          </div>
        </Panel>


      </div>
    </div>
  );
}
