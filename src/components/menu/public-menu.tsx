"use client";

import { SocialLinkIcon, type SocialLinkKind } from "@/components/menu/social-link-icon";
import { LanguageToggle } from "@/components/i18n/language-toggle";
import { useLocale } from "@/components/i18n/locale-provider";
import { TableOrderModal } from "@/components/menu/order/table-order-modal";
import { trackAnalyticsEvent } from "@/lib/analytics/track";
import { getMenuFontStack } from "@/lib/menu-branding";
import { getMenuThemeStyle, getRestaurantTheme } from "@/lib/menu-theme";
import {
  sanitizeRestaurantLinks,
  sanitizeRestaurantSocialLinks,
} from "@/lib/restaurant-links";
import { canUse } from "@/lib/plans";
import { cn, formatCurrency } from "@/lib/utils";
import { Category, Dish, Restaurant, ServiceRequestType } from "@/types";
import { AnimatePresence, motion } from "framer-motion";
import {
  ChevronLeft,
  ChevronRight,
  Bell,
  ExternalLink,
  ImageIcon,
  MapPin,
  Plus,
  Search,
  ShoppingBag,
  Sparkles,
  X,
} from "lucide-react";
import Image from "next/image";
import { useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";

type SocialAction = {
  id: string;
  label: string;
  url: string;
  kind: SocialLinkKind;
};

type CartItem = {
  dishId: string;
  quantity: number;
};

const serviceActions: Array<{
  type: ServiceRequestType;
  label: string;
}> = [
  { type: "waiter", label: "Call waiter" },
  { type: "water", label: "Water" },
  { type: "assistance", label: "Assistance" },
  { type: "check", label: "Check" },
];

function isDirectVideoUrl(url?: string) {
  if (!url) {
    return false;
  }

  try {
    const parsed = new URL(url);
    return /\.(mp4|webm|ogg|mov)$/i.test(parsed.pathname);
  } catch {
    return /\.(mp4|webm|ogg|mov)(\?|$)/i.test(url);
  }
}

function MenuLogo({
  restaurant,
  size = "hero",
}: {
  restaurant: Restaurant;
  size?: "hero" | "footer";
  minimal?: boolean;
}) {
  if (!restaurant.logo) {
    return null;
  }

  return (
    <span
      className={cn(
        "inline-flex w-fit max-w-full items-center justify-center",
        size === "hero" ? "mb-7 max-h-28 max-w-64" : "max-h-14 max-w-48",
      )}
    >
      <img
        alt={`${restaurant.name} logo`}
        className={cn(
          "h-auto w-auto object-contain",
          size === "hero" ? "max-h-28 max-w-64" : "max-h-14 max-w-48",
        )}
        src={restaurant.logo}
      />
    </span>
  );
}

function SocialActionLink({
  link,
  minimal,
  compact = false,
}: {
  link: SocialAction;
  minimal: boolean;
  compact?: boolean;
}) {
  const custom = link.kind === "custom";

  if (custom) {
    return (
      <motion.a
        key={link.id}
        aria-label={link.label}
        className={cn(
          "inline-flex max-w-full items-center gap-2 rounded-full border px-3 text-sm font-bold shadow-lg shadow-black/10 backdrop-blur transition",
          compact ? "h-10" : "h-12",
          minimal
            ? "border-brand-charcoal/10 bg-[var(--menu-container)] text-[var(--menu-title)] hover:border-[var(--menu-button)] hover:text-[var(--menu-button)]"
            : "border-white/25 bg-white/12 text-white hover:bg-white/22",
        )}
        href={link.url}
        rel="noreferrer"
        target="_blank"
        title={link.label}
        whileHover={{ y: -2, scale: 1.03 }}
        whileTap={{ scale: 0.98 }}
        transition={{ type: "spring", stiffness: 420, damping: 28 }}
      >
        <SocialLinkIcon
          kind={link.kind}
          className="size-4 shrink-0"
        />
        <span className={cn("min-w-0 truncate", compact ? "max-w-[9rem]" : "max-w-[11rem]")}>
          {link.label}
        </span>
      </motion.a>
    );
  }

  return (
    <motion.a
      key={link.id}
      aria-label={link.label}
      className={cn(
        "grid place-items-center rounded-full border transition",
        compact ? "size-10" : "size-12 shadow-lg shadow-black/10 backdrop-blur",
        minimal
          ? "border-brand-charcoal/10 bg-[var(--menu-container)] text-[var(--menu-title)] hover:border-[var(--menu-button)] hover:text-[var(--menu-button)]"
          : compact
            ? "border-white/20 bg-white/10 text-white hover:bg-white/18"
            : "border-white/25 bg-white/12 text-white hover:bg-white/22",
      )}
      href={link.url}
      rel="noreferrer"
      target="_blank"
      title={link.label}
      whileHover={{ y: -2, scale: 1.05 }}
      whileTap={{ scale: 0.96 }}
      transition={{ type: "spring", stiffness: 420, damping: 28 }}
    >
      <SocialLinkIcon
        kind={link.kind}
        className={cn(compact ? "size-4" : undefined, !minimal && "invert")}
      />
    </motion.a>
  );
}

function FloatingServiceButton({
  open,
  serviceBusy,
  serviceStatus,
  onOpenChange,
  onServiceRequest,
}: {
  open: boolean;
  serviceBusy: ServiceRequestType | null;
  serviceStatus: string | null;
  onOpenChange: (open: boolean) => void;
  onServiceRequest: (requestType: ServiceRequestType) => void;
}) {
  const { t } = useLocale();

  return (
    <div className="fixed bottom-4 left-4 z-[66] sm:left-6">
      <AnimatePresence>
        {open ? (
          <motion.aside
            className="mb-3 w-[min(calc(100vw-2rem),22rem)] rounded-2xl border border-brand-charcoal/10 bg-white p-4 text-brand-charcoal shadow-2xl shadow-black/20"
            initial={{ opacity: 0, y: 16, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 16, scale: 0.98 }}
            transition={{ type: "spring", stiffness: 320, damping: 30 }}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs font-bold uppercase tracking-[0.18em] text-brand-navy">
                  {t("menu.tableHelp", "Table help")}
                </p>
                <h2 className="mt-1 text-lg font-semibold">
                  {t("menu.needAssistance", "Need assistance?")}
                </h2>
              </div>
              <button
                aria-label="Close table help"
                className="grid size-8 shrink-0 place-items-center rounded-lg border border-brand-charcoal/10 text-brand-charcoal/60 hover:bg-brand-cream hover:text-brand-charcoal"
                onClick={() => onOpenChange(false)}
                type="button"
              >
                <X className="size-4" />
              </button>
            </div>
            <div className="mt-4 grid grid-cols-2 gap-2">
              {serviceActions.map((action) => (
                <button
                  key={action.type}
                  className="inline-flex h-11 items-center justify-center rounded-full border border-brand-charcoal/10 bg-brand-cream/50 px-3 text-sm font-semibold text-brand-charcoal transition hover:border-brand-navy hover:text-brand-navy disabled:cursor-wait disabled:opacity-60"
                  disabled={Boolean(serviceBusy)}
                  onClick={() => onServiceRequest(action.type)}
                  type="button"
                >
                  {serviceBusy === action.type
                    ? t("menu.sending", "Sending...")
                    : action.type === "waiter"
                      ? t("menu.callWaiter", action.label)
                      : action.type === "water"
                        ? t("menu.water", action.label)
                        : action.type === "assistance"
                          ? t("menu.assistance", action.label)
                          : t("menu.check", action.label)}
                </button>
              ))}
            </div>
            {serviceStatus ? (
              <p className="mt-3 text-sm font-semibold text-brand-navy">
                {serviceStatus}
              </p>
            ) : null}
          </motion.aside>
        ) : null}
      </AnimatePresence>
      <motion.button
        className="inline-flex h-14 items-center gap-3 rounded-full bg-white px-5 text-sm font-bold text-[var(--menu-title)] shadow-2xl shadow-black/20 ring-1 ring-brand-charcoal/10 transition hover:bg-brand-cream"
        onClick={() => onOpenChange(!open)}
        type="button"
        whileHover={{ y: -2, scale: 1.02 }}
        whileTap={{ scale: 0.98 }}
      >
        <Bell className="size-5 text-[var(--menu-button)]" />
        <span>{t("menu.help", "Help")}</span>
      </motion.button>
    </div>
  );
}

export function PublicMenu({
  restaurant,
  categories,
  dishes,
}: {
  restaurant: Restaurant;
  categories: Category[];
  dishes: Dish[];
}) {
  const { t } = useLocale();
  const searchParams = useSearchParams();
  const [query, setQuery] = useState("");
  const [showLocationPrompt, setShowLocationPrompt] = useState(false);
  const [locationBusy, setLocationBusy] = useState(false);
  const [locationStatus, setLocationStatus] = useState<string | null>(null);
  const [selectedDishId, setSelectedDishId] = useState<string | null>(null);
  const [cartOpen, setCartOpen] = useState(
    () =>
      searchParams.get("checkout") === "return" &&
      Boolean(searchParams.get("payment_intent_client_secret")),
  );
  const [cartItems, setCartItems] = useState<CartItem[]>([]);
  const [customerName, setCustomerName] = useState("");
  const [customerEmail, setCustomerEmail] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [, setOrderBusy] = useState(false);
  const [, setOrderStatus] = useState<string | null>(null);
  const [serviceOpen, setServiceOpen] = useState(false);
  const [serviceBusy, setServiceBusy] = useState<ServiceRequestType | null>(null);
  const [serviceStatus, setServiceStatus] = useState<string | null>(null);
  const isMinimal = restaurant.menuStyle === "minimal";
  const isImmersive = restaurant.menuStyle === "immersive";
  const theme = getRestaurantTheme(restaurant);
  const tableCode = searchParams.get("table")?.trim() || "";
  const activePlan = restaurant.subscriptionPlan || restaurant.plan;
  const tableOrderingEnabled = Boolean(
    tableCode && canUse(activePlan, "tableOrdering"),
  );
  const serviceRequestsEnabled = Boolean(
    tableCode &&
      (canUse(activePlan, "waiterCallButton") ||
        canUse(activePlan, "requestCheck") ||
        canUse(activePlan, "requestAssistance") ||
        canUse(activePlan, "requestWater")),
  );
  const visibleCategories = categories
    .filter((category) => category.isVisible)
    .sort((a, b) => a.sortOrder - b.sortOrder);
  const socialLinks = sanitizeRestaurantSocialLinks(restaurant.socialLinks);
  const actionLinks = sanitizeRestaurantLinks(restaurant.actionLinks, "action");
  const coverVideo = isDirectVideoUrl(restaurant.coverVideo)
    ? restaurant.coverVideo
    : "";
  const socialActions: SocialAction[] = [
    {
      id: "instagram",
      label: "Instagram",
      url: socialLinks.instagram,
      kind: "instagram" as SocialLinkKind,
    },
    {
      id: "facebook",
      label: "Facebook",
      url: socialLinks.facebook,
      kind: "facebook" as SocialLinkKind,
    },
    {
      id: "linkedin",
      label: "LinkedIn",
      url: socialLinks.linkedin,
      kind: "linkedin" as SocialLinkKind,
    },
    ...socialLinks.custom.map((link) => ({
      ...link,
      kind: "custom" as SocialLinkKind,
    })),
  ].filter((link) => link.url);

  useEffect(() => {
    void trackAnalyticsEvent({
      restaurantId: restaurant.id,
      eventType: "menu_view",
    });

    if (!("geolocation" in navigator)) {
      return;
    }

    const preference = window.localStorage.getItem(
      `flavouros.location.${restaurant.id}`,
    );

    if (preference === "accepted") {
      requestLocation(false);
    } else if (preference !== "declined") {
      window.setTimeout(() => setShowLocationPrompt(true), 0);
    }
    // The restaurant ID is the consent and analytics scope.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [restaurant.id]);

  function requestLocation(rememberChoice = true) {
    if (!("geolocation" in navigator)) {
      setLocationStatus("Location is not available in this browser.");
      return;
    }

    setLocationBusy(true);
    setLocationStatus(null);
    navigator.geolocation.getCurrentPosition(
      (position) => {
        const latitude = Math.round(position.coords.latitude * 100) / 100;
        const longitude = Math.round(position.coords.longitude * 100) / 100;

        if (rememberChoice) {
          window.localStorage.setItem(
            `flavouros.location.${restaurant.id}`,
            "accepted",
          );
        }

        void trackAnalyticsEvent({
          restaurantId: restaurant.id,
          eventType: "menu_location",
          location: {
            latitude,
            longitude,
            accuracy: Math.max(Math.round(position.coords.accuracy), 1000),
          },
        });
        setLocationBusy(false);
        setShowLocationPrompt(false);
      },
      () => {
        setLocationBusy(false);
        setLocationStatus("Location was not shared.");
      },
      {
        enableHighAccuracy: false,
        timeout: 8000,
        maximumAge: 15 * 60 * 1000,
      },
    );
  }

  function declineLocation() {
    window.localStorage.setItem(
      `flavouros.location.${restaurant.id}`,
      "declined",
    );
    setShowLocationPrompt(false);
  }

  const filteredDishes = useMemo(() => {
    const normalized = query.toLowerCase().trim();
    return dishes
      .filter((dish) => dish.isAvailable)
      .filter((dish) => {
        if (!normalized) {
          return true;
        }

        return [dish.name, dish.subtitle, dish.description]
          .join(" ")
          .toLowerCase()
          .includes(normalized);
      })
      .sort((a, b) => a.sortOrder - b.sortOrder);
  }, [dishes, query]);

  const featured = filteredDishes.filter((dish) => dish.isFeatured);
  const selectedDishIndex = selectedDishId
    ? filteredDishes.findIndex((dish) => dish.id === selectedDishId)
    : -1;
  const selectedDish =
    selectedDishIndex >= 0 ? filteredDishes[selectedDishIndex] : null;
  const canNavigateDishGallery = filteredDishes.length > 1;
  const dishById = useMemo(
    () => new Map(dishes.map((dish) => [dish.id, dish])),
    [dishes],
  );
  const cartDishes = cartItems
    .map((item) => {
      const dish = dishById.get(item.dishId);

      return dish ? { dish, quantity: item.quantity } : null;
    })
    .filter((item): item is { dish: Dish; quantity: number } => Boolean(item));
  const cartCount = cartDishes.reduce((sum, item) => sum + item.quantity, 0);

  useEffect(() => {
    if (!selectedDish) {
      return;
    }

    const originalOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setSelectedDishId(null);
        return;
      }

      if (!filteredDishes.length) {
        return;
      }

      if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
        const direction = event.key === "ArrowLeft" ? -1 : 1;
        const currentIndex = selectedDishIndex >= 0 ? selectedDishIndex : 0;
        const nextIndex =
          (currentIndex + direction + filteredDishes.length) %
          filteredDishes.length;
        setSelectedDishId(filteredDishes[nextIndex].id);
      }
    }

    window.addEventListener("keydown", handleKeyDown);

    return () => {
      document.body.style.overflow = originalOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [filteredDishes, selectedDish, selectedDishIndex]);

  function categoryDishes(categoryId: string) {
    return filteredDishes.filter((dish) => dish.categoryId === categoryId);
  }

  function openDishGallery(dish: Dish) {
    setSelectedDishId(dish.id);
    void trackAnalyticsEvent({
      restaurantId: restaurant.id,
      eventType: "dish_click",
      dishId: dish.id,
    });
  }

  function navigateDishGallery(direction: -1 | 1) {
    if (!filteredDishes.length) {
      return;
    }

    const currentIndex = selectedDishIndex >= 0 ? selectedDishIndex : 0;
    const nextIndex =
      (currentIndex + direction + filteredDishes.length) % filteredDishes.length;
    setSelectedDishId(filteredDishes[nextIndex].id);
  }

  function getCartQuantity(dishId: string) {
    return cartItems.find((item) => item.dishId === dishId)?.quantity || 0;
  }

  function addToCart(dish: Dish) {
    if (!tableOrderingEnabled) {
      return;
    }

    setOrderStatus(null);
    setCartItems((current) => {
      const existing = current.find((item) => item.dishId === dish.id);

      if (existing) {
        return current.map((item) =>
          item.dishId === dish.id
            ? { ...item, quantity: Math.min(item.quantity + 1, 20) }
            : item,
        );
      }

      return [...current, { dishId: dish.id, quantity: 1 }];
    });
    setSelectedDishId(null);
    setCartOpen(true);
  }

  function updateCartQuantity(dishId: string, quantity: number) {
    setCartItems((current) => {
      if (quantity <= 0) {
        return current.filter((item) => item.dishId !== dishId);
      }

      return current.map((item) =>
        item.dishId === dishId
          ? { ...item, quantity: Math.min(quantity, 20) }
          : item,
      );
    });
  }

  function removeCartItem(dishId: string) {
    setCartItems((current) => current.filter((item) => item.dishId !== dishId));
  }

  async function submitTableOrder() {
    if (!tableOrderingEnabled || !cartItems.length) {
      throw new Error(
        t("menu.addDishes", "Add dishes from the menu to start an order."),
      );
    }

    setOrderBusy(true);
    setOrderStatus(null);

    try {
      const response = await fetch("/api/menu/order", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          restaurantId: restaurant.id,
          tableCode,
          requestId: crypto.randomUUID(),
          customerName,
          customerEmail,
          customerPhone,
          items: cartItems,
        }),
      });
      const payload = (await response.json()) as {
        orderNumber?: string;
        error?: string;
      };

      if (!response.ok) {
        throw new Error(payload.error || "Order could not be placed.");
      }

      setOrderStatus(
        `Order ${payload.orderNumber || ""} sent to the kitchen.`.trim(),
      );
      return {
        orderNumber: payload.orderNumber || "",
      };
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "Order could not be placed.";
      setOrderStatus(message);
      throw new Error(message);
    } finally {
      setOrderBusy(false);
    }
  }

  function completeTableOrder() {
    setCartItems([]);
    setCustomerName("");
    setCustomerEmail("");
    setCustomerPhone("");
    setOrderStatus(null);
  }

  async function submitServiceRequest(requestType: ServiceRequestType) {
    if (!serviceRequestsEnabled) {
      return;
    }

    setServiceBusy(requestType);
    setServiceStatus(null);

    try {
      const response = await fetch("/api/menu/service-request", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          restaurantId: restaurant.id,
          tableCode,
          requestType,
        }),
      });
      const payload = (await response.json()) as { error?: string };

      if (!response.ok) {
        throw new Error(payload.error || "Request could not be sent.");
      }

      setServiceStatus("Request sent to the staff.");
    } catch (error) {
      setServiceStatus(
        error instanceof Error ? error.message : "Request could not be sent.",
      );
    } finally {
      setServiceBusy(null);
    }
  }

  function scrollToCategory(category: Category) {
    document.getElementById(category.id)?.scrollIntoView({
      behavior: "smooth",
      block: "start",
    });
    void trackAnalyticsEvent({
      restaurantId: restaurant.id,
      eventType: "category_click",
      categoryId: category.id,
    });
  }

  return (
    <main
      className="min-h-screen text-[var(--menu-title)]"
      style={{
        ...getMenuThemeStyle(theme, getMenuFontStack(restaurant.fontFamily)),
        background: "var(--menu-background)",
      }}
    >
      <LanguageToggle className="fixed right-4 top-4 z-[70]" />
      <section
        className={cn(
          "relative overflow-hidden text-white",
          isMinimal
            ? "min-h-[54vh]"
            : isImmersive
              ? "min-h-[94vh]"
              : "min-h-[76vh]",
        )}
      >
        {coverVideo ? (
          <motion.video
            className={cn(
              "absolute inset-0 h-full w-full object-cover",
              isMinimal && "saturate-[0.78]",
            )}
            autoPlay
            animate={{ scale: isImmersive ? 1.04 : 1.01 }}
            initial={{ scale: 1.08 }}
            loop
            muted
            playsInline
            poster={restaurant.coverImage}
            src={coverVideo}
            transition={{ duration: 1.2, ease: "easeOut" }}
          />
        ) : restaurant.coverImage ? (
          <motion.img
            alt={`${restaurant.name} dining room`}
            className={cn(
              "absolute inset-0 h-full w-full object-cover",
              isMinimal && "saturate-[0.78]",
            )}
            animate={{ scale: isImmersive ? 1.04 : 1.01 }}
            initial={{ scale: 1.08 }}
            src={restaurant.coverImage}
            transition={{ duration: 1.2, ease: "easeOut" }}
          />
        ) : (
          <div className="absolute inset-0 bg-[var(--brand-secondary)]" />
        )}
        <div
          className={cn(
            "absolute inset-0",
            isMinimal
              ? "bg-[linear-gradient(180deg,rgba(0,0,0,0.12)_0%,rgba(0,0,0,0.7)_100%)]"
              : isImmersive
                ? "bg-[linear-gradient(180deg,rgba(0,0,0,0.08)_0%,rgba(0,0,0,0.25)_52%,rgba(0,0,0,0.82)_100%)]"
                : "bg-[linear-gradient(180deg,rgba(0,0,0,0.18)_0%,rgba(0,0,0,0.42)_62%,rgba(0,0,0,0.76)_100%)]",
          )}
        />
        <motion.div
          className={cn(
            "relative z-10 mx-auto flex w-full max-w-6xl flex-col justify-end px-5 pt-24 sm:px-8",
            isMinimal
              ? "min-h-[54vh] pb-10"
              : isImmersive
                ? "min-h-[94vh] pb-20"
                : "min-h-[76vh] pb-16",
          )}
          initial={{ opacity: 0, y: 24 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.7, ease: "easeOut" }}
        >
          <MenuLogo restaurant={restaurant} minimal={isMinimal} />
          {/* <p className="mb-4 text-xs font-bold uppercase text-white/70">
            Web menu
          </p> */}
          <h1
            className={cn(
              "max-w-4xl font-bold leading-[0.95]",
              isMinimal
                ? "text-4xl sm:text-5xl"
                : isImmersive
                  ? "text-6xl sm:text-8xl"
                  : "text-5xl sm:text-7xl",
            )}
          >
            {restaurant.name}
          </h1>
          <p className="mt-6 max-w-2xl text-lg leading-8 text-white/82">
            {restaurant.description}
          </p>
          {socialActions.length || actionLinks.length ? (
            <div className="mt-8 flex max-w-3xl flex-wrap items-center gap-3">
              {socialActions.map((link) => (
                <SocialActionLink
                  key={link.id}
                  link={link}
                  minimal={false}
                />
              ))}
              {actionLinks.map((link) => (
                <motion.a
                  key={link.id}
                  className="inline-flex h-12 max-w-full items-center gap-2 rounded-full border border-white/25 bg-white px-4 text-sm font-bold text-[var(--menu-title)] shadow-lg shadow-black/10 transition hover:bg-[var(--menu-button)] hover:text-white"
                  href={link.url}
                  rel="noreferrer"
                  target="_blank"
                  whileHover={{ y: -2, scale: 1.03 }}
                  whileTap={{ scale: 0.98 }}
                  transition={{ type: "spring", stiffness: 420, damping: 28 }}
                >
                  <ExternalLink className="size-4 shrink-0" />
                  <span className="min-w-0 max-w-[15rem] truncate">{link.label}</span>
                </motion.a>
              ))}
            </div>
          ) : null}
        </motion.div>
      </section>

      <section
        className="sticky top-0 z-30 border-b backdrop-blur-xl"
        style={{
          background: isMinimal
            ? "rgba(255, 255, 255, 0.92)"
            : "color-mix(in srgb, var(--menu-background) 92%, white)",
          borderColor: "color-mix(in srgb, var(--menu-title) 10%, transparent)",
        }}
      >
        <div className="mx-auto flex max-w-6xl flex-col gap-3 px-5 py-4 sm:px-8 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex gap-2 overflow-x-auto pb-1">
            {visibleCategories.map((category) => (
              <button
                key={category.id}
                className={cn(
                  "shrink-0 border border-brand-charcoal/10 bg-[var(--menu-container)] px-4 py-2 text-sm font-semibold text-[var(--menu-title)] shadow-sm transition duration-200 hover:-translate-y-0.5 hover:border-[var(--menu-button)] hover:bg-[var(--menu-button)] hover:text-white",
                  isMinimal ? "rounded-md" : "rounded-full",
                )}
                type="button"
                onClick={() => scrollToCategory(category)}
              >
                {category.name}
              </button>
            ))}
          </div>
          <label className="relative block w-full lg:w-80">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-[var(--menu-subtitle)]" />
            <input
              className="h-11 w-full rounded-full border border-brand-charcoal/10 bg-[var(--menu-container)] pl-10 pr-4 text-sm font-medium text-[var(--menu-title)] outline-none shadow-sm transition placeholder:text-[var(--menu-subtitle)] focus:border-[var(--menu-button)] focus:ring-4 focus:ring-black/5"
              placeholder={t("menu.search", "Search the menu")}
              value={query}
              onChange={(event) => setQuery(event.target.value)}
            />
          </label>
        </div>
      </section>

      {tableCode ? (
        <section className="border-b border-brand-charcoal/10 bg-[var(--menu-container)]">
          <div className="mx-auto flex max-w-6xl flex-col gap-3 px-5 py-4 sm:px-8 lg:flex-row lg:items-center lg:justify-between">
            <div>
              <p className="text-xs font-bold uppercase tracking-[0.18em] text-[var(--brand-primary)]">
                {t("menu.tableQr", "Table QR menu")}
              </p>
              <p className="mt-1 text-sm font-semibold text-[var(--menu-title)]">
                {tableOrderingEnabled
                  ? t(
                      "menu.tableOrdering",
                      "Add dishes to place an order from this table.",
                    )
                  : t(
                      "menu.tableOrderingUnavailable",
                      "This table QR opened the menu. Ordering is not enabled for this plan.",
                    )}
              </p>
            </div>
            {tableOrderingEnabled ? (
              <button
                className="inline-flex h-11 items-center justify-center gap-2 rounded-full bg-[var(--menu-button)] px-5 text-sm font-semibold text-white shadow-sm transition hover:brightness-95"
                onClick={() => setCartOpen(true)}
                type="button"
              >
                <ShoppingBag className="size-4" />
                {t("menu.viewOrder", "View order")}
                {cartCount ? ` (${cartCount})` : ""}
              </button>
            ) : null}
          </div>
        </section>
      ) : null}

      <div
        className={cn(
          "mx-auto max-w-6xl px-5 sm:px-8",
          isMinimal ? "py-8" : "py-10",
        )}
      >
        {featured.length ? (
          <motion.section
            className="mb-14"
            initial={{ opacity: 0, y: 24 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.2 }}
            transition={{ duration: 0.5, ease: "easeOut" }}
          >
            <div className="mb-6 flex items-center gap-3">
              <span className="grid size-10 place-items-center rounded-lg bg-[var(--menu-button)] text-white">
                <Sparkles className="size-5" />
              </span>
              <div>
                <p className="text-sm font-bold uppercase text-[var(--menu-subtitle)]">
                  {t("menu.featured", "Featured")}
                </p>
                <h2 className="text-3xl font-semibold text-[var(--menu-title)]">
                  {t("menu.signatures", "House signatures")}
                </h2>
              </div>
            </div>
            <div
              className={cn(
                "grid gap-4",
                isMinimal
                  ? "grid-cols-1"
                  : isImmersive
                    ? "md:grid-cols-2"
                    : "md:grid-cols-3",
              )}
            >
              {featured.map((dish, index) => (
                  <DishCard
                    key={dish.id}
                    dish={dish}
                    cartQuantity={getCartQuantity(dish.id)}
                    index={index}
                    menuStyle={restaurant.menuStyle}
                    onAddToCart={addToCart}
                    onSelect={openDishGallery}
                    orderingEnabled={tableOrderingEnabled}
                    featured
                  />
              ))}
            </div>
          </motion.section>
        ) : null}

        <div className="grid gap-14">
          {visibleCategories.map((category, sectionIndex) => {
            const items = categoryDishes(category.id);
            if (!items.length) {
              return null;
            }

            return (
              <motion.section
                key={category.id}
                id={category.id}
                className="scroll-mt-28"
                initial={{ opacity: 0, y: 24 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.18 }}
                transition={{
                  delay: Math.min(sectionIndex * 0.04, 0.16),
                  duration: 0.5,
                  ease: "easeOut",
                }}
              >
                <div className="mb-6 max-w-2xl">
                  <p className="text-sm font-bold uppercase text-[var(--brand-primary)]">
                    {category.name}
                  </p>
                  <h2 className="mt-2 text-4xl font-semibold text-[var(--menu-title)]">
                    {category.name}
                  </h2>
                  <p className="mt-3 text-sm leading-6 text-[var(--menu-subtitle)]">
                    {category.description}
                  </p>
                </div>
                <div
                  className={cn(
                    "grid gap-4",
                    isMinimal
                      ? "grid-cols-1"
                      : isImmersive
                        ? "md:grid-cols-3"
                        : "md:grid-cols-2",
                  )}
                >
                  {items.map((dish, index) => (
                    <DishCard
                      key={dish.id}
                      dish={dish}
                      cartQuantity={getCartQuantity(dish.id)}
                      index={index}
                      menuStyle={restaurant.menuStyle}
                      onAddToCart={addToCart}
                      onSelect={openDishGallery}
                      orderingEnabled={tableOrderingEnabled}
                    />
                  ))}
                </div>
              </motion.section>
            );
          })}
        </div>
      </div>

      <footer
        className="border-t text-white"
        style={{
          background: "var(--brand-secondary)",
          borderColor:
            "color-mix(in srgb, var(--brand-secondary) 18%, transparent)",
        }}
      >
        <div className="mx-auto max-w-4xl px-6 py-16 text-center">

          {/* Logo & Restaurant */}
          <div className="flex flex-col items-center">
            <MenuLogo
              restaurant={restaurant}
              size="footer"
              minimal={isMinimal}
            />

            <h3 className="mt-6 text-3xl font-semibold tracking-tight">
              {restaurant.name}
            </h3>
            <p className="mt-6 text-xs leading-6 text-white/35">
              © {new Date().getFullYear()} {restaurant.name}.{" "}
              {t("menu.rights", "All rights reserved.")}
            </p>

          </div>

          {/* Divider */}
          <div className="my-12 h-px bg-white/10" />

          {/* Socials */}
          <span className="text-sm uppercase tracking-[0.35em] text-white/50">
            {t("menu.quickLinks", "Quick Links:")}
          </span>
          {socialActions.length ? (
            <div className="flex flex-wrap justify-center gap-5 pt-3.5">
              {socialActions.map((link) => (
                <SocialActionLink
                  key={link.id}
                  link={link}
                  minimal={false}
                  compact
                />
              ))}
            </div>
          ) : null}

          {/* Action Buttons */}
          {actionLinks.length ? (
            <div className="mt-5 flex flex-wrap justify-center gap-3">
              {actionLinks.map((link) => (
                <motion.a
                  key={link.id}
                  href={link.url}
                  target="_blank"
                  rel="noreferrer"
                  whileHover={{
                    y: -3,
                    scale: 1.04,
                  }}
                  whileTap={{
                    scale: 0.98,
                  }}
                  transition={{
                    type: "spring",
                    stiffness: 420,
                    damping: 28,
                  }}
                  className="
              inline-flex
              h-11
              items-center
              gap-2
              rounded-full
              border
              border-white/15
              bg-white/10
              px-5
              text-sm
              font-semibold
              text-white
              backdrop-blur-md
              transition-all
              hover:bg-white
              hover:text-[var(--brand-secondary)]
            "
                >
                  <ExternalLink className="size-4" />

                  <span className="truncate">
                    {link.label}
                  </span>
                </motion.a>
              ))}
            </div>
          ) : null}

          {/* Bottom */}
          <div className="mt-14 border-t border-white/10 pt-8">

            <a
              href="https://flavouros.com"
              target="_blank"
              rel="noreferrer"
              className="inline-flex flex-col items-center transition-opacity hover:opacity-100"
            >
              <span className="text-xs uppercase tracking-[0.35em] text-white/35">
                Website created using
              </span>

              <Image
                src="/Logo_light.png"
                alt="FlavourOS"
                width={170}
                height={48}
                className="mt-4 h-auto w-36 opacity-80 transition-opacity hover:opacity-100"
              />
            </a>

            <p className="mt-6 text-xs leading-6 text-white/35">
              FlavourOS.com © {new Date().getFullYear()}. All rights reserved.
            </p>

          </div>

        </div>
      </footer>

      <AnimatePresence>
        {selectedDish ? (
          <DishGalleryModal
            cartQuantity={getCartQuantity(selectedDish.id)}
            canNavigate={canNavigateDishGallery}
            currentIndex={selectedDishIndex}
            dish={selectedDish}
            menuStyle={restaurant.menuStyle}
            onAddToCart={addToCart}
            onClose={() => setSelectedDishId(null)}
            onNavigate={navigateDishGallery}
            orderingEnabled={tableOrderingEnabled}
            total={filteredDishes.length}
          />
        ) : null}
      </AnimatePresence>

      {tableOrderingEnabled ? (
        <motion.button
          className="fixed bottom-4 right-4 z-[65] inline-flex h-14 items-center gap-3 rounded-full bg-[var(--menu-button)] px-5 text-sm font-bold text-white shadow-2xl shadow-black/25 transition hover:brightness-95 sm:right-6"
          onClick={() => setCartOpen(true)}
          type="button"
          whileHover={{ y: -2, scale: 1.02 }}
          whileTap={{ scale: 0.98 }}
        >
          <ShoppingBag className="size-5" />
          <span>Order</span>
          {cartCount ? (
            <span className="grid min-w-7 place-items-center rounded-full bg-white px-2 py-1 text-xs text-[var(--menu-button)]">
              {cartCount}
            </span>
          ) : null}
        </motion.button>
      ) : null}

      {serviceRequestsEnabled ? (
        <FloatingServiceButton
          open={serviceOpen}
          serviceBusy={serviceBusy}
          serviceStatus={serviceStatus}
          onOpenChange={setServiceOpen}
          onServiceRequest={submitServiceRequest}
        />
      ) : null}

      <AnimatePresence>
        {cartOpen && tableOrderingEnabled ? (
          <TableOrderModal
            restaurant={restaurant}
            tableReference={tableCode}
            cartDishes={cartDishes}
            cartItems={cartItems}
            customerEmail={customerEmail}
            customerName={customerName}
            customerPhone={customerPhone}
            onClose={() => setCartOpen(false)}
            onCustomerEmailChange={setCustomerEmail}
            onCustomerNameChange={setCustomerName}
            onCustomerPhoneChange={setCustomerPhone}
            onOrderComplete={completeTableOrder}
            onRemoveItem={removeCartItem}
            onSubmitPayAtRestaurant={submitTableOrder}
            onUpdateQuantity={updateCartQuantity}
          />
        ) : null}
      </AnimatePresence>

      {showLocationPrompt ? (
        <aside className="fixed inset-x-4 bottom-4 z-50 mx-auto max-w-xl rounded-lg border border-brand-charcoal/10 bg-white p-4 text-brand-charcoal shadow-2xl shadow-brand-charcoal/15">
          <div className="flex items-start gap-3">
            <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-[var(--menu-button)] text-white">
              <MapPin className="size-5" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="font-semibold">
                {t("menu.shareLocation", "Share your approximate location?")}
              </p>
              <p className="mt-1 text-sm leading-6 text-brand-charcoal/65">
                {t(
                  "menu.shareLocationDetail",
                  "This helps the restaurant understand where menu visits come from. Your name and address are not stored.",
                )}
              </p>
              {locationStatus ? (
                <p className="mt-2 text-xs font-semibold text-brand-charcoal/60">
                  {locationStatus}
                </p>
              ) : null}
              <div className="mt-3 flex flex-wrap gap-2">
                <button
                  className="h-10 rounded-lg bg-[var(--menu-button)] px-4 text-sm font-semibold text-white disabled:cursor-wait disabled:opacity-60"
                  disabled={locationBusy}
                  onClick={() => requestLocation()}
                  type="button"
                >
                  {locationBusy
                    ? t("menu.requesting", "Requesting...")
                    : t("menu.allowLocation", "Allow location")}
                </button>
                <button
                  className="h-10 rounded-lg border border-brand-charcoal/10 bg-white px-4 text-sm font-semibold text-brand-charcoal"
                  onClick={declineLocation}
                  type="button"
                >
                  {t("menu.notNow", "Not now")}
                </button>
              </div>
            </div>
            <button
              aria-label={t(
                "menu.dismissLocation",
                "Dismiss location request",
              )}
              className="grid size-8 shrink-0 place-items-center rounded-lg text-brand-charcoal/50 hover:bg-brand-cream hover:text-brand-charcoal"
              onClick={declineLocation}
              title="Dismiss"
              type="button"
            >
              <X className="size-4" />
            </button>
          </div>
        </aside>
      ) : null}
    </main>
  );
}

function DishCard({
  dish,
  index,
  menuStyle,
  onSelect,
  onAddToCart,
  orderingEnabled = false,
  cartQuantity = 0,
  featured,
}: {
  dish: Dish;
  index: number;
  menuStyle: Restaurant["menuStyle"];
  onSelect: (dish: Dish) => void;
  onAddToCart?: (dish: Dish) => void;
  orderingEnabled?: boolean;
  cartQuantity?: number;
  featured?: boolean;
}) {
  const { t } = useLocale();
  const isMinimal = menuStyle === "minimal";
  const isImmersive = menuStyle === "immersive";
  const videoUrl = isDirectVideoUrl(dish.videoUrl) ? dish.videoUrl : "";

  return (
    <motion.article
      className={cn(
        "group cursor-pointer overflow-hidden rounded-lg border border-brand-charcoal/10 bg-[var(--menu-container)] shadow-sm shadow-brand-charcoal/[0.04] transition-colors hover:border-[var(--menu-button)]",
        isMinimal
          ? "sm:grid sm:grid-cols-[180px_1fr]"
          : isImmersive
            ? "text-[var(--menu-title)]"
            : "",
      )}
      initial={{ opacity: 0, y: 20 }}
      whileInView={{ opacity: 1, y: 0 }}
      whileHover={{ y: isMinimal ? -3 : -6, scale: isMinimal ? 1.005 : 1.01 }}
      whileTap={{ scale: 0.99 }}
      viewport={{ once: true, amount: 0.25 }}
      transition={{ delay: Math.min(index * 0.04, 0.2), duration: 0.45 }}
      onClick={() => onSelect(dish)}
      onKeyDown={(event) => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          onSelect(dish);
        }
      }}
      role="button"
      tabIndex={0}
    >
      <div
        className={cn(
          "overflow-hidden",
          isMinimal
            ? "aspect-[16/9] sm:aspect-auto sm:min-h-48"
            : featured || isImmersive
              ? "aspect-[4/3]"
              : "aspect-[16/10]",
        )}
      >
        {videoUrl ? (
          <video
            className="h-full w-full object-cover transition duration-700 group-hover:scale-105"
            autoPlay
            loop
            muted
            playsInline
            poster={dish.imageUrl}
            src={videoUrl}
          />
        ) : dish.imageUrl ? (
          <img
            alt={dish.name}
            className="h-full w-full object-cover transition duration-700 group-hover:scale-105"
            src={dish.imageUrl}
          />
        ) : (
          <div className="grid h-full place-items-center bg-brand-mint/20 text-sm font-semibold text-brand-charcoal/45">
            {t("menu.noMedia", "No media")}
          </div>
        )}
      </div>
      <div className={cn("p-5", isMinimal && "sm:flex sm:flex-col sm:justify-center")}>
        <div className="flex items-start justify-between gap-4">
          <div>
            <h3
              className="text-xl font-semibold text-[var(--menu-title)]"
            >
              {dish.name}
            </h3>
            <p
              className="mt-1 text-sm font-semibold text-[var(--menu-subtitle)]"
            >
              {dish.subtitle}
            </p>
          </div>
          <p
            className="shrink-0 text-lg font-semibold text-[var(--menu-title)]"
          >
            {formatCurrency(dish.price)}
          </p>
        </div>
        <p
          className="mt-3 text-sm leading-6 text-[var(--menu-subtitle)]"
        >
          {dish.description}
        </p>
        {!dish.isAvailable ? (
          <p className="mt-4 rounded-lg bg-brand-mint/20 px-3 py-2 text-sm font-semibold text-brand-charcoal/60">
            {t(
              "menu.temporarilyUnavailable",
              "Temporarily unavailable",
            )}
          </p>
        ) : null}
        {orderingEnabled && dish.isAvailable ? (
          <button
            className="mt-5 inline-flex h-11 items-center justify-center gap-2 rounded-full bg-[var(--menu-button)] px-4 text-sm font-semibold text-white transition hover:brightness-95"
            onClick={(event) => {
              event.stopPropagation();
              onAddToCart?.(dish);
            }}
            type="button"
          >
            <Plus className="size-4" />
            {cartQuantity
              ? `${t("menu.addMore", "Add more")} (${cartQuantity})`
              : t("menu.addToOrder", "Add to order")}
          </button>
        ) : null}
      </div>
    </motion.article>
  );
}

function DishGalleryModal({
  dish,
  currentIndex,
  total,
  canNavigate,
  menuStyle,
  orderingEnabled,
  cartQuantity,
  onClose,
  onNavigate,
  onAddToCart,
}: {
  dish: Dish;
  currentIndex: number;
  total: number;
  canNavigate: boolean;
  menuStyle: Restaurant["menuStyle"];
  orderingEnabled: boolean;
  cartQuantity: number;
  onClose: () => void;
  onNavigate: (direction: -1 | 1) => void;
  onAddToCart: (dish: Dish) => void;
}) {
  const { t } = useLocale();
  const isMinimal = menuStyle === "minimal";
  const fallbackVideo = !dish.imageUrl && isDirectVideoUrl(dish.videoUrl)
    ? dish.videoUrl
    : "";

  return (
    <motion.div
      className="fixed inset-0 z-[70] grid place-items-center bg-black/72 p-4 text-[var(--menu-title)] backdrop-blur-md sm:p-6"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      onClick={onClose}
    >
      <motion.div
        aria-labelledby="dish-gallery-title"
        aria-modal="true"
        className={cn(
          "relative grid max-h-[calc(100vh-2rem)] w-full max-w-6xl overflow-hidden rounded-2xl border border-white/15 bg-[var(--menu-container)] shadow-2xl shadow-black/35",
          isMinimal ? "lg:grid-cols-[1fr_0.8fr]" : "lg:grid-cols-[1.2fr_0.8fr]",
        )}
        initial={{ opacity: 0, scale: 0.96, y: 24 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.96, y: 24 }}
        transition={{ type: "spring", stiffness: 260, damping: 28 }}
        onClick={(event) => event.stopPropagation()}
        role="dialog"
      >
        <button
          aria-label={t("menu.closeDetails", "Close dish details")}
          className="absolute right-4 top-4 z-20 grid size-10 place-items-center rounded-full border border-white/20 bg-black/30 text-white backdrop-blur transition hover:bg-black/50"
          onClick={onClose}
          title={t("common.close", "Close")}
          type="button"
        >
          <X className="size-5" />
        </button>

        <div className="relative min-h-[320px] overflow-hidden bg-black sm:min-h-[520px]">
          {dish.imageUrl ? (
            <motion.img
              key={dish.imageUrl}
              alt={dish.name}
              className="h-full w-full object-cover"
              initial={{ opacity: 0.5, scale: 1.04 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ duration: 0.35, ease: "easeOut" }}
              src={dish.imageUrl}
            />
          ) : fallbackVideo ? (
            <video
              className="h-full w-full object-cover"
              autoPlay
              controls
              loop
              muted
              playsInline
              src={fallbackVideo}
            />
          ) : (
            <div className="grid h-full min-h-[320px] place-items-center bg-[var(--menu-background)] text-[var(--menu-subtitle)]">
              <div className="grid justify-items-center gap-3">
                <ImageIcon className="size-12" />
                <p className="text-sm font-semibold">
                  {t("menu.noImage", "No image available")}
                </p>
              </div>
            </div>
          )}

          {canNavigate ? (
            <>
              <button
                aria-label={t("menu.previousDish", "Previous dish")}
                className="absolute left-4 top-1/2 grid size-11 -translate-y-1/2 place-items-center rounded-full border border-white/20 bg-black/35 text-white backdrop-blur transition hover:bg-black/55"
                onClick={() => onNavigate(-1)}
                type="button"
              >
                <ChevronLeft className="size-6" />
              </button>
              <button
                aria-label={t("menu.nextDish", "Next dish")}
                className="absolute right-4 top-1/2 grid size-11 -translate-y-1/2 place-items-center rounded-full border border-white/20 bg-black/35 text-white backdrop-blur transition hover:bg-black/55"
                onClick={() => onNavigate(1)}
                type="button"
              >
                <ChevronRight className="size-6" />
              </button>
            </>
          ) : null}
        </div>

        <div className="flex max-h-[calc(100vh-2rem)] flex-col overflow-y-auto p-6 sm:p-8">
          <p className="text-xs font-bold uppercase tracking-[0.22em] text-[var(--brand-primary)]">
            {t("menu.dishDetails", "Dish details")}
          </p>
          <div className="mt-3 flex items-start justify-between gap-5">
            <div className="min-w-0">
              <h2
                className="text-3xl font-semibold leading-tight text-[var(--menu-title)] sm:text-4xl"
                id="dish-gallery-title"
              >
                {dish.name}
              </h2>
              {dish.subtitle ? (
                <p className="mt-3 text-base font-semibold text-[var(--menu-subtitle)]">
                  {dish.subtitle}
                </p>
              ) : null}
            </div>
            <p className="shrink-0 text-xl font-semibold text-[var(--menu-title)]">
              {formatCurrency(dish.price)}
            </p>
          </div>

          <p className="mt-6 text-base leading-8 text-[var(--menu-subtitle)]">
            {dish.description}
          </p>

          {!dish.isAvailable ? (
            <p className="mt-6 rounded-lg bg-brand-mint/20 px-4 py-3 text-sm font-semibold text-brand-charcoal/60">
              {t(
                "menu.temporarilyUnavailable",
                "Temporarily unavailable",
              )}
            </p>
          ) : null}

          {orderingEnabled && dish.isAvailable ? (
            <button
              className="mt-6 inline-flex h-12 w-fit items-center gap-2 rounded-full bg-[var(--menu-button)] px-5 text-sm font-semibold text-white transition hover:brightness-95"
              onClick={() => onAddToCart(dish)}
              type="button"
            >
              <Plus className="size-4" />
              {cartQuantity
                ? `${t("menu.addMore", "Add more")} (${cartQuantity})`
                : t("menu.addToOrder", "Add to order")}
            </button>
          ) : null}

          <div className="mt-auto flex flex-wrap items-center justify-between gap-3 border-t border-brand-charcoal/10 pt-6">
            <button
              className="inline-flex h-11 items-center gap-2 rounded-full border border-brand-charcoal/10 bg-white/70 px-4 text-sm font-semibold text-[var(--menu-title)] transition hover:border-[var(--menu-button)] hover:text-[var(--menu-button)] disabled:cursor-not-allowed disabled:opacity-40"
              disabled={!canNavigate}
              onClick={() => onNavigate(-1)}
              type="button"
            >
              <ChevronLeft className="size-4" />
              Previous
            </button>
            <p className="text-sm font-semibold text-[var(--menu-subtitle)]">
              {Math.max(currentIndex + 1, 1)} / {Math.max(total, 1)}
            </p>
            <button
              className="inline-flex h-11 items-center gap-2 rounded-full bg-[var(--menu-button)] px-4 text-sm font-semibold text-white transition hover:brightness-95 disabled:cursor-not-allowed disabled:opacity-40"
              disabled={!canNavigate}
              onClick={() => onNavigate(1)}
              type="button"
            >
              Next
              <ChevronRight className="size-4" />
            </button>
          </div>
        </div>
      </motion.div>
    </motion.div>
  );
}
