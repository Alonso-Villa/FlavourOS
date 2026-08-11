"use client";

import { useAuth } from "@/components/auth/auth-provider";
import { useLocale } from "@/components/i18n/locale-provider";
import { Badge } from "@/components/ui/badge";
import { Button, ButtonLink } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import {
  Restaurant,
  RestaurantPaymentMode,
  StripeConnectStatus,
} from "@/types";
import {
  AlertTriangle,
  ArrowUpRight,
  CheckCircle2,
  CreditCard,
  Loader2,
  RefreshCw,
  ShieldCheck,
  WalletCards,
} from "lucide-react";
import { useCallback, useEffect, useState } from "react";

type ConnectViewState = {
  status: StripeConnectStatus;
  chargesEnabled: boolean;
  payoutsEnabled: boolean;
  detailsSubmitted: boolean;
  currentlyDue: string[];
  pastDue: string[];
  disabledReason: string | null;
  paymentsEnabled: boolean;
  acceptTips: boolean;
  paymentMode: RestaurantPaymentMode;
  testMode: boolean;
  accountLast4: string;
};

type SettingsPatch = Partial<
  Pick<
    ConnectViewState,
    "paymentsEnabled" | "acceptTips" | "paymentMode"
  >
>;

class ConnectApiError extends Error {
  code: string;
  status: number;

  constructor(message: string, code: string, status: number) {
    super(message);
    this.name = "ConnectApiError";
    this.code = code;
    this.status = status;
  }
}

const connectStatuses = new Set<StripeConnectStatus>([
  "not_connected",
  "onboarding_started",
  "requirements_due",
  "pending_verification",
  "active",
  "restricted",
  "disabled",
]);

const paymentModes = new Set<RestaurantPaymentMode>([
  "pay_online_required",
  "pay_online_optional",
  "pay_at_restaurant",
]);

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object"
    ? (value as Record<string, unknown>)
    : null;
}

function stringArray(value: unknown) {
  return Array.isArray(value)
    ? value.filter((item): item is string => typeof item === "string")
    : [];
}

function booleanValue(value: unknown, fallback: boolean) {
  return typeof value === "boolean" ? value : fallback;
}

function stringValue(value: unknown, fallback = "") {
  return typeof value === "string" ? value : fallback;
}

function initialConnectState(restaurant: Restaurant): ConnectViewState {
  const connect = restaurant.stripeConnect;
  const accountId = connect?.accountId || "";

  return {
    status: connect?.status || "not_connected",
    chargesEnabled: Boolean(connect?.chargesEnabled),
    payoutsEnabled: Boolean(connect?.payoutsEnabled),
    detailsSubmitted: Boolean(connect?.detailsSubmitted),
    currentlyDue: connect?.currentlyDue || [],
    pastDue: connect?.pastDue || [],
    disabledReason: connect?.disabledReason || null,
    paymentsEnabled: Boolean(connect?.paymentsEnabled),
    acceptTips: Boolean(connect?.acceptTips),
    paymentMode:
      restaurant.ordering?.paymentMode ||
      (connect?.paymentsEnabled
        ? "pay_online_required"
        : "pay_at_restaurant"),
    testMode: Boolean(connect?.testMode),
    accountLast4: accountId ? accountId.slice(-4) : "",
  };
}

function normalizeConnectPayload(
  payload: unknown,
  fallback: ConnectViewState,
): ConnectViewState {
  const root = asRecord(payload);
  const data = asRecord(root?.data) || root;
  const connect =
    asRecord(data?.stripeConnect) ||
    asRecord(data?.connect) ||
    data ||
    {};
  const ordering =
    asRecord(data?.ordering) ||
    asRecord(connect.ordering) ||
    {};
  const rawStatus = stringValue(connect.status, fallback.status);
  const rawPaymentMode = stringValue(
    ordering.paymentMode ?? connect.paymentMode,
    fallback.paymentMode,
  );
  const accountHint = stringValue(
    connect.accountIdLast4 ??
      connect.accountLast4 ??
      connect.accountHint ??
      connect.accountId,
    fallback.accountLast4,
  );

  return {
    status: connectStatuses.has(rawStatus as StripeConnectStatus)
      ? (rawStatus as StripeConnectStatus)
      : fallback.status,
    chargesEnabled: booleanValue(
      connect.chargesEnabled,
      fallback.chargesEnabled,
    ),
    payoutsEnabled: booleanValue(
      connect.payoutsEnabled,
      fallback.payoutsEnabled,
    ),
    detailsSubmitted: booleanValue(
      connect.detailsSubmitted,
      fallback.detailsSubmitted,
    ),
    currentlyDue:
      connect.currentlyDue === undefined
        ? fallback.currentlyDue
        : stringArray(connect.currentlyDue),
    pastDue:
      connect.pastDue === undefined
        ? fallback.pastDue
        : stringArray(connect.pastDue),
    disabledReason:
      connect.disabledReason === undefined
        ? fallback.disabledReason
        : stringValue(connect.disabledReason) || null,
    paymentsEnabled: booleanValue(
      connect.paymentsEnabled,
      fallback.paymentsEnabled,
    ),
    acceptTips: booleanValue(connect.acceptTips, fallback.acceptTips),
    paymentMode: paymentModes.has(rawPaymentMode as RestaurantPaymentMode)
      ? (rawPaymentMode as RestaurantPaymentMode)
      : fallback.paymentMode,
    testMode: booleanValue(
      connect.testMode,
      typeof connect.livemode === "boolean"
        ? !connect.livemode
        : fallback.testMode,
    ),
    accountLast4: accountHint ? accountHint.slice(-4) : "",
  };
}

function extractApiError(
  payload: unknown,
  status: number,
  locale: "en" | "es",
) {
  const root = asRecord(payload);
  const nested = asRecord(root?.error);
  const code = stringValue(nested?.code ?? root?.code, "INTERNAL_ERROR");
  const fallback =
    locale === "es"
      ? "No se pudo actualizar la configuración de pagos."
      : "Payment settings could not be updated.";
  const suppliedMessage = stringValue(
    nested?.message ??
      (typeof root?.error === "string" ? root.error : undefined) ??
      root?.message,
  );
  const safeMessages: Record<string, { en: string; es: string }> = {
    UNAUTHENTICATED: {
      en: "Sign in again to manage payment settings.",
      es: "Vuelve a iniciar sesión para administrar los pagos.",
    },
    FORBIDDEN: {
      en: "You do not have permission to manage restaurant payments.",
      es: "No tienes permiso para administrar los pagos del restaurante.",
    },
    PREMIUM_REQUIRED: {
      en: "Upgrade to Premium to activate online payments.",
      es: "Mejora a Premium para activar los pagos en línea.",
    },
    PAYMENTS_NOT_CONFIGURED: {
      en: "Finish Stripe setup before enabling online payments.",
      es: "Completa la configuración de Stripe antes de activar los pagos.",
    },
    STRIPE_ERROR: {
      en: "Stripe is temporarily unavailable. Try again in a moment.",
      es: "Stripe no está disponible temporalmente. Inténtalo de nuevo.",
    },
  };
  const translated = safeMessages[code]?.[locale];

  return new ConnectApiError(
    translated || (status < 500 && suppliedMessage) || fallback,
    code,
    status,
  );
}

function extractUrl(payload: unknown) {
  const root = asRecord(payload);
  const data = asRecord(root?.data);

  return stringValue(data?.url ?? root?.url);
}

function requirementLabel(value: string) {
  return value
    .split(".")
    .at(-1)!
    .replaceAll("_", " ")
    .replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function ToggleRow({
  checked,
  disabled,
  title,
  description,
  onChange,
}: {
  checked: boolean;
  disabled: boolean;
  title: string;
  description: string;
  onChange: (checked: boolean) => void;
}) {
  return (
    <label className="flex cursor-pointer items-start justify-between gap-5 rounded-lg border border-brand-charcoal/10 bg-white p-4">
      <span>
        <span className="block font-semibold text-brand-charcoal">{title}</span>
        <span className="mt-1 block text-sm leading-6 text-brand-charcoal/60">
          {description}
        </span>
      </span>
      <span className="relative mt-0.5 inline-flex shrink-0">
        <input
          checked={checked}
          className="peer sr-only"
          disabled={disabled}
          onChange={(event) => onChange(event.target.checked)}
          type="checkbox"
        />
        <span className="h-7 w-12 rounded-full bg-brand-charcoal/15 transition peer-checked:bg-brand-navy peer-focus-visible:ring-2 peer-focus-visible:ring-brand-mint peer-focus-visible:ring-offset-2 peer-disabled:cursor-not-allowed peer-disabled:opacity-50" />
        <span className="pointer-events-none absolute left-1 top-1 size-5 rounded-full bg-white shadow-sm transition peer-checked:translate-x-5" />
      </span>
    </label>
  );
}

export function PaymentSetupCard({
  restaurant,
  eligible,
}: {
  restaurant: Restaurant;
  eligible: boolean;
}) {
  const { user } = useAuth();
  const { locale } = useLocale();
  const [connect, setConnect] = useState(() => initialConnectState(restaurant));
  const [loading, setLoading] = useState(eligible);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<ConnectApiError | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const callApi = useCallback(
    async (path: string, init?: RequestInit) => {
      if (!user) {
        throw new ConnectApiError(
          locale === "es"
            ? "Inicia sesión para administrar los pagos."
            : "Sign in to manage payments.",
          "UNAUTHENTICATED",
          401,
        );
      }

      const token = await user.getIdToken();
      const response = await fetch(path, {
        ...init,
        headers: {
          ...(init?.body ? { "Content-Type": "application/json" } : {}),
          ...init?.headers,
          Authorization: `Bearer ${token}`,
        },
      });
      const payload = (await response.json().catch(() => null)) as unknown;

      if (!response.ok) {
        throw extractApiError(payload, response.status, locale);
      }

      return payload;
    },
    [locale, user],
  );

  const refreshStatus = useCallback(
    async (showSpinner = true) => {
      if (!eligible) {
        setLoading(false);
        return;
      }

      if (showSpinner) {
        setLoading(true);
      }
      setError(null);

      try {
        const payload = await callApi(
          `/api/stripe/connect/status?restaurantId=${encodeURIComponent(restaurant.id)}`,
        );
        setConnect((current) => normalizeConnectPayload(payload, current));
      } catch (caught) {
        setError(
          caught instanceof ConnectApiError
            ? caught
            : new ConnectApiError(
                locale === "es"
                  ? "No se pudo cargar el estado de Stripe."
                  : "Stripe status could not be loaded.",
                "INTERNAL_ERROR",
                500,
              ),
        );
      } finally {
        setLoading(false);
      }
    },
    [callApi, eligible, locale, restaurant.id],
  );

  useEffect(() => {
    let cancelled = false;

    queueMicrotask(() => {
      if (!cancelled) {
        void refreshStatus();
      }
    });

    return () => {
      cancelled = true;
    };
  }, [refreshStatus]);

  async function openStripeFlow(
    action: "account" | "onboarding-link" | "login-link",
  ) {
    setBusy(action);
    setError(null);
    setNotice(null);

    try {
      const payload = await callApi(`/api/stripe/connect/${action}`, {
        method: "POST",
        body: JSON.stringify({ restaurantId: restaurant.id }),
      });
      const url = extractUrl(payload);

      if (!url) {
        throw new ConnectApiError(
          locale === "es"
            ? "Stripe no devolvió un enlace seguro. Inténtalo de nuevo."
            : "Stripe did not return a secure link. Try again.",
          "STRIPE_ERROR",
          502,
        );
      }

      window.location.assign(url);
    } catch (caught) {
      setError(
        caught instanceof ConnectApiError
          ? caught
          : new ConnectApiError(
              locale === "es"
                ? "No se pudo abrir Stripe."
                : "Stripe could not be opened.",
              "STRIPE_ERROR",
              500,
            ),
      );
      setBusy(null);
    }
  }

  async function updateSettings(patch: SettingsPatch) {
    if (
      patch.paymentsEnabled === false &&
      connect.paymentsEnabled &&
      !window.confirm(
        locale === "es"
          ? "¿Desactivar los pagos en línea? Los nuevos pedidos usarán el modo de pago seleccionado."
          : "Disable online payments? New orders will use the selected payment mode.",
      )
    ) {
      return;
    }

    setBusy("settings");
    setError(null);
    setNotice(null);

    try {
      const payload = await callApi("/api/stripe/connect/settings", {
        method: "POST",
        body: JSON.stringify({
          restaurantId: restaurant.id,
          ...patch,
        }),
      });
      setConnect((current) =>
        normalizeConnectPayload(payload, { ...current, ...patch }),
      );
      setNotice(
        locale === "es"
          ? "Configuración de pagos actualizada."
          : "Payment settings updated.",
      );
    } catch (caught) {
      setError(
        caught instanceof ConnectApiError
          ? caught
          : new ConnectApiError(
              locale === "es"
                ? "No se pudo guardar la configuración."
                : "Settings could not be saved.",
              "INTERNAL_ERROR",
              500,
            ),
      );
    } finally {
      setBusy(null);
    }
  }

  const requirementItems = Array.from(
    new Set([...connect.pastDue, ...connect.currentlyDue]),
  ).slice(0, 4);
  const isPermissionError =
    error?.code === "FORBIDDEN" || error?.code === "UNAUTHENTICATED";
  const isActive =
    connect.status === "active" &&
    connect.chargesEnabled &&
    connect.payoutsEnabled;
  const needsAttention =
    connect.status === "restricted" ||
    connect.status === "disabled" ||
    (connect.chargesEnabled && !connect.payoutsEnabled);

  return (
    <section
      aria-labelledby="payments-payouts-title"
      className="overflow-hidden rounded-xl border border-brand-charcoal/10 bg-white shadow-sm shadow-brand-charcoal/5"
    >
      <div className="flex flex-col gap-4 border-b border-brand-charcoal/10 bg-brand-navy px-5 py-5 text-white sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3">
          <span className="grid size-11 shrink-0 place-items-center rounded-lg bg-brand-mint text-brand-navy">
            <WalletCards className="size-5" />
          </span>
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.16em] text-brand-mint">
              {locale === "es" ? "Stripe Connect" : "Stripe Connect"}
            </p>
            <h2 id="payments-payouts-title" className="mt-1 text-xl font-semibold">
              {locale === "es" ? "Pagos y depósitos" : "Payments and payouts"}
            </h2>
            <p className="mt-1 max-w-2xl text-sm leading-6 text-white/70">
              {locale === "es"
                ? "Acepta pagos seguros desde la mesa y recibe depósitos automáticos con Stripe."
                : "Accept secure table payments and receive automatic payouts with Stripe."}
            </p>
          </div>
        </div>
        {eligible && !loading && connect.status !== "not_connected" ? (
          <div className="flex flex-wrap items-center gap-2">
            <Badge
              className={cn(
                "border-white/15 text-white",
                connect.testMode ? "bg-amber-500/25" : "bg-emerald-500/25",
              )}
            >
              {connect.testMode
                ? locale === "es"
                  ? "Modo de prueba"
                  : "Test mode"
                : locale === "es"
                  ? "Modo real"
                  : "Live mode"}
            </Badge>
            {connect.accountLast4 ? (
              <Badge className="border-white/15 bg-white/10 text-white">
                Stripe •••• {connect.accountLast4}
              </Badge>
            ) : null}
          </div>
        ) : null}
      </div>

      <div className="p-5">
        {!eligible ? (
          <div className="grid gap-4 sm:grid-cols-[1fr_auto] sm:items-center">
            <div>
              <h3 className="text-lg font-semibold text-brand-charcoal">
                {locale === "es" ? "Pagos y depósitos" : "Payments and payouts"}
              </h3>
              <p className="mt-1 max-w-2xl text-sm leading-6 text-brand-charcoal/60">
                {locale === "es"
                  ? "Acepta pagos seguros desde la mesa y recibe depósitos automáticos con Stripe."
                  : "Accept secure table payments and receive automatic payouts with Stripe."}
              </p>
            </div>
            <ButtonLink href="/dashboard/billing">
              {locale === "es" ? "Mejorar a Premium" : "Upgrade to Premium"}
              <ArrowUpRight className="size-4" />
            </ButtonLink>
          </div>
        ) : loading ? (
          <div
            aria-live="polite"
            className="grid gap-3"
            role="status"
          >
            <div className="h-5 w-48 animate-pulse rounded bg-brand-charcoal/10" />
            <div className="h-4 max-w-xl animate-pulse rounded bg-brand-charcoal/10" />
            <div className="h-11 w-40 animate-pulse rounded-lg bg-brand-charcoal/10" />
            <span className="sr-only">
              {locale === "es"
                ? "Cargando el estado de pagos"
                : "Loading payment status"}
            </span>
          </div>
        ) : isPermissionError ? (
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h3 className="font-semibold text-brand-charcoal">
                {locale === "es"
                  ? "Permiso de pagos requerido"
                  : "Payment permission required"}
              </h3>
              <p className="mt-1 text-sm leading-6 text-brand-charcoal/60">
                {error?.message}
              </p>
            </div>
            <Button variant="secondary" onClick={() => void refreshStatus()}>
              <RefreshCw className="size-4" />
              {locale === "es" ? "Volver a intentar" : "Try again"}
            </Button>
          </div>
        ) : error && connect.status === "not_connected" ? (
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h3 className="font-semibold text-brand-charcoal">
                {locale === "es"
                  ? "No se pudo cargar Stripe"
                  : "Stripe could not be loaded"}
              </h3>
              <p className="mt-1 text-sm leading-6 text-brand-charcoal/60">
                {error.message}
              </p>
            </div>
            <Button variant="secondary" onClick={() => void refreshStatus()}>
              <RefreshCw className="size-4" />
              {locale === "es" ? "Volver a intentar" : "Try again"}
            </Button>
          </div>
        ) : connect.status === "not_connected" ? (
          <div className="grid gap-5 sm:grid-cols-[1fr_auto] sm:items-center">
            <div>
              <h3 className="text-lg font-semibold text-brand-charcoal">
                {locale === "es" ? "Configura los pagos" : "Set up payments"}
              </h3>
              <p className="mt-1 max-w-2xl text-sm leading-6 text-brand-charcoal/60">
                {locale === "es"
                  ? "Conecta tu restaurante con Stripe para aceptar tarjetas y billeteras digitales desde los pedidos de mesa."
                  : "Connect your restaurant with Stripe to accept card and wallet payments from table orders."}
              </p>
              <p className="mt-2 flex items-start gap-2 text-xs leading-5 text-brand-charcoal/50">
                <ShieldCheck className="mt-0.5 size-4 shrink-0 text-brand-navy" />
                {locale === "es"
                  ? "Stripe verifica tu negocio de forma segura y deposita los fondos directamente en tu cuenta bancaria."
                  : "Stripe securely verifies your business and sends payouts directly to your bank account."}
              </p>
            </div>
            <Button
              disabled={busy === "account"}
              onClick={() => void openStripeFlow("account")}
            >
              {busy === "account" ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <CreditCard className="size-4" />
              )}
              {locale === "es" ? "Conectar con Stripe" : "Connect with Stripe"}
            </Button>
          </div>
        ) : connect.status === "pending_verification" && !needsAttention ? (
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h3 className="flex items-center gap-2 text-lg font-semibold text-brand-charcoal">
                <Loader2 className="size-5 animate-spin text-brand-navy" />
                {locale === "es"
                  ? "Verificación en curso"
                  : "Verification in progress"}
              </h3>
              <p className="mt-1 max-w-2xl text-sm leading-6 text-brand-charcoal/60">
                {locale === "es"
                  ? "Stripe está revisando la información de tu negocio. Los pagos se activarán al completar la verificación."
                  : "Stripe is reviewing your business details. Payments will activate when verification is complete."}
              </p>
            </div>
            <Button
              disabled={busy === "refresh"}
              variant="secondary"
              onClick={async () => {
                setBusy("refresh");
                await refreshStatus(false);
                setBusy(null);
              }}
            >
              {busy === "refresh" ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <RefreshCw className="size-4" />
              )}
              {locale === "es" ? "Actualizar estado" : "Refresh status"}
            </Button>
          </div>
        ) : needsAttention ? (
          <div className="grid gap-5 sm:grid-cols-[1fr_auto] sm:items-start">
            <div>
              <h3 className="flex items-center gap-2 text-lg font-semibold text-brand-charcoal">
                <AlertTriangle className="size-5 text-amber-600" />
                {locale === "es"
                  ? "Los pagos requieren atención"
                  : "Payments need attention"}
              </h3>
              <p className="mt-1 max-w-2xl text-sm leading-6 text-brand-charcoal/60">
                {locale === "es"
                  ? "Stripe necesita información adicional para activar o mantener los pagos y depósitos."
                  : "Stripe needs additional information to activate or maintain payments and payouts."}
              </p>
              {requirementItems.length ? (
                <ul className="mt-3 grid gap-1 text-sm text-brand-charcoal/60 sm:grid-cols-2">
                  {requirementItems.map((item) => (
                    <li className="flex items-center gap-2" key={item}>
                      <span className="size-1.5 rounded-full bg-amber-500" />
                      {requirementLabel(item)}
                    </li>
                  ))}
                </ul>
              ) : null}
            </div>
            <div className="flex flex-wrap gap-2 sm:justify-end">
              <Button
                disabled={busy === "onboarding-link"}
                onClick={() => void openStripeFlow("onboarding-link")}
              >
                {busy === "onboarding-link" ? (
                  <Loader2 className="size-4 animate-spin" />
                ) : (
                  <ArrowUpRight className="size-4" />
                )}
                {locale === "es" ? "Resolver con Stripe" : "Resolve with Stripe"}
              </Button>
              <Button
                variant="secondary"
                onClick={() => void refreshStatus(false)}
              >
                <RefreshCw className="size-4" />
                {locale === "es" ? "Actualizar" : "Refresh"}
              </Button>
            </div>
          </div>
        ) : !isActive ? (
          <div className="grid gap-5 sm:grid-cols-[1fr_auto] sm:items-start">
            <div>
              <h3 className="text-lg font-semibold text-brand-charcoal">
                {locale === "es"
                  ? "Finaliza la configuración de pagos"
                  : "Finish payment setup"}
              </h3>
              <p className="mt-1 max-w-2xl text-sm leading-6 text-brand-charcoal/60">
                {locale === "es"
                  ? "Stripe necesita información adicional de tu negocio antes de aceptar pagos."
                  : "Stripe needs additional business information before your restaurant can accept payments."}
              </p>
              {requirementItems.length ? (
                <ul className="mt-3 grid gap-1 text-sm text-brand-charcoal/60 sm:grid-cols-2">
                  {requirementItems.map((item) => (
                    <li className="flex items-center gap-2" key={item}>
                      <span className="size-1.5 rounded-full bg-brand-navy" />
                      {requirementLabel(item)}
                    </li>
                  ))}
                </ul>
              ) : null}
            </div>
            <div className="flex flex-wrap gap-2 sm:justify-end">
              <Button
                disabled={busy === "onboarding-link"}
                onClick={() => void openStripeFlow("onboarding-link")}
              >
                {busy === "onboarding-link" ? (
                  <Loader2 className="size-4 animate-spin" />
                ) : (
                  <ArrowUpRight className="size-4" />
                )}
                {locale === "es" ? "Continuar configuración" : "Continue setup"}
              </Button>
              <Button
                variant="secondary"
                onClick={() => void refreshStatus(false)}
              >
                <RefreshCw className="size-4" />
                {locale === "es" ? "Actualizar estado" : "Refresh status"}
              </Button>
            </div>
          </div>
        ) : (
          <div className="grid gap-5">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
              <div>
                <h3 className="flex items-center gap-2 text-lg font-semibold text-brand-charcoal">
                  <CheckCircle2 className="size-5 text-emerald-600" />
                  {locale === "es"
                    ? "Pagos en línea activos"
                    : "Online payments active"}
                </h3>
                <div className="mt-3 flex flex-wrap gap-2">
                  <Badge className="bg-emerald-50 text-emerald-700">
                    {locale === "es" ? "Pagos activados" : "Payments enabled"}
                  </Badge>
                  <Badge className="bg-emerald-50 text-emerald-700">
                    {locale === "es" ? "Depósitos activados" : "Payouts enabled"}
                  </Badge>
                  <Badge>{locale === "es" ? "Stripe conectado" : "Stripe connected"}</Badge>
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button
                  disabled={busy === "login-link"}
                  variant="secondary"
                  onClick={() => void openStripeFlow("login-link")}
                >
                  {busy === "login-link" ? (
                    <Loader2 className="size-4 animate-spin" />
                  ) : (
                    <ArrowUpRight className="size-4" />
                  )}
                  {locale === "es"
                    ? "Abrir configuración de pagos"
                    : "Open payment settings"}
                </Button>
                <Button
                  variant="ghost"
                  onClick={() => void refreshStatus(false)}
                >
                  <RefreshCw className="size-4" />
                  {locale === "es" ? "Actualizar" : "Refresh"}
                </Button>
              </div>
            </div>

            <div className="grid gap-3 lg:grid-cols-2">
              <ToggleRow
                checked={connect.paymentsEnabled}
                description={
                  locale === "es"
                    ? "Permite que los clientes paguen antes de enviar el pedido desde el QR de la mesa."
                    : "Allow guests ordering from a table QR code to pay before submitting the order."
                }
                disabled={busy === "settings"}
                onChange={(checked) =>
                  void updateSettings({ paymentsEnabled: checked })
                }
                title={
                  locale === "es"
                    ? "Pagos de mesa en línea"
                    : "Online table payments"
                }
              />
              <ToggleRow
                checked={connect.acceptTips}
                description={
                  locale === "es"
                    ? "Permite que los clientes agreguen una propina durante el pago."
                    : "Let guests add a tip during checkout."
                }
                disabled={busy === "settings"}
                onChange={(checked) =>
                  void updateSettings({ acceptTips: checked })
                }
                title={locale === "es" ? "Propinas" : "Tips"}
              />
            </div>

            <label className="grid gap-2 rounded-lg border border-brand-charcoal/10 bg-brand-cream/45 p-4 text-sm font-semibold text-brand-charcoal">
              {locale === "es" ? "Modo de pago de pedidos" : "Order payment mode"}
              <select
                className="h-11 rounded-lg border border-brand-charcoal/10 bg-white px-3 text-sm outline-none focus:border-brand-navy focus:ring-4 focus:ring-brand-mint/35 disabled:opacity-50"
                disabled={busy === "settings"}
                onChange={(event) =>
                  void updateSettings({
                    paymentMode: event.target.value as RestaurantPaymentMode,
                  })
                }
                value={connect.paymentMode}
              >
                <option value="pay_online_required">
                  {locale === "es"
                    ? "Pago en línea obligatorio"
                    : "Online payment required"}
                </option>
                <option value="pay_online_optional">
                  {locale === "es"
                    ? "Pago en línea opcional"
                    : "Online payment optional"}
                </option>
                <option value="pay_at_restaurant">
                  {locale === "es"
                    ? "Pagar en el restaurante"
                    : "Pay at restaurant"}
                </option>
              </select>
            </label>

            <div className="grid gap-3 rounded-lg bg-brand-cream p-4 text-sm text-brand-charcoal/65 sm:grid-cols-2">
              <div>
                <p className="font-semibold text-brand-charcoal">
                  {locale === "es" ? "Métodos de pago" : "Payment methods"}
                </p>
                <p className="mt-1 leading-6">
                  {locale === "es"
                    ? "Stripe administra tarjetas, Apple Pay, Google Pay y Link."
                    : "Cards, Apple Pay, Google Pay, and Link are managed through Stripe."}
                </p>
              </div>
              <div>
                <p className="font-semibold text-brand-charcoal">
                  {locale === "es" ? "Depósitos" : "Payouts"}
                </p>
                <p className="mt-1 leading-6">
                  {locale === "es"
                    ? "Stripe administra de forma segura los tiempos de depósito y los datos bancarios."
                    : "Payout timing and bank details are securely managed through Stripe."}
                </p>
              </div>
            </div>
          </div>
        )}

        {error && connect.status !== "not_connected" && !isPermissionError ? (
          <p
            aria-live="assertive"
            className="mt-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm font-semibold text-red-700"
            role="alert"
          >
            {error.message}
          </p>
        ) : null}
        {notice ? (
          <p
            aria-live="polite"
            className="mt-4 rounded-lg border border-brand-mint bg-brand-mint/20 px-4 py-3 text-sm font-semibold text-brand-navy"
            role="status"
          >
            {notice}
          </p>
        ) : null}
      </div>
    </section>
  );
}
