"use client";

import {
  BarChart3,
  Bell,
  BellRing,
  BriefcaseBusiness,
  Brush,
  ChefHat,
  ClipboardList,
  CreditCard,
  Home,
  LayoutDashboard,
  LogOut,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  QrCode,
  Soup,
  Store,
  Tags,
  TicketPercent,
  Users,
  Wallet,
  X,
} from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/components/auth/auth-provider";
import { useDashboardData } from "@/components/dashboard/dashboard-data-provider";
import {
  DashboardHeaderProvider,
  type DashboardHeaderDetails,
} from "@/components/dashboard/dashboard-header-context";
import { RecentActivity } from "@/components/dashboard/recent-activity";
import { LanguageToggle } from "@/components/i18n/language-toggle";
import { useLocale } from "@/components/i18n/locale-provider";
import {
  canManageBilling,
  canManageBranding,
  canManageDelegates,
  canManageMenu,
  canManageMultipleRestaurants,
  canManageOrders,
  canManageRestaurant,
  canViewAnalytics,
  canViewRevenue,
} from "@/lib/plans";
import { hasDashboardAccess } from "@/lib/subscription-access";
import { cn } from "@/lib/utils";
import { SubscriptionTier, UserProfile } from "@/types";

const navigation = [
  {
    title: null,
    items: [{ href: "/dashboard/overview", label: "Overview", icon: LayoutDashboard }],
  },
  {
    title: "Partner",
    items: [
      { href: "/dashboard/agency", label: "Agency", icon: BriefcaseBusiness },
    ],
  },
  {
    title: "My restaurant",
    items: [
      {
        href: "/dashboard/restaurant",
        label: "Restaurant Profile and QR",
        icon: Store,
      },
      { href: "/dashboard/branding", label: "Branding", icon: Brush },
      { href: "/dashboard/analytics", label: "Analytics", icon: BarChart3 },
      { href: "/dashboard/operations", label: "Operations", icon: ClipboardList },
      { href: "/dashboard/payments", label: "Payments", icon: Wallet },
      { href: "/dashboard/delegates", label: "Delegates", icon: Users },
    ],
  },
  {
    title: "My menu",
    items: [
      { href: "/dashboard/categories", label: "Categories", icon: Tags },
      { href: "/dashboard/dishes", label: "Dishes", icon: Soup },
    ],
  },
  {
    title: null,
    items: [
      { href: "/dashboard/billing", label: "Billing", icon: CreditCard },
    ],
  },
];

const operationsNavigation = [
  { href: "/dashboard/operations#orders", label: "Orders & kitchen", icon: ChefHat },
  { href: "/dashboard/operations#waiter-requests", label: "Waiter requests", icon: BellRing },
  { href: "/dashboard/operations#table-qr", label: "Table QR codes", icon: QrCode },
  { href: "/dashboard/operations#customers", label: "Customers & loyalty", icon: Users },
  { href: "/dashboard/operations#promotions", label: "Promotions", icon: TicketPercent },
];

function canSeeDashboardItem({
  href,
  userProfile,
  activePlan,
}: {
  href: string;
  userProfile: UserProfile | null;
  activePlan: SubscriptionTier;
}) {
  if (href === "/dashboard/overview") {
    return true;
  }

  if (href === "/dashboard/agency") {
    return canManageMultipleRestaurants(activePlan, userProfile);
  }

  if (href === "/dashboard/restaurant") {
    return canManageRestaurant(userProfile);
  }

  if (href === "/dashboard/branding") {
    return canManageBranding(userProfile);
  }

  if (href === "/dashboard/analytics") {
    return canViewAnalytics(userProfile);
  }

  if (href === "/dashboard/operations") {
    return (
      canManageOrders(activePlan, userProfile) ||
      canViewRevenue(activePlan, userProfile)
    );
  }

  if (href === "/dashboard/payments") {
    return canManageBilling(userProfile);
  }

  if (href === "/dashboard/delegates") {
    return canManageDelegates(userProfile);
  }

  if (href === "/dashboard/categories" || href === "/dashboard/dishes") {
    return canManageMenu(userProfile);
  }

  if (href === "/dashboard/billing") {
    return canManageBilling(userProfile);
  }

  return true;
}

export function DashboardShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { t } = useLocale();
  const { firebaseReady, loading, user, signOutUser } = useAuth();
  const {
    loading: dataLoading,
    restaurant,
    restaurants,
    delegatedRestaurants,
    activeRestaurantId,
    activeDelegateAccess,
    isDelegateWorkspace,
    setActiveRestaurantId,
    analytics,
    categories,
    dishes,
    subscription,
    userProfile,
  } = useDashboardData();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [sidebarHovered, setSidebarHovered] = useState(false);
  const [activityPath, setActivityPath] = useState<string | null>(null);
  const activityRef = useRef<HTMLDivElement>(null);
  const activityOpen = activityPath === pathname;
  const localizedPageHeaders: Record<string, DashboardHeaderDetails> = {
    "/dashboard/agency": {
      eyebrow: t("dashboard.partner", "Partner"),
      title: t("header.agencyTitle", "Agency dashboard"),
      description: t(
        "header.agencyDescription",
        "Manage all of your client restaurants from one workspace.",
      ),
    },
    "/dashboard/restaurant": {
      eyebrow: t("dashboard.myRestaurant", "My Restaurant"),
      title: t("header.restaurantTitle", "Restaurant Profile and QR"),
      description: t(
        "header.restaurantDescription",
        "Manage your restaurant profile, public menu branding, links, and guest-facing QR codes.",
      ),
    },
    "/dashboard/branding": {
      eyebrow: t("dashboard.branding", "Branding"),
      title: t("header.brandingTitle", "Menu identity"),
      description: t(
        "header.brandingDescription",
        "Tune the brand colors, font, and menu presentation style before publishing.",
      ),
    },
    "/dashboard/analytics": {
      eyebrow: t("dashboard.analytics", "Analytics"),
      title: t("header.analyticsTitle", "Your Menu Website Intelligence"),
      description: t(
        "header.analyticsDescription",
        "See how customers explore your menu and which dishes earn attention.",
      ),
    },
    "/dashboard/operations": {
      eyebrow: t("header.myDashboard", "Live workspace"),
      title: t("dashboard.operations", "Operations"),
      description: t(
        "header.operationsDescription",
        "Run today’s orders, kitchen queue, and guest service from one screen.",
      ),
    },
    "/dashboard/payments": {
      eyebrow: t("dashboard.payments", "Payments"),
      title: t("header.paymentsTitle", "Payments and payouts"),
      description: t(
        "header.paymentsDescription",
        "Connect Stripe, enable online payments, and receive automatic payouts.",
      ),
    },
    "/dashboard/delegates": {
      eyebrow: t("dashboard.delegates", "Access"),
      title: t("header.delegateTitle", "Delegate access"),
      description: t(
        "header.delegateDescription",
        "Give agencies or operators scoped access to this restaurant.",
      ),
    },
    "/dashboard/categories": {
      eyebrow: t("dashboard.myMenu", "Menu"),
      title: t("dashboard.categories", "Categories"),
      description: t(
        "header.categoriesDescription",
        "Create, edit, hide, delete, and reorder menu sections.",
      ),
    },
    "/dashboard/dishes": {
      eyebrow: t("dashboard.myMenu", "Menu"),
      title: t("dashboard.dishes", "Dishes"),
      description: t(
        "header.dishesDescription",
        "Manage dish details, pricing, availability, media, and order.",
      ),
    },
    "/dashboard/billing": {
      eyebrow: t("dashboard.billing", "Billing"),
      title: t("header.subscriptionTitle", "My subscription"),
      description: t(
        "header.subscriptionDescription",
        "Manage your plan and unlock more tools for your restaurant.",
      ),
    },
  };
  const defaultHeader = localizedPageHeaders[pathname] || {
    eyebrow: t("header.myDashboard", "My Dashboard"),
    title: restaurant?.name || "Dashboard",
    description: t(
      "header.dashboardDescription",
      "Everything you need to keep your restaurant’s digital presence up to date.",
    ),
  };
  const [registeredHeader, setRegisteredHeader] = useState<{
    pathname: string;
    details: DashboardHeaderDetails;
  } | null>(null);
  const setHeaderDetails = useCallback(
    (details: DashboardHeaderDetails) => {
      setRegisteredHeader({ pathname, details });
    },
    [pathname],
  );
  const headerDetails =
    registeredHeader?.pathname === pathname
      ? {
          ...defaultHeader,
          action: registeredHeader.details.action,
        }
      : defaultHeader;
  const sidebarExpanded =
    mobileOpen || !sidebarCollapsed || sidebarHovered;
  const activePlan = isDelegateWorkspace
    ? restaurant?.subscriptionPlan ||
      restaurant?.plan ||
      SubscriptionTier.Starter
    : subscription?.plan ||
      restaurant?.subscriptionPlan ||
      restaurant?.plan ||
      userProfile?.plan ||
      SubscriptionTier.Starter;
  const showRestaurantSwitcher =
    restaurants.length > 1 &&
    (canManageMultipleRestaurants(activePlan, userProfile) ||
      delegatedRestaurants.length > 0);
  const hasWorkspaceAccess =
    hasDashboardAccess(subscription) || Boolean(activeDelegateAccess);
  const canUsePremiumOperations =
    canManageOrders(activePlan, userProfile) ||
    canViewRevenue(activePlan, userProfile);
  const visibleNavigation = navigation
    .map((group) => ({
      ...group,
      title:
        group.title === "Partner"
          ? t("dashboard.partner", group.title)
          : group.title === "My restaurant"
            ? t("dashboard.myRestaurant", group.title)
            : group.title === "My menu"
              ? t("dashboard.myMenu", group.title)
              : group.title,
      items: group.items.filter((item) =>
        canSeeDashboardItem({ href: item.href, userProfile, activePlan }),
      ).map((item) => ({
        ...item,
        label:
          item.href === "/dashboard/overview"
            ? t("dashboard.overview", item.label)
            : item.href === "/dashboard/agency"
              ? t("dashboard.agency", item.label)
              : item.href === "/dashboard/restaurant"
                ? t("dashboard.restaurantProfile", item.label)
                : item.href === "/dashboard/branding"
                  ? t("dashboard.branding", item.label)
                  : item.href === "/dashboard/analytics"
                    ? t("dashboard.analytics", item.label)
                    : item.href === "/dashboard/operations"
                      ? t("dashboard.operations", item.label)
                      : item.href === "/dashboard/payments"
                        ? t("dashboard.payments", item.label)
                        : item.href === "/dashboard/delegates"
                          ? t("dashboard.delegates", item.label)
                          : item.href === "/dashboard/categories"
                            ? t("dashboard.categories", item.label)
                            : item.href === "/dashboard/dishes"
                              ? t("dashboard.dishes", item.label)
                              : item.href === "/dashboard/billing"
                                ? t("dashboard.billing", item.label)
                                : item.label,
      })),
    }))
    .filter((group) => group.items.length > 0);
  const localizedOperationsNavigation = canUsePremiumOperations
    ? operationsNavigation.map((item) => ({
        ...item,
        label:
          item.href === "/dashboard/operations#orders"
            ? t("dashboard.ordersKitchen", item.label)
            : item.href === "/dashboard/operations#waiter-requests"
              ? t("dashboard.waiterRequests", item.label)
              : item.href === "/dashboard/operations#table-qr"
                ? t("dashboard.tableQr", item.label)
                : item.href === "/dashboard/operations#customers"
                  ? t("dashboard.customersLoyalty", item.label)
                  : t("dashboard.promotions", item.label),
      }))
    : [];

  useEffect(() => {
    if (firebaseReady && !loading && !user) {
      router.replace("/login");
    }
  }, [firebaseReady, loading, router, user]);

  useEffect(() => {
    if (
      firebaseReady &&
      !loading &&
      user &&
      !dataLoading &&
      !hasWorkspaceAccess
    ) {
      router.replace("/onboarding/plan");
    }
  }, [dataLoading, firebaseReady, hasWorkspaceAccess, loading, router, user]);

  useEffect(() => {
    if (!activityOpen) {
      return;
    }

    function closeActivity(event: PointerEvent) {
      if (
        activityRef.current &&
        !activityRef.current.contains(event.target as Node)
      ) {
        setActivityPath(null);
      }
    }

    function closeOnEscape(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setActivityPath(null);
      }
    }

    document.addEventListener("pointerdown", closeActivity);
    document.addEventListener("keydown", closeOnEscape);

    return () => {
      document.removeEventListener("pointerdown", closeActivity);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [activityOpen]);

  if (firebaseReady && (loading || (user && dataLoading))) {
    return (
      <div className="grid min-h-screen place-items-center bg-brand-cream text-sm font-semibold text-brand-charcoal/70">
        {t("dashboard.loading", "Loading workspace...")}
      </div>
    );
  }

  if (
    firebaseReady &&
    user &&
    !dataLoading &&
    !hasWorkspaceAccess
  ) {
    return (
      <div className="grid min-h-screen place-items-center bg-brand-cream text-sm font-semibold text-brand-charcoal/70">
        {t(
          "dashboard.redirecting",
          "Redirecting to subscription setup...",
        )}
      </div>
    );
  }

  const sidebar = (
    <aside
      className={cn(
        "flex h-full flex-col overflow-hidden border-r border-white/10 bg-brand-navy text-white shadow-xl transition-[width] duration-200",
        sidebarExpanded ? "w-72" : "w-20",
      )}
      onMouseEnter={() => {
        if (sidebarCollapsed) {
          setSidebarHovered(true);
        }
      }}
      onMouseLeave={() => setSidebarHovered(false)}
    >
      <div
        className={cn(
          "relative shrink-0 overflow-hidden border-b border-white/10 transition-[height] duration-200",
          sidebarExpanded ? "h-[8.4rem]" : "h-24",
        )}
      >
        <Link
          className="absolute inset-0 block"
          href="/dashboard/overview"
          onClick={() => setMobileOpen(false)}
          aria-label={t("dashboard.overviewAria", "Dashboard overview")}
        >
          <img
            alt="FlavourOS"
            className={cn(
              "h-full w-full",
              sidebarExpanded ? "object-cover" : "bg-brand-cream p-2 object-contain",
            )}
            src={sidebarExpanded ? "/og-image.png" : "/Icon.png"}
          />
          {sidebarExpanded ? (
            <span className="absolute inset-0 bg-brand-navy/20" />
          ) : null}
        </Link>
        <button
          className={cn(
            "absolute bottom-3 hidden size-9 place-items-center rounded-lg border border-white/15 bg-brand-navy/80 text-white shadow-sm backdrop-blur transition hover:bg-brand-charcoal lg:grid",
            sidebarExpanded ? "right-3" : "left-1/2 -translate-x-1/2",
          )}
          onClick={() => {
            setSidebarCollapsed((current) => !current);
            setSidebarHovered(false);
          }}
          type="button"
          aria-label={
            sidebarCollapsed
              ? t("dashboard.expandNavigation", "Expand navigation")
              : t("dashboard.collapseNavigation", "Collapse navigation")
          }
          title={
            sidebarCollapsed
              ? t("dashboard.expandNavigation", "Expand navigation")
              : t("dashboard.collapseNavigation", "Collapse navigation")
          }
        >
          {sidebarCollapsed ? (
            <PanelLeftOpen className="size-4" />
          ) : (
            <PanelLeftClose className="size-4" />
          )}
        </button>
        <button
          className="absolute right-4 top-4 rounded-lg bg-brand-navy/35 p-2 text-white/82 backdrop-blur hover:bg-brand-navy/55 lg:hidden"
          onClick={() => setMobileOpen(false)}
          type="button"
          aria-label={t("dashboard.closeNavigation", "Close navigation")}
        >
          <X className="size-5" />
        </button>
      </div>

      <nav
        className={cn(
          "min-h-0 flex-1 space-y-5 overflow-y-auto py-5",
          sidebarExpanded ? "px-3" : "px-2",
        )}
      >
        {visibleNavigation.map((group, groupIndex) => (
          <div
            key={group.title || `nav-group-${groupIndex}`}
            className={cn(groupIndex > 0 && !group.title ? "border-t border-white/10 pt-5" : "")}
          >
            {group.title && sidebarExpanded ? (
              <p className="mb-2 px-3 text-[11px] font-bold uppercase text-brand-mint/80">
                {group.title}
              </p>
            ) : null}
            <div className="space-y-1">
              {group.items.map((item) => {
                const active = pathname === item.href;
                const Icon = item.icon;

                return (
                  <div key={item.href}>
                  <Link
                    href={item.href}
                    onClick={() => setMobileOpen(false)}
                    className={cn(
                      "flex min-h-11 items-center gap-3 rounded-lg px-3 py-2 text-sm font-semibold transition",
                      !sidebarExpanded && "justify-center px-0",
                      active
                        ? "bg-brand-mint text-brand-navy shadow-sm"
                        : "text-white/72 hover:bg-white/10 hover:text-white",
                    )}
                  >
                    <Icon className="size-4 shrink-0" />
                    {sidebarExpanded ? item.label : null}
                  </Link>
                  {item.href === "/dashboard/operations" &&
                  active &&
                  sidebarExpanded ? (
                    <div className="ml-5 mt-1 space-y-0.5 border-l border-white/15 pl-3">
                      {localizedOperationsNavigation.map((subItem) => {
                        const SubIcon = subItem.icon;

                        return (
                          <Link
                            key={subItem.href}
                            href={subItem.href}
                            onClick={() => setMobileOpen(false)}
                            className="flex min-h-9 items-center gap-2 rounded-md px-2 py-1.5 text-xs font-semibold text-white/65 transition hover:bg-white/10 hover:text-white"
                          >
                            <SubIcon className="size-3.5" />
                            {subItem.label}
                          </Link>
                        );
                      })}
                    </div>
                  ) : null}
                  </div>
                );
              })}
            </div>
          </div>
        ))}
      </nav>

      <div
        className={cn(
          "shrink-0 border-t border-white/10",
          sidebarExpanded ? "p-4" : "p-2",
        )}
      >
        {sidebarExpanded ? (
          <LanguageToggle inverted className="mb-3 w-full md:hidden" />
        ) : null}
        {sidebarExpanded ? (
        <div className="mb-4 rounded-lg border border-white/10 bg-white/[0.07] p-3">
          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="text-sm font-semibold">
                {user?.displayName || "Demo owner"}
              </p>
              <p className="mt-1 max-w-44 truncate text-xs text-white/55">
                {user?.email || "demo@flavouros.local"}
              </p>
            </div>
            {!firebaseReady ? (
              <Badge className="border-brand-mint bg-brand-mint/25 text-brand-navy">
                {t("common.demo", "Demo")}
              </Badge>
            ) : null}
          </div>
        </div>
        ) : null}
        <Link
          className={cn(
            "mb-2 flex h-11 items-center gap-3 rounded-lg px-3 text-sm font-semibold text-white/72 transition hover:bg-white/10 hover:text-white",
            !sidebarExpanded && "justify-center px-0",
          )}
          href="/"
          onClick={() => setMobileOpen(false)}
        >
          <Home className="size-4" />
          {sidebarExpanded ? t("dashboard.home", "Home") : null}
        </Link>
        <Button
          className={cn(
            "w-full",
            sidebarExpanded ? "justify-start" : "justify-center px-0",
          )}
          variant="dark"
          onClick={async () => {
            await signOutUser();
            router.push("/login");
          }}
        >
          <LogOut className="size-4" />
          {sidebarExpanded ? t("dashboard.signOut", "Sign out") : null}
        </Button>
      </div>
    </aside>
  );

  return (
    <DashboardHeaderProvider setHeader={setHeaderDetails}>
    <div className="min-h-screen bg-[linear-gradient(180deg,var(--brand-cream)_0%,#ffffff_56%,rgba(161,255,189,0.18)_100%)] text-brand-charcoal">
      <div
        className={cn(
          "fixed inset-y-0 left-0 z-30 hidden transition-[width] duration-200 lg:block",
          sidebarCollapsed ? "w-20" : "w-72",
        )}
      >
        {sidebar}
      </div>
      {mobileOpen ? (
        <div className="fixed inset-0 z-50 lg:hidden">
          <button
            className="absolute inset-0 bg-brand-charcoal/60"
            type="button"
            aria-label={t(
              "dashboard.closeOverlay",
              "Close navigation overlay",
            )}
            onClick={() => setMobileOpen(false)}
          />
          <div className="relative h-full">{sidebar}</div>
        </div>
      ) : null}

      <div
        className={cn(
          "transition-[padding] duration-200",
          sidebarCollapsed ? "lg:pl-20" : "lg:pl-72",
        )}
      >
        <header className="sticky top-0 z-20 flex min-h-[6.5rem] items-center justify-between gap-4 border-b border-brand-charcoal/10 bg-white/90 px-4 py-3 backdrop-blur-xl sm:px-6">
          <div className="flex min-w-0 flex-1 items-center gap-3">
            <button
              className="rounded-lg border border-brand-charcoal/10 bg-white p-2 shadow-sm lg:hidden"
              onClick={() => setMobileOpen(true)}
              type="button"
              aria-label={t("dashboard.openNavigation", "Open navigation")}
            >
              <Menu className="size-5" />
            </button>
            <div className="min-w-0 flex-1">
              {headerDetails.eyebrow ? (
                <p className="text-[10px] font-bold uppercase tracking-wide text-brand-navy/70">
                  {headerDetails.eyebrow}
                </p>
              ) : null}
              <h1 className="truncate text-xl text-brand-navy sm:text-2xl">
                {headerDetails.title}
              </h1>
              {headerDetails.description ? (
                <p className="mt-0.5 line-clamp-2 max-w-2xl text-xs leading-5 text-brand-charcoal/60">
                  {headerDetails.description}
                </p>
              ) : null}
            </div>
            {showRestaurantSwitcher ? (
              <label className="hidden shrink-0 items-center gap-2 text-sm font-semibold text-brand-charcoal/70 xl:flex">
                {t("dashboard.restaurant", "Restaurant")}
                <select
                  className="h-10 rounded-lg border border-brand-charcoal/10 bg-white px-3 text-sm font-semibold text-brand-navy shadow-sm outline-none focus:border-brand-navy focus:ring-4 focus:ring-brand-mint/35"
                  value={activeRestaurantId || restaurant?.id || ""}
                  onChange={(event) => setActiveRestaurantId(event.target.value)}
                >
                  {restaurants.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.name}
                    </option>
                  ))}
                </select>
              </label>
            ) : null}
          </div>
          <div className="flex shrink-0 items-center gap-2">
            {headerDetails.action ? (
              <div className="hidden xl:block">{headerDetails.action}</div>
            ) : null}
            <LanguageToggle compact className="hidden md:inline-grid" />
            <Link
              className="inline-flex h-10 items-center gap-2 rounded-lg border border-brand-charcoal/10 bg-white px-3 text-sm font-semibold text-brand-navy shadow-sm hover:bg-brand-cream"
              href={restaurant ? `/menu/${restaurant.slug}` : "/dashboard/restaurant"}
              target="_blank"
            >
              <QrCode className="size-4" />
              <span className="hidden sm:inline">
                {t("dashboard.previewMenu", "Preview my Menu")}
              </span>
            </Link>
            <div className="relative" ref={activityRef}>
              <button
                className={cn(
                  "relative grid size-10 place-items-center rounded-lg border border-brand-charcoal/10 bg-white text-brand-charcoal shadow-sm hover:bg-brand-cream",
                  activityOpen && "border-brand-navy bg-brand-cream text-brand-navy",
                )}
                type="button"
                aria-label={t("activity.title", "Recent activity")}
                aria-expanded={activityOpen}
                onClick={() =>
                  setActivityPath((current) =>
                    current === pathname ? null : pathname,
                  )
                }
              >
                <Bell className="size-4" />
                {analytics.length ? (
                  <span className="absolute right-1.5 top-1.5 size-2 rounded-full bg-brand-mint ring-2 ring-white" />
                ) : null}
              </button>
              {activityOpen ? (
                <section className="absolute right-0 top-[calc(100%+0.75rem)] w-[min(28rem,calc(100vw-2rem))] overflow-hidden rounded-xl border border-brand-charcoal/10 bg-white text-left shadow-2xl">
                  <div className="flex items-start justify-between gap-4 border-b border-brand-charcoal/10 p-4">
                    <div>
                      <h2 className="font-semibold text-brand-charcoal">
                        {t("activity.title", "Recent activity")}
                      </h2>
                      <p className="mt-1 text-xs text-brand-charcoal/60">
                        {t(
                          "activity.description",
                          "The latest interactions with your restaurant menu.",
                        )}
                      </p>
                    </div>
                    <Badge>
                      {analytics.length} {t("activity.events", "events")}
                    </Badge>
                  </div>
                  <div className="max-h-[min(32rem,70vh)] overflow-y-auto px-4">
                    <RecentActivity
                      analytics={analytics}
                      categories={categories}
                      dishes={dishes}
                    />
                  </div>
                </section>
              ) : null}
            </div>
          </div>
        </header>
        <main className="mx-auto w-full max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
          {children}
        </main>
      </div>
    </div>
    </DashboardHeaderProvider>
  );
}
