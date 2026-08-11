"use client";

import { useAuth } from "@/components/auth/auth-provider";
import { useDashboardData } from "@/components/dashboard/dashboard-data-provider";
import {
  type PlatformLocale,
  useLocale,
} from "@/components/i18n/locale-provider";
import {
  DashboardError,
  DashboardLoading,
  EmptyRestaurantState,
} from "@/components/dashboard/dashboard-state";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { PageHeader, Panel } from "@/components/ui/section";
import {
  PLAN_DETAILS,
  PLAN_ORDER,
  SELF_SERVE_PLAN_ORDER,
  canManageBilling,
} from "@/lib/plans";
import { translatePlanText } from "@/lib/plan-localization";
import { cn } from "@/lib/utils";
import { SubscriptionRecord, SubscriptionTier } from "@/types";
import {
  ArrowUpRight,
  ChevronDown,
  Loader2,
  MinusCircle,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { useSearchParams } from "next/navigation";
import { Suspense, useCallback, useEffect, useState } from "react";

function formatPlanPrice(plan: SubscriptionTier, locale: PlatformLocale) {
  const details = PLAN_DETAILS[plan];

  if (details.priceLabel) {
    return translatePlanText(details.priceLabel, locale);
  }

  return `$${details.price}/${locale === "es" ? "mes" : "month"}`;
}

function formatPlanPriceParts(plan: SubscriptionTier, locale: PlatformLocale) {
  const details = PLAN_DETAILS[plan];

  if (details.priceLabel) {
    return { price: translatePlanText(details.priceLabel, locale), suffix: "" };
  }

  return {
    price: `$${details.price}`,
    suffix: locale === "es" ? "al mes" : "per month",
  };
}

function formatLimit(
  value: number | null | undefined,
  singular: string,
  locale: PlatformLocale,
) {
  const plural =
    locale === "es"
      ? singular === "categoría"
        ? "categorías"
        : singular === "restaurante"
          ? "restaurantes"
          : singular === "plato"
            ? "platos"
            : "usuarios del equipo"
      : singular.endsWith("y")
        ? `${singular.slice(0, -1)}ies`
        : `${singular}s`;

  if (value === null || value === undefined || !Number.isFinite(value)) {
    return locale === "es" ? `${plural}: ilimitado` : `Unlimited ${plural}`;
  }

  return `${value.toLocaleString()} ${value === 1 ? singular : plural}`;
}

function formatStorage(bytes: number | null | undefined, locale: PlatformLocale) {
  if (bytes === null || bytes === undefined || !Number.isFinite(bytes)) {
    return locale === "es" ? "Almacenamiento ilimitado" : "Unlimited storage";
  }

  const gb = bytes / (1024 * 1024 * 1024);

  return `${Number.isInteger(gb) ? gb : gb.toFixed(1)} GB ${
    locale === "es" ? "de almacenamiento" : "storage"
  }`;
}

export default function BillingPage() {
  return (
    <Suspense fallback={<DashboardLoading />}>
      <BillingContent />
    </Suspense>
  );
}

function BillingContent() {
  const { locale, t } = useLocale();
  const searchParams = useSearchParams();
  const { user } = useAuth();
  const { restaurant, subscription, userProfile, loading, error } =
    useDashboardData();
  const [pendingPlan, setPendingPlan] = useState<SubscriptionTier | "portal" | null>(
    null,
  );
  const [billingError, setBillingError] = useState<string | null>(null);
  const [billingNotice, setBillingNotice] = useState<string | null>(null);
  const [syncedSubscription, setSyncedSubscription] =
    useState<SubscriptionRecord | null>(null);
  const [syncedPlan, setSyncedPlan] = useState<SubscriptionTier | null>(null);
  const [checkingStripe, setCheckingStripe] = useState(false);
  const [expandedPlan, setExpandedPlan] = useState<SubscriptionTier | null>(null);

  const getAuthHeader = useCallback(async () => {
    if (!user) {
      throw new Error("Sign in before managing billing.");
    }

    return `Bearer ${await user.getIdToken()}`;
  }, [user]);

  useEffect(() => {
    if (!user || loading) {
      return;
    }

    let cancelled = false;

    async function syncCurrentSubscription() {
      queueMicrotask(() => setCheckingStripe(true));

      try {
        const response = await fetch("/api/stripe/subscription", {
          headers: {
            Authorization: await getAuthHeader(),
          },
        });
        const payload = (await response.json()) as {
          subscription?: SubscriptionRecord | null;
          plan?: SubscriptionTier;
          error?: string;
        };

        if (!response.ok) {
          throw new Error(payload.error || "Could not check Stripe subscription.");
        }

        if (!cancelled) {
          setSyncedSubscription(payload.subscription || null);
          setSyncedPlan(payload.plan || null);
        }
      } catch (caught) {
        if (!cancelled) {
          setBillingError(
            caught instanceof Error
              ? caught.message
              : "Could not check Stripe subscription.",
          );
        }
      } finally {
        if (!cancelled) {
          setCheckingStripe(false);
        }
      }
    }

    void syncCurrentSubscription();

    return () => {
      cancelled = true;
    };
  }, [getAuthHeader, loading, user]);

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
        message={t(
          "billing.permissionDenied",
          "You do not have permission to manage billing.",
        )}
      />
    );
  }

  const currentSubscription = syncedSubscription || subscription;
  const activePlan =
    syncedPlan ||
    currentSubscription?.plan ||
    userProfile?.plan ||
    restaurant.plan ||
    SubscriptionTier.Starter;
  const activePlanIndex = PLAN_ORDER.indexOf(activePlan);
  const activeDetails = PLAN_DETAILS[activePlan];
  const activePermissions = activeDetails.permissions;
  const openPlan = expandedPlan || activePlan;
  const checkout = searchParams.get("checkout");

  async function startCheckout(plan: SubscriptionTier) {
    setBillingError(null);
    setBillingNotice(null);
    setPendingPlan(plan);

    try {
      const response = await fetch("/api/stripe/checkout", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: await getAuthHeader(),
        },
        body: JSON.stringify({ plan }),
      });
      const payload = (await response.json()) as { url?: string; error?: string };

      if (!response.ok || !payload.url) {
        throw new Error(payload.error || "Stripe Checkout could not be created.");
      }

      window.location.assign(payload.url);
    } catch (caught) {
      setBillingError(
        caught instanceof Error ? caught.message : "Stripe Checkout failed.",
      );
      setPendingPlan(null);
    }
  }

  async function openPortal() {
    setBillingError(null);
    setBillingNotice(null);
    setPendingPlan("portal");

    try {
      const response = await fetch("/api/stripe/portal", {
        method: "POST",
        headers: {
          Authorization: await getAuthHeader(),
        },
      });
      const payload = (await response.json()) as { url?: string; error?: string };

      if (!response.ok || !payload.url) {
        throw new Error(payload.error || "Stripe Portal could not be created.");
      }

      window.location.assign(payload.url);
    } catch (caught) {
      setBillingError(
        caught instanceof Error ? caught.message : "Stripe Portal failed.",
      );
      setPendingPlan(null);
    }
  }

  async function changeSubscriptionPlan(plan: SubscriptionTier) {
    setBillingError(null);
    setBillingNotice(null);
    setPendingPlan(plan);

    try {
      const response = await fetch("/api/stripe/subscription", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: await getAuthHeader(),
        },
        body: JSON.stringify({ plan, locale }),
      });
      const payload = (await response.json()) as {
        url?: string;
        error?: string;
      };

      if (!response.ok || !payload.url) {
        throw new Error(payload.error || "Stripe subscription could not be updated.");
      }

      window.location.assign(payload.url);
    } catch (caught) {
      setBillingError(
        caught instanceof Error
          ? caught.message
          : "Stripe subscription update failed.",
      );
    } finally {
      setPendingPlan(null);
    }
  }

  function handlePlanAction(plan: SubscriptionTier) {
    if (activePlan === plan) {
      return;
    }

    if (currentSubscription) {
      void changeSubscriptionPlan(plan);
      return;
    }

    void startCheckout(plan);
  }

  return (
    <div className="grid gap-8">
      <PageHeader
        eyebrow="Billing"
        title="My subscription"
        description="Unlock the tools that turn more guests into regulars, from premium menus to featured dishes, photos & videos, and ordering-ready growth."
        action={
          <Badge>
            {t("billing.currentPlan", "Current plan")} ·{" "}
            {translatePlanText(activePlan, locale)}
          </Badge>
        }
      />

      {checkout ? (
        <div className="rounded-lg border border-brand-mint bg-brand-mint/25 px-4 py-3 text-sm font-semibold text-brand-navy">
          {t("billing.checkoutStatus", "Checkout status:")} {checkout}.{" "}
          {t(
            "billing.webhookDelay",
            "Stripe webhook updates may take a few seconds to appear.",
          )}
        </div>
      ) : null}

      {billingError ? (
        <DashboardError message={billingError} />
      ) : null}

      {billingNotice ? (
        <div className="rounded-lg border border-brand-mint bg-brand-mint/25 px-4 py-3 text-sm font-semibold text-brand-navy">
          {billingNotice}
        </div>
      ) : null}

      {checkingStripe ? (
        <div className="flex items-center gap-2 rounded-lg border border-brand-mint bg-brand-mint/25 px-4 py-3 text-sm font-semibold text-brand-navy">
          <Loader2 className="size-4 animate-spin" />
          {t("billing.checking", "Checking your Stripe subscription...")}
        </div>
      ) : null}

      <Panel className="overflow-hidden">
        <div className="grid lg:grid-cols-[1.4fr_repeat(3,0.75fr)]">
          <div className="border-b border-brand-charcoal/10 p-5 lg:border-b-0 lg:border-r">
            <div className="flex flex-wrap items-center gap-2">
              <Badge className="bg-brand-mint/45 text-brand-navy">
                {t("billing.activeWorkspace", "Active workspace")}
              </Badge>
              {currentSubscription ? (
                <Badge>{currentSubscription.status}</Badge>
              ) : (
                <Badge>{t("billing.setupPending", "Setup pending")}</Badge>
              )}
            </div>
            <h2 className="mt-4 text-3xl font-semibold text-brand-charcoal">
              {translatePlanText(activeDetails.name, locale)}
            </h2>
            <p className="mt-2 max-w-2xl text-sm leading-6 text-brand-charcoal/70">
              {translatePlanText(activeDetails.headline, locale)}
            </p>
          </div>

          {[
            {
              label: t("billing.price", "Price"),
              value: formatPlanPrice(activePlan, locale),
            },
            {
              label: t("billing.workspaceLimit", "Workspace limit"),
              value: formatLimit(
                activePermissions.restaurants,
                t("billing.restaurant", "restaurant"),
                locale,
              ),
            },
            {
              label: t("billing.includedStorage", "Included storage"),
              value: formatStorage(activePermissions.storageBytes, locale),
            },
          ].map((item) => (
            <div
              key={item.label}
              className="border-b border-brand-charcoal/10 p-5 last:border-b-0 lg:border-b-0 lg:border-r lg:last:border-r-0"
            >
              <p className="text-xs font-bold uppercase text-brand-navy">
                {item.label}
              </p>
              <p className="mt-3 text-xl font-semibold text-brand-charcoal">
                {item.value}
              </p>
            </div>
          ))}
        </div>
      </Panel>

      <div className="grid gap-3">
        {SELF_SERVE_PLAN_ORDER.map((plan) => {
          const details = PLAN_DETAILS[plan];
          const active = activePlan === plan;
          const pending = pendingPlan === plan;
          const expanded = openPlan === plan;
          const planIndex = PLAN_ORDER.indexOf(plan);
          const priceParts = formatPlanPriceParts(plan, locale);
          const actionLabel =
            activePlanIndex === -1 || planIndex > activePlanIndex
              ? t("billing.upgrade", "Upgrade")
              : t("billing.downgrade", "Downgrade");

          return (
            <Panel
              key={plan}
              className={cn(
                "overflow-hidden transition",
                expanded ? "border-brand-navy/25 shadow-md" : null,
                active ? "bg-brand-mint/10" : null,
              )}
            >
              <button
                type="button"
                className="grid w-full gap-3 p-4 text-left transition hover:bg-brand-cream/45 lg:grid-cols-[1.1fr_0.42fr_1fr_auto] lg:items-center"
                aria-expanded={expanded}
                onClick={() => setExpandedPlan(expanded ? null : plan)}
              >
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-xl font-semibold text-brand-charcoal">
                      {translatePlanText(details.name, locale)}
                    </h2>
                    {active ? (
                      <Badge className="bg-brand-mint/50 text-brand-navy">
                        {t("billing.currentPlan", "Current plan")}
                      </Badge>
                    ) : null}
                  </div>
                  <p className="mt-1 text-sm leading-5 text-brand-charcoal/70">
                    {translatePlanText(details.headline, locale)}
                  </p>
                </div>

                <div>
                  <p className="text-xs font-bold uppercase text-brand-navy/70">
                    {t("billing.price", "Price")}
                  </p>
                  <div className="mt-1 flex flex-wrap items-baseline gap-x-2 gap-y-1">
                    <p className="text-2xl font-semibold tracking-tight text-brand-charcoal">
                      {priceParts.price}
                    </p>
                    {priceParts.suffix ? (
                      <p className="text-xs font-semibold text-brand-charcoal/55">
                        {priceParts.suffix}
                      </p>
                    ) : null}
                  </div>
                </div>

                <p className="text-sm leading-5 text-brand-charcoal/65">
                  {details.features
                    .slice(0, 3)
                    .map((feature) => translatePlanText(feature, locale))
                    .join(" · ")}
                </p>

                <ChevronDown
                  className={cn(
                    "size-5 justify-self-start text-brand-navy transition lg:justify-self-end",
                    expanded ? "rotate-180" : null,
                  )}
                />
              </button>

              {expanded ? (
                <div className="border-t border-brand-charcoal/10 bg-white p-4">
                  <div className="grid gap-4 lg:grid-cols-[1fr_auto] lg:items-start">
                    <div>
                      <p className="text-xs font-bold uppercase text-brand-navy">
                        {t("billing.bestFor", "Best for")}
                      </p>
                      <div className="mt-3 flex flex-wrap gap-2">
                        {details.perfectFor.map((item) => (
                          <Badge key={item} className="bg-brand-cream">
                            {translatePlanText(item, locale)}
                          </Badge>
                        ))}
                      </div>
                    </div>

                    <Button
                      type="button"
                      variant={active ? "secondary" : "primary"}
                      disabled={Boolean(pendingPlan) || active}
                      onClick={() => handlePlanAction(plan)}
                    >
                      {pending ? (
                        <Loader2 className="size-4 animate-spin" />
                      ) : null}
                      {active
                        ? t("billing.currentPlan", "Current plan")
                        : actionLabel}
                      {!active ? <ArrowUpRight className="size-4" /> : null}
                    </Button>
                  </div>

                  <div className="mt-5 grid gap-4 xl:grid-cols-[1.4fr_0.8fr]">
                    <div>
                      <p className="text-xs font-bold uppercase text-brand-navy">
                        {t("billing.includedFeatures", "Included features")}
                      </p>
                      <ul className="mt-3 grid gap-x-4 gap-y-2 text-xs leading-5 text-brand-charcoal/80 sm:grid-cols-2 lg:grid-cols-3">
                        {details.features.map((feature) => (
                          <li key={feature} className="flex items-start gap-2">
                            <ShieldCheck className="mt-0.5 size-3.5 shrink-0 text-brand-navy" />
                            <span>{translatePlanText(feature, locale)}</span>
                          </li>
                        ))}
                      </ul>
                    </div>

                    <div className="grid gap-3">
                      <div className="rounded-lg border border-brand-charcoal/10 bg-brand-cream/60 p-3">
                        <p className="text-xs font-bold uppercase text-brand-navy">
                          {t("billing.limits", "Limits")}
                        </p>
                        <dl className="mt-3 grid gap-1.5 text-xs text-brand-charcoal/75">
                          {[
                            [
                              t("billing.restaurants", "Restaurants"),
                              formatLimit(
                                details.permissions.restaurants,
                                t("billing.restaurant", "restaurant"),
                                locale,
                              ),
                            ],
                            [
                              t("billing.staffUsers", "Staff users"),
                              formatLimit(
                                details.permissions.staffUserLimit,
                                t("billing.staffUser", "staff user"),
                                locale,
                              ),
                            ],
                            [
                              t("billing.dishes", "Dishes"),
                              formatLimit(
                                details.permissions.dishLimit,
                                t("billing.dish", "dish"),
                                locale,
                              ),
                            ],
                            [
                              t("billing.categories", "Categories"),
                              formatLimit(
                                details.permissions.categoryLimit,
                                t("billing.category", "category"),
                                locale,
                              ),
                            ],
                            [
                              t("billing.storage", "Storage"),
                              formatStorage(
                                details.permissions.storageBytes,
                                locale,
                              ),
                            ],
                          ].map(([label, value]) => (
                            <div
                              key={label}
                              className="flex items-center justify-between gap-4"
                            >
                              <dt>{label}</dt>
                              <dd className="text-right font-semibold text-brand-charcoal">
                                {value}
                              </dd>
                            </div>
                          ))}
                        </dl>
                      </div>

                      {details.restrictions.length ? (
                        <div className="rounded-lg border border-brand-charcoal/10 p-3">
                          <p className="text-xs font-bold uppercase text-brand-navy">
                            {t("billing.notIncluded", "Not included")}
                          </p>
                          <ul className="mt-3 grid gap-1.5 text-xs text-brand-charcoal/65">
                            {details.restrictions.map((feature) => (
                              <li key={feature} className="flex items-center gap-2">
                                <MinusCircle className="size-3.5 shrink-0" />
                                {translatePlanText(feature, locale)}
                              </li>
                            ))}
                          </ul>
                        </div>
                      ) : null}

                      {details.futureFlags.length ? (
                        <div className="rounded-lg border border-brand-charcoal/10 p-3">
                          <p className="text-xs font-bold uppercase text-brand-navy">
                            {t("billing.roadmap", "Roadmap flags")}
                          </p>
                          <ul className="mt-3 grid gap-1.5 text-xs text-brand-charcoal/65">
                            {details.futureFlags.map((feature) => (
                              <li key={feature} className="flex items-center gap-2">
                                <Sparkles className="size-3.5 shrink-0 text-brand-navy" />
                                {translatePlanText(feature, locale)}
                              </li>
                            ))}
                          </ul>
                        </div>
                      ) : null}
                    </div>
                  </div>
                </div>
              ) : null}
            </Panel>
          );
        })}
      </div>

      <Panel className="p-5">
        <div className="grid gap-5 lg:grid-cols-[1fr_auto] lg:items-end">
          <div>
            <h2 className="text-lg font-semibold text-brand-charcoal">
              {t("billing.manageTitle", "Manage My Subscription")}
            </h2>
            {currentSubscription ? (
              <p className="mt-3 text-sm font-semibold text-brand-charcoal/80">
                {t("billing.subscription", "Stripe subscription:")}{" "}
                {translatePlanText(currentSubscription.plan, locale)} ·{" "}
                {currentSubscription.status}
              </p>
            ) : (
              <p className="mt-3 text-sm font-semibold text-brand-charcoal/60">
                {checkingStripe
                  ? t(
                      "billing.looking",
                      "Looking for your latest Stripe subscription...",
                    )
                  : t(
                      "billing.none",
                      "No paid Stripe subscription has been found for this account yet.",
                    )}
              </p>
            )}
            <p className="mt-2 max-w-2xl text-sm leading-6 text-brand-charcoal/70">
              {t(
                "billing.portalDetail",
                "Access your Stripe Customer Portal to manage your payment methods, invoices, and even cancellations.",
              )}
            </p>

          </div>
          <Button
            type="button"
            variant="secondary"
            disabled={Boolean(pendingPlan)}
            onClick={openPortal}
          >
            {pendingPlan === "portal" ? (
              <Loader2 className="size-4 animate-spin bg-brand-cream" />
            ) : null}
            {t("billing.manage", "Manage my subscription")}
          </Button>
        </div>
      </Panel>
    </div>
  );
}
