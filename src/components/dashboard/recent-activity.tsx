"use client";

import { Clock } from "lucide-react";
import {
  type PlatformLocale,
  type TranslationKey,
  useLocale,
} from "@/components/i18n/locale-provider";
import { cn } from "@/lib/utils";
import { AnalyticsEvent, Category, Dish, FirestoreDate } from "@/types";

function dateValue(value: FirestoreDate | undefined) {
  if (typeof value === "string") {
    return Date.parse(value);
  }

  if (value instanceof Date) {
    return value.getTime();
  }

  if (
    value &&
    typeof value === "object" &&
    "seconds" in value &&
    typeof value.seconds === "number"
  ) {
    return value.seconds * 1000;
  }

  return 0;
}

function formatEventTime(
  value: FirestoreDate | undefined,
  locale: PlatformLocale,
  justNow: string,
) {
  const timestamp = dateValue(value);

  if (!timestamp) {
    return justNow;
  }

  return new Intl.DateTimeFormat(locale === "es" ? "es" : "en", {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(new Date(timestamp));
}

function describeEvent({
  event,
  dishById,
  categoryById,
  t,
}: {
  event: AnalyticsEvent;
  dishById: Map<string, Dish>;
  categoryById: Map<string, Category>;
  t: (key: TranslationKey, fallback: string) => string;
}) {
  if (event.eventType === "dish_click") {
    const dish = event.dishId ? dishById.get(event.dishId) : null;

    return {
      title: dish
        ? `${t("activity.dishClick", "Dish click")}: ${dish.name}`
        : t("activity.dishClick", "Dish click"),
      detail: dish
        ? `${dish.name} ${t(
            "activity.dishClickDetail",
            "was opened from the public menu.",
          )}`
        : "A customer tapped a dish that is no longer in the dish library.",
    };
  }

  if (event.eventType === "category_click") {
    const category = event.categoryId ? categoryById.get(event.categoryId) : null;

    return {
      title: category
        ? `${t("activity.categoryOpened", "Category opened")}: ${category.name}`
        : t("activity.categoryOpened", "Category opened"),
      detail: category
        ? `${t(
            "activity.categoryOpenedDetail",
            "A customer opened the",
          )} ${category.name}.`
        : "A customer opened a category that is no longer in the menu order.",
    };
  }

  if (event.eventType === "menu_location") {
    const hasLocation =
      typeof event.latitude === "number" && typeof event.longitude === "number";

    return {
      title: t("activity.location", "Approximate location shared"),
      detail: hasLocation
        ? `${t(
            "activity.locationDetail",
            "A visitor allowed approximate location tracking.",
          )} (${event.latitude}, ${event.longitude})`
        : t(
            "activity.locationDetail",
            "A visitor allowed approximate location tracking from the menu.",
          ),
    };
  }

  if (event.eventType === "qr_download") {
    return {
      title: t("activity.qr", "QR code downloaded"),
      detail: t(
        "activity.qrDetail",
        "A dashboard user downloaded the menu QR code.",
      ),
    };
  }

  if (event.eventType === "subscription_started") {
    return {
      title: t("activity.subscriptionStarted", "Subscription started"),
      detail: t(
        "activity.subscriptionStartedDetail",
        "The restaurant subscription became active.",
      ),
    };
  }

  if (event.eventType === "subscription_changed") {
    return {
      title: t("activity.subscriptionChanged", "Subscription changed"),
      detail: t(
        "activity.subscriptionChangedDetail",
        "The restaurant plan was updated.",
      ),
    };
  }

  return {
    title: t("activity.menuViewed", "Menu viewed"),
    detail: t(
      "activity.menuViewedDetail",
      "A customer opened the public menu page.",
    ),
  };
}

export function RecentActivity({
  analytics,
  categories,
  dishes,
  className,
}: {
  analytics: AnalyticsEvent[];
  categories: Category[];
  dishes: Dish[];
  className?: string;
}) {
  const { locale, t } = useLocale();
  const dishById = new Map(dishes.map((dish) => [dish.id, dish]));
  const categoryById = new Map(
    categories.map((category) => [category.id, category]),
  );

  return (
    <div className={cn("divide-y divide-brand-charcoal/10", className)}>
      {analytics.length ? (
        analytics.map((event, index) => {
          const description = describeEvent({
            event,
            dishById,
            categoryById,
            t,
          });

          return (
            <div key={event.id} className="flex items-start gap-4 py-4">
              <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-brand-navy text-sm font-semibold text-white">
                {index + 1}
              </span>
              <div className="min-w-0">
                <p className="text-sm font-semibold text-brand-charcoal">
                  {description.title}
                </p>
                <p className="mt-1 text-sm leading-6 text-brand-charcoal/65">
                  {description.detail}
                </p>
                <p className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-brand-charcoal/45">
                  <Clock className="size-3.5" />
                  {formatEventTime(
                    event.timestamp,
                    locale,
                    t("activity.justNow", "Just now"),
                  )}
                </p>
              </div>
            </div>
          );
        })
      ) : (
        <p className="py-8 text-sm text-brand-charcoal/60">
          {t(
            "activity.empty",
            "You have not collected any analytics events yet. Activity will appear here as customers interact with your menu.",
          )}
        </p>
      )}
    </div>
  );
}
