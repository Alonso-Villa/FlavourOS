"use client";

import { useAuth } from "@/components/auth/auth-provider";
import { BrandLogo } from "@/components/brand-logo";
import { LanguageToggle } from "@/components/i18n/language-toggle";
import { useLocale } from "@/components/i18n/locale-provider";
import { Button } from "@/components/ui/button";
import { translatePlanText } from "@/lib/plan-localization";
import { PLAN_DETAILS, SELF_SERVE_PLAN_ORDER } from "@/lib/plans";
import { hasDashboardAccess } from "@/lib/subscription-access";
import { SubscriptionRecord, SubscriptionTier } from "@/types";
import {
  ArrowRight,
  Building2,
  Check,
  ChevronLeft,
  ChevronRight,
  Crown,
  Loader2,
  LockKeyhole,
  Rocket,
  Store,
  X,
  type LucideIcon
} from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";

const planPresentation: Record<
  (typeof SELF_SERVE_PLAN_ORDER)[number],
  { eyebrow: string; icon: LucideIcon }
> = {
  [SubscriptionTier.Starter]: {
    eyebrow: "For independent restaurants",
    icon: Store,
  },
  [SubscriptionTier.Growth]: {
    eyebrow: "For growing teams",
    icon: Rocket,
  },
  [SubscriptionTier.Premium]: {
    eyebrow: "For full-service operations",
    icon: Crown,
  },
  [SubscriptionTier.Partner]: {
    eyebrow: "For agencies and groups",
    icon: Building2,
  },
};

const popularPlan = SubscriptionTier.Growth;

export function SubscriptionOnboarding() {
  const router = useRouter();
  const { locale, t } = useLocale();
  const searchParams = useSearchParams();
  const { firebaseReady, loading, user } = useAuth();
  const [pendingPlan, setPendingPlan] = useState<SubscriptionTier | null>(null);
  const [checkingStripe, setCheckingStripe] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [activeIndex, setActiveIndex] = useState(() =>
    SELF_SERVE_PLAN_ORDER.indexOf(popularPlan),
  );
  const [featuresOpen, setFeaturesOpen] = useState(false);
  const carouselRef = useRef<HTMLDivElement | null>(null);
  const cardRefs = useRef<Array<HTMLElement | null>>([]);
  const scrollFrameRef = useRef<number | null>(null);

  const checkoutStatus = searchParams.get("checkout");
  const headline = useMemo(() => {
    if (checkoutStatus === "success") {
      return t("onboarding.finalizing", "Finalizing your subscription");
    }

    return t("onboarding.choose", "Choose a plan to continue");
  }, [checkoutStatus, t]);

  const getAuthHeader = useCallback(async () => {
    if (!user) {
      throw new Error("Sign in before choosing a subscription.");
    }

    return `Bearer ${await user.getIdToken()}`;
  }, [user]);

  const selectPlan = useCallback(
    (nextIndex: number, behavior: ScrollBehavior = "smooth") => {
      const boundedIndex = Math.min(
        SELF_SERVE_PLAN_ORDER.length - 1,
        Math.max(0, nextIndex),
      );
      const viewport = carouselRef.current;
      const card = cardRefs.current[boundedIndex];

      setActiveIndex(boundedIndex);

      if (viewport && card) {
        viewport.scrollTo({
          behavior,
          left:
            card.offsetLeft - (viewport.clientWidth - card.clientWidth) / 2,
        });
      }
    },
    [],
  );

  useEffect(() => {
    const frame = window.requestAnimationFrame(() => {
      selectPlan(activeIndex, "auto");
    });

    return () => window.cancelAnimationFrame(frame);
  }, [activeIndex, selectPlan]);

  useEffect(() => {
    if (!featuresOpen) {
      return;
    }

    const previousOverflow = document.body.style.overflow;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setFeaturesOpen(false);
      }
    };

    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", closeOnEscape);

    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", closeOnEscape);
    };
  }, [featuresOpen]);

  useEffect(
    () => () => {
      if (scrollFrameRef.current !== null) {
        window.cancelAnimationFrame(scrollFrameRef.current);
      }
    },
    [],
  );

  useEffect(() => {
    if (loading) {
      return;
    }

    if (firebaseReady && !user) {
      router.replace("/login");
    }
  }, [firebaseReady, loading, router, user]);

  useEffect(() => {
    if (!user || loading) {
      return;
    }

    let cancelled = false;

    async function syncSubscription() {
      setCheckingStripe(true);
      setError(null);

      try {
        const response = await fetch("/api/stripe/subscription", {
          headers: {
            Authorization: await getAuthHeader(),
          },
        });
        const payload = (await response.json()) as {
          subscription?: SubscriptionRecord | null;
          error?: string;
        };

        if (!response.ok) {
          throw new Error(payload.error || "Could not verify your subscription.");
        }

        if (cancelled) {
          return;
        }

        if (hasDashboardAccess(payload.subscription)) {
          router.replace("/dashboard/overview");
          return;
        }

        if (checkoutStatus === "success") {
          setNotice(
            "We are still waiting for Stripe to confirm the subscription. You can refresh in a few seconds or choose a plan again if Checkout did not complete.",
          );
        } else if (checkoutStatus === "cancelled") {
          setNotice("Checkout was cancelled. Choose a plan to continue.");
        }
      } catch (caught) {
        if (!cancelled) {
          setError(
            caught instanceof Error
              ? caught.message
              : "Could not verify your subscription.",
          );
        }
      } finally {
        if (!cancelled) {
          setCheckingStripe(false);
        }
      }
    }

    void syncSubscription();

    return () => {
      cancelled = true;
    };
  }, [checkoutStatus, getAuthHeader, loading, router, user]);

  async function startCheckout(plan: SubscriptionTier) {
    setError(null);
    setNotice(null);
    setPendingPlan(plan);

    try {
      const response = await fetch("/api/stripe/checkout", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: await getAuthHeader(),
        },
        body: JSON.stringify({ plan, context: "onboarding" }),
      });
      const payload = (await response.json()) as { url?: string; error?: string };

      if (!response.ok || !payload.url) {
        throw new Error(payload.error || "Stripe Checkout could not be created.");
      }

      window.location.assign(payload.url);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Stripe Checkout failed.");
      setPendingPlan(null);
    }
  }

  function handleCarouselScroll() {
    if (scrollFrameRef.current !== null) {
      window.cancelAnimationFrame(scrollFrameRef.current);
    }

    scrollFrameRef.current = window.requestAnimationFrame(() => {
      const viewport = carouselRef.current;

      if (!viewport) {
        return;
      }

      const viewportCenter = viewport.scrollLeft + viewport.clientWidth / 2;
      let nearestIndex = activeIndex;
      let nearestDistance = Number.POSITIVE_INFINITY;

      cardRefs.current.forEach((card, index) => {
        if (!card) {
          return;
        }

        const cardCenter = card.offsetLeft + card.clientWidth / 2;
        const distance = Math.abs(cardCenter - viewportCenter);

        if (distance < nearestDistance) {
          nearestIndex = index;
          nearestDistance = distance;
        }
      });

      setActiveIndex(nearestIndex);
      scrollFrameRef.current = null;
    });
  }

  function handleCarouselKeyDown(event: React.KeyboardEvent<HTMLDivElement>) {
    if (event.key === "ArrowLeft") {
      event.preventDefault();
      selectPlan(activeIndex - 1);
    }

    if (event.key === "ArrowRight") {
      event.preventDefault();
      selectPlan(activeIndex + 1);
    }
  }

  const activePlan = SELF_SERVE_PLAN_ORDER[activeIndex];
  const activeDetails = PLAN_DETAILS[activePlan];

  if (loading || (firebaseReady && !user)) {
    return (
      <main className="grid min-h-screen place-items-center bg-brand-cream px-5 text-sm font-semibold text-brand-charcoal/70">
        {t("onboarding.preparing", "Preparing subscription setup...")}
      </main>
    );
  }

  return (
    <main className="relative min-h-screen overflow-hidden bg-brand-cream text-brand-charcoal">
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_15%_10%,rgba(161,255,189,0.32),transparent_28%),radial-gradient(circle_at_85%_5%,rgba(31,45,96,0.10),transparent_26%)]" />

      <div className="relative mx-auto flex min-h-screen max-w-[90rem] flex-col px-4 py-5 sm:px-8 sm:py-7">
        <header className="flex items-center justify-between gap-4">
          <BrandLogo className="px-0 py-0" imageClassName="h-9 sm:h-10" />
          <div className="flex items-center gap-2">
            <LanguageToggle compact />
          <div className="flex items-center gap-2 rounded-full border border-brand-charcoal/10 bg-white/75 px-3 py-2 text-xs font-semibold text-brand-navy shadow-sm backdrop-blur sm:px-4 sm:text-sm">
            {checkingStripe ? (
              <Loader2 className="size-3.5 animate-spin" />
            ) : (
              <LockKeyhole className="size-3.5" />
            )}
            {headline}
          </div>
          </div>
        </header>

        <section className="flex flex-1 flex-col pt-8 sm:pt-10" aria-labelledby="plan-heading">
          <div className="mx-auto max-w-3xl px-4 text-center">

            <h1 id="plan-heading" className="text-3xl leading-tight text-brand-navy sm:text-5xl">
              {t("onboarding.title", "One plan for where you are now.")}
              <span className="block text-brand-charcoal">
                {t("onboarding.titleAccent", "Room to grow later.")}
              </span>
            </h1>
            <p className="mx-auto mt-4 max-w-2xl text-sm leading-6 text-brand-charcoal/60 sm:text-base">
              {t(
                "onboarding.description",
                "Choose the tools your team needs today. Upgrade whenever ordering, operations, or multi-location management becomes part of the plan.",
              )}
            </p>
          </div>

          {(notice || error) ? (
            <div className="mx-auto mt-5 grid w-full max-w-3xl gap-2 px-4" role="status">
              {notice ? (
                <div className="rounded-xl border border-brand-mint bg-brand-mint/25 px-4 py-3 text-sm font-semibold text-brand-navy">
                  {notice}
                </div>
              ) : null}
              {error ? (
                <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-semibold text-red-700">
                  {error}
                </div>
              ) : null}
            </div>
          ) : null}

          <div className="relative mt-8 sm:mt-10">
            <div className="pointer-events-none absolute inset-y-0 left-0 z-10 hidden w-24 bg-gradient-to-r from-brand-cream to-transparent lg:block" />
            <div className="pointer-events-none absolute inset-y-0 right-0 z-10 hidden w-24 bg-gradient-to-l from-brand-cream to-transparent lg:block" />

            <div
              aria-label={t("onboarding.plans", "Subscription plans")}
              className="flex snap-x snap-mandatory items-stretch gap-4 overflow-x-auto pb-5 pt-3 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
              onKeyDown={handleCarouselKeyDown}
              onScroll={handleCarouselScroll}
              ref={carouselRef}
              role="region"
              style={{
                paddingInline:
                  "max(1rem, calc((100% - min(86vw, 440px)) / 2))",
              }}
              tabIndex={0}
            >
              {SELF_SERVE_PLAN_ORDER.map((plan, index) => {
                const details = PLAN_DETAILS[plan];
                const presentation = planPresentation[plan];
                const Icon = presentation.icon;
                const pending = pendingPlan === plan;
                const selected = index === activeIndex;
                const planName = translatePlanText(details.name, locale);
                const planEyebrow =
                  plan === SubscriptionTier.Starter
                    ? t("onboarding.independent", presentation.eyebrow)
                    : plan === SubscriptionTier.Growth
                      ? t("onboarding.growing", presentation.eyebrow)
                      : plan === SubscriptionTier.Premium
                        ? t("onboarding.fullService", presentation.eyebrow)
                        : t("onboarding.agencies", presentation.eyebrow);

                return (
                  <article
                    aria-label={`${planName} ${t("onboarding.plan", "plan")}`}
                    className={`flex min-h-[460px] shrink-0 snap-center flex-col rounded-[1.75rem] border p-6 transition duration-300 sm:p-7 ${selected
                      ? "-translate-y-2 border-brand-navy bg-brand-navy text-white shadow-2xl shadow-brand-navy/20"
                      : "border-brand-charcoal/10 bg-white/90 text-brand-charcoal shadow-lg shadow-brand-charcoal/5"
                      }`}
                    data-selected={selected}
                    key={plan}
                    onClick={() => selectPlan(index)}
                    ref={(node) => {
                      cardRefs.current[index] = node;
                    }}
                    style={{ width: "min(86vw, 440px)" }}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <span
                        className={`grid size-11 place-items-center rounded-xl ${selected
                          ? "bg-brand-mint text-brand-navy"
                          : "bg-brand-mint/25 text-brand-navy"
                          }`}
                      >
                        <Icon className="size-5" />
                      </span>
                      {plan === popularPlan ? (
                        <span
                          className={`rounded-full px-3 py-1 text-[11px] font-bold uppercase tracking-wide ${selected
                            ? "bg-white/10 text-brand-mint"
                            : "bg-brand-mint/30 text-brand-navy"
                            }`}
                        >
                          {t("onboarding.popular", "Most popular")}
                        </span>
                      ) : null}
                    </div>

                    <p
                      className={`mt-7 text-[11px] font-bold uppercase tracking-[0.16em] ${selected ? "text-white/55" : "text-brand-charcoal/45"
                        }`}
                    >
                      {planEyebrow}
                    </p>
                    <h2 className={`mt-2 text-3xl font-bold ${selected ? "text-white" : "text-brand-navy"}`}>
                      {planName}
                    </h2>
                    {details.priceLabel ? (
                      <p className="mt-4 text-4xl font-bold tracking-tight">
                        {translatePlanText(details.priceLabel, locale)}
                      </p>
                    ) : (
                      <p className="mt-4 text-4xl font-bold tracking-tight sm:text-5xl">
                        ${details.price}
                        <span className={`ml-1 text-sm font-medium ${selected ? "text-white/50" : "text-brand-charcoal/45"}`}>
                          {t("onboarding.perMonth", "/month")}
                        </span>
                      </p>
                    )}
                    <p className={`mt-4 min-h-12 text-sm leading-6 ${selected ? "text-white/65" : "text-brand-charcoal/60"}`}>
                      {translatePlanText(details.headline, locale)}
                    </p>

                    <div className={`my-5 h-px ${selected ? "bg-white/10" : "bg-brand-charcoal/10"}`} />

                    <ul className="grid gap-2.5 text-sm">
                      {details.features.slice(0, 5).map((feature) => (
                        <li className="flex items-start gap-2.5" key={feature}>
                          <Check className={`mt-0.5 size-4 shrink-0 ${selected ? "text-brand-mint" : "text-emerald-600"}`} />
                          <span className={selected ? "text-white/80" : "text-brand-charcoal/75"}>
                            {translatePlanText(feature, locale)}
                          </span>
                        </li>
                      ))}
                    </ul>

                    <button
                      className={`mt-4 w-fit text-xs font-semibold underline underline-offset-4 transition hover:opacity-75 ${selected ? "text-white/65" : "text-brand-navy"}`}
                      onClick={(event) => {
                        event.stopPropagation();
                        selectPlan(index);
                        setFeaturesOpen(true);
                      }}
                      type="button"
                    >
                      {t("onboarding.seeAll", "See all")}{" "}
                      {details.features.length}{" "}
                      {t("onboarding.features", "features")}
                    </button>

                    <Button
                      className={`mt-auto h-12 w-full ${selected
                        ? "border-white bg-white !text-brand-navy hover:bg-brand-mint"
                        : "bg-brand-navy text-white"
                        }`}
                      disabled={Boolean(pendingPlan)}
                      onClick={(event) => {
                        event.stopPropagation();

                        if (!selected) {
                          selectPlan(index);
                          return;
                        }

                        void startCheckout(plan);
                      }}
                      type="button"
                      variant={selected ? "secondary" : "primary"}
                    >
                      {pending ? <Loader2 className="size-4 animate-spin" /> : null}
                      {selected
                        ? `${t("onboarding.choosePlan", "Choose")} ${planName}`
                        : `${t("onboarding.viewPlan", "View")} ${planName}`}
                      <ArrowRight className="size-4" />
                    </Button>
                  </article>
                );
              })}
            </div>
          </div>

          <div className="mx-auto flex w-full max-w-3xl items-center justify-between gap-4 px-4 pb-7">
            <button
              aria-label={t("onboarding.previous", "Previous plan")}
              className="grid size-11 place-items-center rounded-full border border-brand-charcoal/10 bg-white text-brand-navy shadow-sm transition hover:border-brand-navy/25 disabled:opacity-35"
              disabled={activeIndex === 0}
              onClick={() => selectPlan(activeIndex - 1)}
              type="button"
            >
              <ChevronLeft className="size-5" />
            </button>

            <div
              className="flex items-center gap-2"
              aria-label={`${t("onboarding.plan", "Plan")} ${activeIndex + 1} ${t("onboarding.of", "of")} ${SELF_SERVE_PLAN_ORDER.length}`}
            >
              {SELF_SERVE_PLAN_ORDER.map((plan, index) => (
                <button
                  aria-label={`${t("onboarding.show", "Show")} ${translatePlanText(PLAN_DETAILS[plan].name, locale)}`}
                  className={`h-2.5 rounded-full transition-all ${index === activeIndex
                    ? "w-8 bg-brand-navy"
                    : "w-2.5 bg-brand-charcoal/20 hover:bg-brand-charcoal/35"
                    }`}
                  key={plan}
                  onClick={() => selectPlan(index)}
                  type="button"
                />
              ))}
            </div>

            <button
              aria-label={t("onboarding.next", "Next plan")}
              className="grid size-11 place-items-center rounded-full border border-brand-charcoal/10 bg-white text-brand-navy shadow-sm transition hover:border-brand-navy/25 disabled:opacity-35"
              disabled={activeIndex === SELF_SERVE_PLAN_ORDER.length - 1}
              onClick={() => selectPlan(activeIndex + 1)}
              type="button"
            >
              <ChevronRight className="size-5" />
            </button>
          </div>
        </section>
      </div>

      {featuresOpen ? (
        <div className="fixed inset-0 z-50 grid place-items-center p-4 sm:p-6">
          <button
            aria-label={t(
              "onboarding.closeFeatures",
              "Close plan features",
            )}
            className="absolute inset-0 bg-brand-charcoal/65 backdrop-blur-sm"
            onClick={() => setFeaturesOpen(false)}
            type="button"
          />
          <section
            aria-labelledby="plan-features-title"
            aria-modal="true"
            className="relative max-h-[88vh] w-full max-w-3xl overflow-y-auto rounded-3xl bg-white p-5 shadow-2xl sm:p-8"
            role="dialog"
          >
            <button
              aria-label={t(
                "onboarding.closeFeatures",
                "Close plan features",
              )}
              className="absolute right-4 top-4 grid size-10 place-items-center rounded-full border border-brand-charcoal/10 text-brand-charcoal transition hover:bg-brand-cream"
              onClick={() => setFeaturesOpen(false)}
              type="button"
            >
              <X className="size-5" />
            </button>
            <p className="text-xs font-bold uppercase tracking-[0.16em] text-brand-navy">
              {t("onboarding.everything", "Everything included")}
            </p>
            <h2 id="plan-features-title" className="mt-2 pr-12 text-3xl font-bold text-brand-navy">
              {translatePlanText(activeDetails.name, locale)}
            </h2>
            <p className="mt-2 max-w-2xl text-sm leading-6 text-brand-charcoal/60">
              {translatePlanText(activeDetails.headline, locale)}
            </p>
            <div className="mt-6 grid gap-3 sm:grid-cols-2">
              {activeDetails.features.map((feature) => (
                <div className="flex items-start gap-3 rounded-xl bg-brand-cream p-3 text-sm font-medium text-brand-charcoal/75" key={feature}>
                  <span className="grid size-6 shrink-0 place-items-center rounded-full bg-brand-mint/45 text-brand-navy">
                    <Check className="size-3.5" />
                  </span>
                  {translatePlanText(feature, locale)}
                </div>
              ))}
            </div>
            <Button
              className="mt-7 w-full sm:w-auto"
              disabled={Boolean(pendingPlan)}
              onClick={() => {
                void startCheckout(activePlan);
              }}
              type="button"
            >
              {pendingPlan === activePlan ? (
                <Loader2 className="size-4 animate-spin" />
              ) : null}
              {`${t("onboarding.choosePlan", "Choose")} ${translatePlanText(activeDetails.name, locale)}`}
              <ArrowRight className="size-4" />
            </Button>
          </section>
        </div>
      ) : null}
    </main>
  );
}
