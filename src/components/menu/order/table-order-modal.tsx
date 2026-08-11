"use client";

import {
  Elements,
  ExpressCheckoutElement,
  PaymentElement,
  useElements,
  useStripe,
} from "@stripe/react-stripe-js";
import {
  AlertCircle,
  CheckCircle2,
  ChevronLeft,
  Loader2,
  LockKeyhole,
  Minus,
  Plus,
  ReceiptText,
  Trash2,
  X,
} from "lucide-react";
import { useSearchParams } from "next/navigation";
import {
  FormEvent,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import { useLocale } from "@/components/i18n/locale-provider";
import { trackAnalyticsEvent } from "@/lib/analytics/track";
import {
  calculateOrderAmounts,
  formatMinorCurrency,
  toMinorUnits,
  type TipSelection,
} from "@/lib/orders/money";
import { getStripePromiseForConnectedAccount } from "@/lib/stripe/client";
import {
  Dish,
  OrderAmounts,
  Restaurant,
  RestaurantPaymentMode,
} from "@/types";

export type PublicCartItem = {
  dishId: string;
  quantity: number;
};

type CheckoutStep =
  | "review"
  | "preparing"
  | "payment"
  | "processing"
  | "confirmation";

type CheckoutResponse = {
  orderId: string;
  orderNumber: string;
  orderAccessToken: string;
  table: {
    id: string;
    label: string;
  };
  amounts: OrderAmounts;
  connectedAccountId: string;
  clientSecret: string;
  items: Array<{
    dishId: string;
    name: string;
    quantity: number;
    unitPrice: number;
    lineTotal: number;
  }>;
};

type PendingCheckout = Omit<CheckoutResponse, "clientSecret"> & {
  createdAt: number;
};

type OrderStatusResponse = {
  paymentStatus: string;
  fulfillmentStatus: string;
  orderNumber: string;
  tableLabel: string;
  amounts: OrderAmounts | null;
};

function asRecord(value: unknown) {
  return value && typeof value === "object"
    ? (value as Record<string, unknown>)
    : null;
}

function safeApiMessage(payload: unknown, locale: "en" | "es") {
  const root = asRecord(payload);
  const error = asRecord(root?.error);
  const code = typeof error?.code === "string" ? error.code : "INTERNAL_ERROR";
  const messages: Record<string, { en: string; es: string }> = {
    TABLE_NOT_FOUND: {
      en: "This table QR code is no longer valid.",
      es: "Este código QR de mesa ya no es válido.",
    },
    TABLE_INACTIVE: {
      en: "This table QR code is no longer active.",
      es: "Este código QR de mesa ya no está activo.",
    },
    ITEM_UNAVAILABLE: {
      en: "An item is no longer available. Review your order.",
      es: "Un artículo ya no está disponible. Revisa tu pedido.",
    },
    INVALID_MODIFIERS: {
      en: "An item option changed. Review your order.",
      es: "Una opción cambió. Revisa tu pedido.",
    },
    ORDER_TOTAL_CHANGED: {
      en: "The order total changed. Review the updated total.",
      es: "El total cambió. Revisa el total actualizado.",
    },
    RATE_LIMITED: {
      en: "Too many checkout attempts. Wait a moment and try again.",
      es: "Demasiados intentos de pago. Espera un momento e inténtalo de nuevo.",
    },
    PAYMENTS_DISABLED: {
      en: "Online payment is temporarily unavailable.",
      es: "El pago en línea no está disponible temporalmente.",
    },
    PAYMENTS_NOT_CONFIGURED: {
      en: "Online payment is temporarily unavailable.",
      es: "El pago en línea no está disponible temporalmente.",
    },
    STRIPE_ERROR: {
      en: "Secure checkout could not be prepared. Try again.",
      es: "No se pudo preparar el pago seguro. Inténtalo de nuevo.",
    },
    INVALID_REQUEST: {
      en: "Review your order information and try again.",
      es: "Revisa la información del pedido e inténtalo de nuevo.",
    },
  };

  return (
    messages[code]?.[locale] ||
    (locale === "es"
      ? "No se pudo preparar el pago en línea."
      : "Online checkout could not be prepared.")
  );
}

function checkoutStorageKey(slug: string, tableReference: string) {
  return `flavouros.checkout.${slug}.${tableReference}`;
}

function createRequestId() {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return crypto.randomUUID();
  }

  return `${Date.now()}-${Math.random().toString(36).slice(2)}-${Math.random()
    .toString(36)
    .slice(2)}`;
}

function PaymentForm({
  amount,
  currency,
  locale,
  returnUrl,
  onBack,
  onProcessing,
  onError,
  onPaymentMethodShown,
}: {
  amount: number;
  currency: string;
  locale: "en" | "es";
  returnUrl: string;
  onBack: () => void;
  onProcessing: () => void;
  onError: (message: string) => void;
  onPaymentMethodShown: () => void;
}) {
  const stripe = useStripe();
  const elements = useElements();
  const [submitting, setSubmitting] = useState(false);

  const confirm = useCallback(
    async (validate: boolean) => {
      if (!stripe || !elements || submitting) {
        return;
      }

      setSubmitting(true);
      onError("");

      if (validate) {
        const submission = await elements.submit();

        if (submission.error) {
          onError(
            submission.error.message ||
              (locale === "es"
                ? "Revisa la información de pago."
                : "Review your payment information."),
          );
          setSubmitting(false);
          return;
        }
      }

      const result = await stripe.confirmPayment({
        elements,
        confirmParams: { return_url: returnUrl },
        redirect: "if_required",
      });

      if (result.error) {
        onError(
          result.error.message ||
            (locale === "es"
              ? "No se pudo completar el pago. Prueba otro método."
              : "Your payment could not be completed. Try another method."),
        );
        setSubmitting(false);
        return;
      }

      onProcessing();
    },
    [
      elements,
      locale,
      onError,
      onProcessing,
      returnUrl,
      stripe,
      submitting,
    ],
  );

  function submit(event: FormEvent) {
    event.preventDefault();
    void confirm(true);
  }

  return (
    <form className="grid gap-5" onSubmit={submit}>
      <div>
        <p className="mb-2 text-xs font-bold uppercase tracking-[0.16em] text-brand-charcoal/50">
          {locale === "es" ? "Pago rápido" : "Express checkout"}
        </p>
        <ExpressCheckoutElement
          onConfirm={() => {
            void confirm(false);
          }}
          options={{
            buttonHeight: 48,
            buttonType: {
              applePay: "plain",
              googlePay: "plain",
            },
          }}
        />
      </div>

      <div className="flex items-center gap-3 text-xs font-bold uppercase tracking-[0.16em] text-brand-charcoal/35">
        <span className="h-px flex-1 bg-brand-charcoal/10" />
        {locale === "es" ? "o paga con" : "or pay with"}
        <span className="h-px flex-1 bg-brand-charcoal/10" />
      </div>

      <PaymentElement
        onReady={onPaymentMethodShown}
        options={{
          layout: {
            type: "accordion",
            defaultCollapsed: false,
            radios: "always",
            spacedAccordionItems: true,
          },
        }}
      />

      <div className="flex items-center gap-2 text-sm text-brand-charcoal/55">
        <LockKeyhole className="size-4 shrink-0 text-brand-navy" />
        <span>
          {locale === "es"
            ? "Stripe procesa tu pago de forma segura."
            : "Your payment is securely processed by Stripe."}
        </span>
      </div>

      <div className="sticky bottom-0 -mx-1 grid gap-2 bg-white/95 px-1 pt-2 backdrop-blur sm:grid-cols-[auto_1fr]">
        <button
          className="inline-flex h-12 items-center justify-center gap-2 rounded-lg border border-brand-charcoal/10 px-4 text-sm font-semibold text-brand-charcoal disabled:opacity-50"
          disabled={submitting}
          onClick={onBack}
          type="button"
        >
          <ChevronLeft className="size-4" />
          {locale === "es" ? "Atrás" : "Back"}
        </button>
        <button
          className="inline-flex h-12 items-center justify-center gap-2 rounded-lg bg-brand-navy px-5 text-sm font-semibold text-white transition hover:bg-brand-charcoal disabled:cursor-wait disabled:opacity-60"
          disabled={!stripe || !elements || submitting}
          type="submit"
        >
          {submitting ? (
            <>
              <Loader2 className="size-4 animate-spin" />
              {locale === "es" ? "Procesando…" : "Processing…"}
            </>
          ) : (
            `${locale === "es" ? "Pagar" : "Pay"} ${formatMinorCurrency(
              amount,
              currency,
              locale === "es" ? "es" : "en-US",
            )}`
          )}
        </button>
      </div>
    </form>
  );
}

export function TableOrderModal({
  restaurant,
  tableReference,
  cartItems,
  cartDishes,
  customerName,
  customerEmail,
  customerPhone,
  onClose,
  onCustomerNameChange,
  onCustomerEmailChange,
  onCustomerPhoneChange,
  onRemoveItem,
  onUpdateQuantity,
  onSubmitPayAtRestaurant,
  onOrderComplete,
}: {
  restaurant: Restaurant;
  tableReference: string;
  cartItems: PublicCartItem[];
  cartDishes: Array<{ dish: Dish; quantity: number }>;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  onClose: () => void;
  onCustomerNameChange: (value: string) => void;
  onCustomerEmailChange: (value: string) => void;
  onCustomerPhoneChange: (value: string) => void;
  onRemoveItem: (dishId: string) => void;
  onUpdateQuantity: (dishId: string, quantity: number) => void;
  onSubmitPayAtRestaurant: () => Promise<{ orderNumber: string }>;
  onOrderComplete: () => void;
}) {
  const { locale } = useLocale();
  const searchParams = useSearchParams();
  const dialogRef = useRef<HTMLDivElement>(null);
  const previousFocus = useRef<HTMLElement | null>(null);
  const [step, setStep] = useState<CheckoutStep>("review");
  const [checkout, setCheckout] = useState<CheckoutResponse | null>(null);
  const [tipPercentage, setTipPercentage] = useState(0);
  const [promotionCode, setPromotionCode] = useState("");
  const [error, setError] = useState("");
  const [allowProcessingClose, setAllowProcessingClose] = useState(false);
  const [confirmation, setConfirmation] = useState<{
    orderNumber: string;
    tableLabel?: string;
    amounts?: OrderAmounts | null;
    paid: boolean;
  } | null>(null);
  const publicConfig = restaurant.publicPaymentConfig;
  const paymentMode: RestaurantPaymentMode =
    publicConfig?.paymentMode || "pay_at_restaurant";
  const onlineAvailable = Boolean(publicConfig?.onlinePaymentsAvailable);
  const acceptsTips = onlineAvailable && Boolean(publicConfig?.acceptTips);
  const currency = publicConfig?.currency || restaurant.defaultCurrency || "usd";
  const storageKey = checkoutStorageKey(restaurant.slug, tableReference);
  const cartCount = cartDishes.reduce(
    (total, item) => total + item.quantity,
    0,
  );
  const localAmounts = (() => {
    try {
      return calculateOrderAmounts({
        items: cartDishes.map(({ dish, quantity }) => ({
          unitPrice: toMinorUnits(dish.price, currency),
          quantity,
        })),
        currency,
        tax: publicConfig?.tax,
        serviceFeeBps: publicConfig?.serviceFeeBps || 0,
        tipSelection:
          tipPercentage > 0
            ? {
                type: "percentage",
                value: tipPercentage,
              }
            : { type: "none", value: 0 },
        acceptTips: acceptsTips,
        platformFeeBps: 0,
        minimumPlatformFeeCents: 0,
      });
    } catch {
      return null;
    }
  })();
  const locked =
    step === "preparing" ||
    step === "payment" ||
    step === "processing" ||
    step === "confirmation";

  const pollOrder = useCallback(
    async (pending: CheckoutResponse) => {
      for (let attempt = 0; attempt < 45; attempt += 1) {
        try {
          const response = await fetch(
            `/api/public/restaurants/${encodeURIComponent(
              restaurant.slug,
            )}/orders/${encodeURIComponent(pending.orderId)}/status`,
            {
              headers: {
                "x-order-access-token": pending.orderAccessToken,
              },
              cache: "no-store",
            },
          );
          const payload = (await response.json().catch(() => null)) as unknown;
          const root = asRecord(payload);
          const data = asRecord(root?.data) as OrderStatusResponse | null;

          if (response.ok && data?.paymentStatus === "paid") {
            setConfirmation({
              orderNumber: data.orderNumber || pending.orderNumber,
              tableLabel: data.tableLabel || pending.table.label,
              amounts: data.amounts || pending.amounts,
              paid: true,
            });
            sessionStorage.removeItem(storageKey);
            onOrderComplete();
            setStep("confirmation");
            window.history.replaceState(
              {},
              "",
              `${window.location.pathname}?table=${encodeURIComponent(
                tableReference,
              )}`,
            );
            return;
          }

          if (
            response.ok &&
            ["failed", "cancelled"].includes(data?.paymentStatus || "")
          ) {
            setStep("payment");
            setError(
              locale === "es"
                ? "No se pudo completar el pago. Prueba otro método."
                : "Your payment could not be completed. Try another method.",
            );
            return;
          }
        } catch {
          // A short network interruption should not trigger a second payment.
        }

        await new Promise((resolve) => window.setTimeout(resolve, 2000));
      }

      setAllowProcessingClose(true);
      setError(
        locale === "es"
          ? "El pago todavía se está confirmando. Puedes cerrar esta ventana y volver a consultar."
          : "Your payment is still being confirmed. You can close this window and check again.",
      );
    },
    [
      locale,
      onOrderComplete,
      restaurant.slug,
      storageKey,
      tableReference,
    ],
  );

  useEffect(() => {
    previousFocus.current = document.activeElement as HTMLElement | null;
    const dialog = dialogRef.current;
    const originalOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    dialog?.focus();

    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        if (
          step !== "preparing" &&
          (step !== "processing" || allowProcessingClose)
        ) {
          void requestClose();
        }
        return;
      }

      if (event.key !== "Tab" || !dialog) {
        return;
      }

      const focusable = Array.from(
        dialog.querySelectorAll<HTMLElement>(
          'button:not([disabled]), input:not([disabled]), select:not([disabled]), [href], [tabindex]:not([tabindex="-1"])',
        ),
      );

      if (!focusable.length) {
        event.preventDefault();
        return;
      }

      const first = focusable[0];
      const last = focusable[focusable.length - 1];

      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }

    window.addEventListener("keydown", onKeyDown);

    return () => {
      document.body.style.overflow = originalOverflow;
      window.removeEventListener("keydown", onKeyDown);
      previousFocus.current?.focus();
    };
    // The close handler is a function declaration from this render; these
    // state dependencies intentionally refresh the keyboard handler with it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [allowProcessingClose, onClose, step]);

  useEffect(() => {
    const returnedClientSecret = searchParams.get(
      "payment_intent_client_secret",
    );
    const isReturn = searchParams.get("checkout") === "return";

    if (!isReturn || !returnedClientSecret) {
      return;
    }

    let cancelled = false;
    queueMicrotask(() => {
      if (cancelled) {
        return;
      }

      const serialized = sessionStorage.getItem(storageKey);

      if (!serialized) {
        setError(
          locale === "es"
            ? "No se pudo recuperar este pago. Revisa tu pedido con el restaurante."
            : "This checkout could not be restored. Check the order with the restaurant.",
        );
        return;
      }

      try {
        const pending = JSON.parse(serialized) as PendingCheckout;

        if (Date.now() - pending.createdAt > 60 * 60 * 1000) {
          sessionStorage.removeItem(storageKey);
          throw new Error("Checkout expired");
        }

        const restored: CheckoutResponse = {
          ...pending,
          clientSecret: returnedClientSecret,
        };
        setCheckout(restored);
        setStep("processing");
        void pollOrder(restored);
      } catch {
        setError(
          locale === "es"
            ? "La sesión de pago expiró. Revisa tu pedido."
            : "The checkout session expired. Review your order.",
        );
      }
    });

    return () => {
      cancelled = true;
    };
  }, [locale, pollOrder, searchParams, storageKey]);

  async function prepareOnlinePayment() {
    if (!cartItems.length || !onlineAvailable) {
      if (paymentMode === "pay_online_required") {
        setError(
          locale === "es"
            ? "El pago en línea no está disponible temporalmente."
            : "Online payment is temporarily unavailable.",
        );
      }
      return;
    }

    if (customerEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(customerEmail)) {
      setError(
        locale === "es"
          ? "Introduce un correo electrónico válido."
          : "Enter a valid email address.",
      );
      return;
    }

    setStep("preparing");
    setError("");
    const requestId = createRequestId();
    const tipSelection: TipSelection =
      tipPercentage > 0
        ? { type: "percentage", value: tipPercentage }
        : { type: "none", value: 0 };

    try {
      const response = await fetch(
        `/api/public/restaurants/${encodeURIComponent(
          restaurant.slug,
        )}/orders/payment-intent`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            tableId: tableReference,
            cart: cartItems.map((item) => ({
              ...item,
              modifierOptionIds: [],
            })),
            customer: {
              name: customerName || undefined,
              email: customerEmail || undefined,
              phone: customerPhone || undefined,
            },
            tipSelection,
            promotionCode: promotionCode.trim() || undefined,
            requestId,
          }),
        },
      );
      const payload = (await response.json().catch(() => null)) as unknown;
      const root = asRecord(payload);
      const data = asRecord(root?.data) as CheckoutResponse | null;

      if (!response.ok || !data?.clientSecret) {
        throw new Error(safeApiMessage(payload, locale));
      }

      setCheckout(data);
      sessionStorage.setItem(
        storageKey,
        JSON.stringify({
          ...data,
          clientSecret: undefined,
          createdAt: Date.now(),
        } satisfies PendingCheckout & { clientSecret?: undefined }),
      );
      setStep("payment");
    } catch (caught) {
      setStep("review");
      setError(
        caught instanceof Error
          ? caught.message
          : locale === "es"
            ? "No se pudo preparar el pago."
            : "Checkout could not be prepared.",
      );
    }
  }

  async function cancelPreparedCheckout() {
    if (!checkout) {
      setStep("review");
      return true;
    }

    try {
      const response = await fetch(
        `/api/public/restaurants/${encodeURIComponent(
          restaurant.slug,
        )}/orders/${encodeURIComponent(checkout.orderId)}/cancel`,
        {
          method: "POST",
          headers: {
            "x-order-access-token": checkout.orderAccessToken,
          },
        },
      );

      if (!response.ok) {
        if (response.status === 409) {
          setAllowProcessingClose(false);
          setStep("processing");
          setError(
            locale === "es"
              ? "El pago ya se está procesando. Espera la confirmación antes de volver a intentarlo."
              : "This payment is already processing. Wait for confirmation before trying again.",
          );
          void pollOrder(checkout);
          return false;
        }

        throw new Error(
          locale === "es"
            ? "No se pudo cancelar esta sesión de pago. Inténtalo de nuevo."
            : "This payment session could not be cancelled. Try again.",
        );
      }

      sessionStorage.removeItem(storageKey);
      setCheckout(null);
      setStep("review");
      return true;
    } catch (caught) {
      setError(
        caught instanceof Error
          ? caught.message
          : locale === "es"
            ? "No se pudo cancelar esta sesión de pago."
            : "This payment session could not be cancelled.",
      );
      return false;
    }
  }

  async function requestClose() {
    if (step === "preparing") {
      return;
    }

    if (step === "processing" && !allowProcessingClose) {
      return;
    }

    if (step === "payment" && checkout) {
      const shouldDiscard = window.confirm(
        locale === "es"
          ? "¿Salir del pago? Se cancelará esta sesión para que puedas editar el pedido."
          : "Leave checkout? This payment session will be cancelled so you can edit the order.",
      );

      if (!shouldDiscard) {
        return;
      }

      const cancelled = await cancelPreparedCheckout();

      if (!cancelled) {
        return;
      }
    }

    onClose();
  }

  async function payAtRestaurant() {
    if (!cartItems.length) {
      return;
    }

    setStep("preparing");
    setError("");

    try {
      const result = await onSubmitPayAtRestaurant();
      setConfirmation({
        orderNumber: result.orderNumber,
        paid: false,
      });
      onOrderComplete();
      setStep("confirmation");
    } catch (caught) {
      setStep("review");
      setError(
        caught instanceof Error
          ? caught.message
          : locale === "es"
            ? "No se pudo enviar el pedido."
            : "Order could not be submitted.",
      );
    }
  }

  const displayAmounts = checkout?.amounts || localAmounts;
  const heading =
    step === "review"
      ? locale === "es"
        ? "Revisa tu pedido"
        : "Review your order"
      : step === "payment"
        ? locale === "es"
          ? "Pago seguro"
          : "Secure payment"
        : step === "confirmation"
          ? locale === "es"
            ? "Pedido confirmado"
            : "Order confirmed"
          : locale === "es"
            ? "Procesando tu pedido"
            : "Processing your order";

  return (
    <div className="fixed inset-0 z-[80] grid bg-black/45 sm:place-items-center sm:p-5">
      <div
        aria-labelledby="table-order-title"
        aria-modal="true"
        className="flex h-[100dvh] w-full flex-col overflow-hidden bg-white text-brand-charcoal shadow-2xl outline-none sm:max-h-[min(880px,calc(100dvh-2.5rem))] sm:max-w-2xl sm:rounded-2xl sm:border sm:border-brand-charcoal/10"
        ref={dialogRef}
        role="dialog"
        tabIndex={-1}
      >
        <header className="flex shrink-0 items-start justify-between gap-4 border-b border-brand-charcoal/10 px-4 py-4 sm:px-6">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-brand-navy">
              {locale === "es" ? "Pedido de mesa" : "Table order"}
            </p>
            <h2 className="mt-1 text-2xl font-semibold" id="table-order-title">
              {heading}
            </h2>
            {step === "review" ? (
              <p className="mt-1 text-sm text-brand-charcoal/60">
                {cartCount} {cartCount === 1 ? "item" : "items"}
              </p>
            ) : null}
          </div>
          <button
            aria-label={locale === "es" ? "Cerrar pedido" : "Close order"}
            className="grid size-10 shrink-0 place-items-center rounded-lg border border-brand-charcoal/10 text-brand-charcoal/60 hover:bg-brand-cream disabled:cursor-not-allowed disabled:opacity-40"
            disabled={
              step === "preparing" ||
              (step === "processing" && !allowProcessingClose)
            }
            onClick={() => {
              void requestClose();
            }}
            type="button"
          >
            <X className="size-5" />
          </button>
        </header>

        <div
          aria-live="polite"
          className="min-h-0 flex-1 overflow-y-auto px-4 py-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] sm:px-6"
        >
          {error ? (
            <div
              className="mb-4 flex items-start gap-3 rounded-lg border border-red-200 bg-red-50 p-3 text-sm font-semibold text-red-800"
              role="alert"
            >
              <AlertCircle className="mt-0.5 size-4 shrink-0" />
              <span>{error}</span>
            </div>
          ) : null}

          {step === "review" ? (
            <div className="grid gap-5">
              <div className="grid gap-3">
                {cartDishes.length ? (
                  cartDishes.map(({ dish, quantity }) => (
                    <div
                      className="grid gap-3 rounded-lg border border-brand-charcoal/10 bg-brand-cream/45 p-3 sm:grid-cols-[1fr_auto] sm:items-center"
                      key={dish.id}
                    >
                      <div>
                        <p className="font-semibold">{dish.name}</p>
                        <p className="mt-1 text-sm text-brand-charcoal/60">
                          {formatMinorCurrency(
                            toMinorUnits(dish.price, currency),
                            currency,
                            locale === "es" ? "es" : "en-US",
                          )}{" "}
                          {locale === "es" ? "cada uno" : "each"}
                        </p>
                      </div>
                      <div className="flex items-center gap-2 sm:justify-end">
                        <button
                          aria-label={`Decrease ${dish.name}`}
                          className="grid size-10 place-items-center rounded-lg border border-brand-charcoal/10 bg-white text-brand-navy"
                          onClick={() =>
                            onUpdateQuantity(dish.id, quantity - 1)
                          }
                          type="button"
                        >
                          <Minus className="size-4" />
                        </button>
                        <span className="grid h-10 min-w-10 place-items-center rounded-lg bg-white px-3 text-sm font-semibold">
                          {quantity}
                        </span>
                        <button
                          aria-label={`Increase ${dish.name}`}
                          className="grid size-10 place-items-center rounded-lg border border-brand-charcoal/10 bg-white text-brand-navy"
                          onClick={() =>
                            onUpdateQuantity(dish.id, quantity + 1)
                          }
                          type="button"
                        >
                          <Plus className="size-4" />
                        </button>
                        <button
                          aria-label={`Remove ${dish.name}`}
                          className="grid size-10 place-items-center rounded-lg border border-brand-charcoal/10 bg-white text-brand-charcoal/55 hover:text-red-600"
                          onClick={() => onRemoveItem(dish.id)}
                          type="button"
                        >
                          <Trash2 className="size-4" />
                        </button>
                      </div>
                    </div>
                  ))
                ) : (
                  <p className="rounded-lg bg-brand-cream p-4 text-sm font-semibold text-brand-charcoal/60">
                    {locale === "es"
                      ? "Agrega platos para comenzar."
                      : "Add dishes from the menu to begin."}
                  </p>
                )}
              </div>

              <div className="grid gap-3 sm:grid-cols-3">
                <label className="grid gap-2 text-sm font-semibold">
                  {locale === "es" ? "Nombre" : "Name"}
                  <input
                    className="h-11 rounded-lg border border-brand-charcoal/10 px-3 outline-none focus:border-brand-navy focus:ring-4 focus:ring-brand-mint/35"
                    disabled={locked}
                    placeholder={locale === "es" ? "Opcional" : "Optional"}
                    value={customerName}
                    onChange={(event) =>
                      onCustomerNameChange(event.target.value)
                    }
                  />
                </label>
                <label className="grid gap-2 text-sm font-semibold">
                  {locale === "es" ? "Teléfono" : "Phone"}
                  <input
                    className="h-11 rounded-lg border border-brand-charcoal/10 px-3 outline-none focus:border-brand-navy focus:ring-4 focus:ring-brand-mint/35"
                    disabled={locked}
                    inputMode="tel"
                    placeholder={locale === "es" ? "Opcional" : "Optional"}
                    value={customerPhone}
                    onChange={(event) =>
                      onCustomerPhoneChange(event.target.value)
                    }
                  />
                </label>
                <label className="grid gap-2 text-sm font-semibold">
                  {locale === "es" ? "Correo" : "Email"}
                  <input
                    className="h-11 rounded-lg border border-brand-charcoal/10 px-3 outline-none focus:border-brand-navy focus:ring-4 focus:ring-brand-mint/35"
                    disabled={locked}
                    placeholder={
                      locale === "es" ? "Opcional, para recibo" : "Optional, for receipt"
                    }
                    type="email"
                    value={customerEmail}
                    onChange={(event) =>
                      onCustomerEmailChange(event.target.value)
                    }
                  />
                </label>
              </div>

              {acceptsTips ? (
                <fieldset>
                  <legend className="text-sm font-semibold">
                    {locale === "es" ? "Propina" : "Tip"}
                  </legend>
                  <div className="mt-2 grid grid-cols-4 gap-2">
                    {[0, 15, 20, 25].map((percentage) => (
                      <button
                        aria-pressed={tipPercentage === percentage}
                        className={`h-11 rounded-lg border text-sm font-semibold transition ${
                          tipPercentage === percentage
                            ? "border-brand-navy bg-brand-navy text-white"
                            : "border-brand-charcoal/10 bg-white text-brand-charcoal"
                        }`}
                        key={percentage}
                        onClick={() => setTipPercentage(percentage)}
                        type="button"
                      >
                        {percentage === 0
                          ? locale === "es"
                            ? "Sin propina"
                            : "No tip"
                          : `${percentage}%`}
                      </button>
                    ))}
                  </div>
                </fieldset>
              ) : null}

              {onlineAvailable ? (
                <label className="grid gap-2 text-sm font-semibold">
                  {locale === "es" ? "Código promocional" : "Promotion code"}
                  <input
                    className="h-11 rounded-lg border border-brand-charcoal/10 px-3 uppercase outline-none focus:border-brand-navy focus:ring-4 focus:ring-brand-mint/35"
                    maxLength={48}
                    placeholder={locale === "es" ? "Opcional" : "Optional"}
                    value={promotionCode}
                    onChange={(event) => setPromotionCode(event.target.value)}
                  />
                </label>
              ) : null}

              {displayAmounts ? (
                <div className="rounded-lg border border-brand-charcoal/10 p-4">
                  <dl className="grid gap-2 text-sm">
                    <div className="flex justify-between gap-3">
                      <dt className="text-brand-charcoal/60">
                        {locale === "es" ? "Subtotal" : "Subtotal"}
                      </dt>
                      <dd className="font-semibold">
                        {formatMinorCurrency(
                          displayAmounts.subtotal,
                          displayAmounts.currency,
                          locale === "es" ? "es" : "en-US",
                        )}
                      </dd>
                    </div>
                    {displayAmounts.discount ? (
                      <div className="flex justify-between gap-3 text-emerald-700">
                        <dt>{locale === "es" ? "Descuento" : "Discount"}</dt>
                        <dd>
                          -
                          {formatMinorCurrency(
                            displayAmounts.discount,
                            displayAmounts.currency,
                            locale === "es" ? "es" : "en-US",
                          )}
                        </dd>
                      </div>
                    ) : null}
                    {displayAmounts.tax ? (
                      <div className="flex justify-between gap-3">
                        <dt className="text-brand-charcoal/60">
                          {publicConfig?.tax?.label ||
                            (locale === "es" ? "Impuestos" : "Tax")}
                        </dt>
                        <dd className="font-semibold">
                          {formatMinorCurrency(
                            displayAmounts.tax,
                            displayAmounts.currency,
                            locale === "es" ? "es" : "en-US",
                          )}
                        </dd>
                      </div>
                    ) : null}
                    {displayAmounts.serviceFee ? (
                      <div className="flex justify-between gap-3">
                        <dt className="text-brand-charcoal/60">
                          {locale === "es" ? "Cargo por servicio" : "Service fee"}
                        </dt>
                        <dd className="font-semibold">
                          {formatMinorCurrency(
                            displayAmounts.serviceFee,
                            displayAmounts.currency,
                            locale === "es" ? "es" : "en-US",
                          )}
                        </dd>
                      </div>
                    ) : null}
                    {displayAmounts.tip ? (
                      <div className="flex justify-between gap-3">
                        <dt className="text-brand-charcoal/60">
                          {locale === "es" ? "Propina" : "Tip"}
                        </dt>
                        <dd className="font-semibold">
                          {formatMinorCurrency(
                            displayAmounts.tip,
                            displayAmounts.currency,
                            locale === "es" ? "es" : "en-US",
                          )}
                        </dd>
                      </div>
                    ) : null}
                    <div className="mt-2 flex justify-between gap-3 border-t border-brand-charcoal/10 pt-3 text-lg">
                      <dt className="font-semibold">
                        {locale === "es" ? "Total" : "Total"}
                      </dt>
                      <dd className="font-bold">
                        {formatMinorCurrency(
                          displayAmounts.total,
                          displayAmounts.currency,
                          locale === "es" ? "es" : "en-US",
                        )}
                      </dd>
                    </div>
                  </dl>
                </div>
              ) : null}

              <div className="sticky bottom-0 -mx-4 grid gap-2 border-t border-brand-charcoal/10 bg-white/95 px-4 pt-4 backdrop-blur sm:-mx-6 sm:px-6">
                {onlineAvailable &&
                paymentMode !== "pay_at_restaurant" ? (
                  <button
                    className="inline-flex h-12 items-center justify-center rounded-lg bg-brand-navy px-5 text-sm font-semibold text-white disabled:opacity-50"
                    disabled={!cartItems.length}
                    onClick={() => void prepareOnlinePayment()}
                    type="button"
                  >
                    {locale === "es"
                      ? "Continuar al pago"
                      : "Continue to payment"}
                  </button>
                ) : null}
                {paymentMode !== "pay_online_required" ? (
                  <button
                    className={`inline-flex h-12 items-center justify-center rounded-lg px-5 text-sm font-semibold disabled:opacity-50 ${
                      onlineAvailable &&
                      paymentMode === "pay_online_optional"
                        ? "border border-brand-charcoal/10 bg-white text-brand-charcoal"
                        : "bg-brand-navy text-white"
                    }`}
                    disabled={!cartItems.length}
                    onClick={() => void payAtRestaurant()}
                    type="button"
                  >
                    {onlineAvailable &&
                    paymentMode === "pay_online_optional"
                      ? locale === "es"
                        ? "Pagar en el restaurante"
                        : "Pay at restaurant"
                      : locale === "es"
                        ? "Enviar pedido a la cocina"
                        : "Place table order"}
                  </button>
                ) : null}
              </div>
            </div>
          ) : null}

          {step === "preparing" || step === "processing" ? (
            <div className="grid min-h-72 place-items-center text-center">
              <div>
                <Loader2 className="mx-auto size-10 animate-spin text-brand-navy" />
                <p className="mt-5 text-lg font-semibold">
                  {step === "preparing"
                    ? locale === "es"
                      ? "Preparando el pago seguro…"
                      : "Preparing secure checkout…"
                    : locale === "es"
                      ? "Confirmando tu pago…"
                      : "Confirming your payment…"}
                </p>
                <p className="mt-2 max-w-sm text-sm leading-6 text-brand-charcoal/60">
                  {step === "processing"
                    ? locale === "es"
                      ? "No actualices ni vuelvas a enviar el pedido. Esperamos la confirmación segura."
                      : "Do not refresh or resubmit. We are waiting for secure confirmation."
                    : locale === "es"
                      ? "Estamos verificando precios y disponibilidad."
                      : "We are checking current prices and availability."}
                </p>
              </div>
            </div>
          ) : null}

          {step === "payment" && checkout ? (
            <div className="grid gap-5">
              <div className="flex items-center justify-between rounded-lg bg-brand-cream p-4">
                <span className="font-semibold">
                  {locale === "es" ? "Total del pedido" : "Order total"}
                </span>
                <span className="text-xl font-bold">
                  {formatMinorCurrency(
                    checkout.amounts.total,
                    checkout.amounts.currency,
                    locale === "es" ? "es" : "en-US",
                  )}
                </span>
              </div>
              <Elements
                key={`${checkout.connectedAccountId}:${checkout.clientSecret}`}
                options={{
                  clientSecret: checkout.clientSecret,
                  appearance: {
                    theme: "stripe",
                    variables: {
                      colorPrimary:
                        restaurant.buttonColor ||
                        restaurant.primaryColor ||
                        "#1f2f67",
                      borderRadius: "10px",
                      fontFamily: "inherit",
                    },
                  },
                  locale: locale === "es" ? "es" : "en",
                }}
                stripe={getStripePromiseForConnectedAccount(
                  checkout.connectedAccountId,
                )}
              >
                <PaymentForm
                  amount={checkout.amounts.total}
                  currency={checkout.amounts.currency}
                  locale={locale}
                  onBack={() => {
                    void cancelPreparedCheckout();
                  }}
                  onError={setError}
                  onPaymentMethodShown={() => {
                    void trackAnalyticsEvent({
                      restaurantId: restaurant.id,
                      eventType: "checkout_payment_method_shown",
                    });
                  }}
                  onProcessing={() => {
                    setStep("processing");
                    void pollOrder(checkout);
                  }}
                  returnUrl={`${window.location.origin}/menu/${encodeURIComponent(
                    restaurant.slug,
                  )}?table=${encodeURIComponent(
                    tableReference,
                  )}&checkout=return`}
                />
              </Elements>
            </div>
          ) : null}

          {step === "confirmation" && confirmation ? (
            <div className="grid min-h-80 place-items-center text-center">
              <div>
                <span className="mx-auto grid size-16 place-items-center rounded-full bg-emerald-100 text-emerald-700">
                  <CheckCircle2 className="size-9" />
                </span>
                <h3 className="mt-5 text-2xl font-semibold">
                  {confirmation.paid
                    ? locale === "es"
                      ? "Pedido enviado a la cocina"
                      : "Order sent to the kitchen"
                    : locale === "es"
                      ? "Pedido enviado"
                      : "Order sent"}
                </h3>
                <p className="mt-2 text-lg font-bold text-brand-navy">
                  {confirmation.orderNumber}
                </p>
                {confirmation.tableLabel ? (
                  <p className="mt-1 text-sm text-brand-charcoal/60">
                    {confirmation.tableLabel}
                  </p>
                ) : null}
                {confirmation.amounts ? (
                  <p className="mt-4 text-xl font-semibold">
                    {formatMinorCurrency(
                      confirmation.amounts.total,
                      confirmation.amounts.currency,
                      locale === "es" ? "es" : "en-US",
                    )}{" "}
                    {locale === "es" ? "pagado" : "paid"}
                  </p>
                ) : null}
                <div className="mx-auto mt-5 flex max-w-md items-start gap-3 rounded-lg bg-brand-cream p-4 text-left text-sm leading-6 text-brand-charcoal/65">
                  <ReceiptText className="mt-1 size-4 shrink-0 text-brand-navy" />
                  <span>
                    {customerEmail
                      ? locale === "es"
                        ? `Stripe enviará el recibo a ${customerEmail}.`
                        : `Stripe will send the receipt to ${customerEmail}.`
                      : locale === "es"
                        ? "El equipo del restaurante puede ver el estado del pedido."
                        : "The restaurant team can now see your order status."}
                  </span>
                </div>
                <button
                  className="mt-6 inline-flex h-12 items-center justify-center rounded-lg bg-brand-navy px-6 text-sm font-semibold text-white"
                  onClick={onClose}
                  type="button"
                >
                  {locale === "es" ? "Volver al menú" : "Back to menu"}
                </button>
              </div>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
