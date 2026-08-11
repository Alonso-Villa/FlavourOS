"use client";

import { useLocale } from "@/components/i18n/locale-provider";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Field, TextareaField } from "@/components/ui/field";
import { PageHeader } from "@/components/ui/section";
import { db } from "@/lib/firebase/config";
import {
  normalizeFulfillmentStatus,
  normalizePaymentStatus,
} from "@/lib/orders/order-status";
import { translatePlanText } from "@/lib/plan-localization";
import { cn, formatCurrency, slugify } from "@/lib/utils";
import {
  CustomerProfile,
  Dish,
  FirestoreDate,
  OrderFulfillmentStatus,
  Promotion,
  Restaurant,
  RestaurantOrder,
  RestaurantOrderStatus,
  RestaurantOrderType,
  RestaurantTable,
  ServiceRequest,
  ServiceRequestStatus,
  ServiceRequestType,
} from "@/types";
import {
  addDoc,
  collection,
  doc,
  getDoc,
  increment,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from "firebase/firestore";
import {
  BarChart3,
  Bell,
  CheckCircle2,
  ChevronDown,
  CircleHelp,
  Clock3,
  Copy,
  Download,
  Loader2,
  type LucideIcon,
  Plus,
  QrCode,
  ShoppingBag,
  TicketPercent,
  Users,
  X,
} from "lucide-react";
import QRCode from "qrcode";
import { FormEvent, type ReactNode, useEffect, useMemo, useState } from "react";

const activeOrderStatuses: RestaurantOrderStatus[] = [
  "new",
  "preparing",
  "ready",
  "ready_for_checkout",
  "paid",
];
const orderStatusLabels: Record<RestaurantOrderStatus, string> = {
  new: "New",
  preparing: "Preparing",
  ready: "Ready",
  ready_for_checkout: "Ready for checkout",
  paid: "Paid",
  completed: "Completed",
  cancelled: "Cancelled",
  abandoned: "Abandoned",
};
const orderStatusFilterOptions: Array<{
  value: "active" | RestaurantOrderStatus;
  label: string;
}> = [
    { value: "active", label: "Active" },
    { value: "new", label: orderStatusLabels.new },
    { value: "preparing", label: orderStatusLabels.preparing },
    { value: "ready", label: orderStatusLabels.ready },
    {
      value: "ready_for_checkout",
      label: orderStatusLabels.ready_for_checkout,
    },
    { value: "paid", label: orderStatusLabels.paid },
    { value: "completed", label: orderStatusLabels.completed },
    { value: "abandoned", label: orderStatusLabels.abandoned },
    { value: "cancelled", label: orderStatusLabels.cancelled },
  ];
const serviceRequestTypes: Array<{
  value: ServiceRequestType;
  label: string;
}> = [
    { value: "waiter", label: "Call waiter" },
    { value: "check", label: "Request check" },
    { value: "assistance", label: "Request assistance" },
    { value: "water", label: "Request water" },
  ];

const operationInstructions: Array<{
  title: string;
  body: string;
  icon: LucideIcon;
}> = [
    {
      title: "1. Create table QR codes",
      body: "Add each dining table with a seat count. Copy or download the generated QR for that table.",
      icon: QrCode,
    },
    {
      title: "2. Let guests order from the table",
      body: "Guests scan the table QR, add dishes from the public menu, and submit the order to this queue.",
      icon: ShoppingBag,
    },
    {
      title: "3. Move the kitchen queue",
      body: "Advance paid online orders through the kitchen independently from payment status. Completing an order updates revenue and customer history.",
      icon: BarChart3,
    },
    {
      title: "4. Handle waiter requests",
      body: "Guests can request a waiter, water, assistance, or the check from the floating help button on the table menu.",
      icon: Bell,
    },
    {
      title: "5. Grow customer profiles",
      body: "Orders with customer contact details create profiles. Use loyalty visits to test repeat-customer tracking.",
      icon: Users,
    },
    {
      title: "6. Add promotions",
      body: "Create coupon-style campaigns with a code, discount label, and active/paused state for marketing workflows.",
      icon: TicketPercent,
    },
  ];

const operationSpanish: Record<string, string> = {
  New: "Nuevo",
  Accepted: "Aceptado",
  Preparing: "En preparación",
  Ready: "Listo",
  Served: "Servido",
  Draft: "Borrador",
  Expired: "Expirado",
  "Ready for checkout": "Listo para cobrar",
  Paid: "Pagado",
  Completed: "Completado",
  Cancelled: "Cancelado",
  Abandoned: "Abandonado",
  Active: "Activo",
  Paused: "Pausado",
  Open: "Abierto",
  Acknowledged: "Atendido",
  Resolved: "Resuelto",
  "Call waiter": "Llamar al mesero",
  "Request check": "Solicitar la cuenta",
  "Request assistance": "Solicitar ayuda",
  "Request water": "Solicitar agua",
  "1. Create table QR codes": "1. Crea códigos QR de mesa",
  "Add each dining table with a seat count. Copy or download the generated QR for that table.":
    "Agrega cada mesa con su número de asientos. Copia o descarga el QR generado.",
  "2. Let guests order from the table":
    "2. Permite que los clientes pidan desde la mesa",
  "Guests scan the table QR, add dishes from the public menu, and submit the order to this queue.":
    "Los clientes escanean el QR, agregan platos y envían el pedido a esta cola.",
  "3. Move the kitchen queue": "3. Avanza la cola de cocina",
  "Advance paid online orders through the kitchen independently from payment status. Completing an order updates revenue and customer history.":
    "Avanza los pedidos pagados por la cocina sin mezclar su estado con el pago. Al completarlos se actualizan los ingresos y el historial del cliente.",
  "4. Handle waiter requests": "4. Atiende las solicitudes al mesero",
  "Guests can request a waiter, water, assistance, or the check from the floating help button on the table menu.":
    "Los clientes pueden solicitar un mesero, agua, ayuda o la cuenta desde el menú de mesa.",
  "5. Grow customer profiles": "5. Enriquece los perfiles de clientes",
  "Orders with customer contact details create profiles. Use loyalty visits to test repeat-customer tracking.":
    "Los pedidos con datos de contacto crean perfiles. Usa las visitas de fidelidad para registrar clientes frecuentes.",
  "6. Add promotions": "6. Agrega promociones",
  "Create coupon-style campaigns with a code, discount label, and active/paused state for marketing workflows.":
    "Crea campañas con código, descuento y estado activo o pausado.",
};

function translateOperationText(value: string, locale: "en" | "es") {
  return locale === "es" ? operationSpanish[value] || value : value;
}

function OperationSection({
  id,
  title,
  description,
  icon: Icon,
  badge,
  defaultOpen = false,
  children,
}: {
  id?: string;
  title: string;
  description: string;
  icon: LucideIcon;
  badge?: ReactNode;
  defaultOpen?: boolean;
  children: ReactNode;
}) {
  const [isOpen, setIsOpen] = useState(defaultOpen);

  useEffect(() => {
    if (!id) {
      return;
    }

    const openFromHash = () => {
      if (window.location.hash === `#${id}`) {
        setIsOpen(true);
      }
    };

    openFromHash();
    window.addEventListener("hashchange", openFromHash);

    return () => window.removeEventListener("hashchange", openFromHash);
  }, [id]);

  return (
    <details
      id={id}
      className="group scroll-mt-24 overflow-hidden rounded-xl border border-brand-charcoal/10 bg-white shadow-sm shadow-brand-charcoal/5"
      open={isOpen}
      onToggle={(event) => setIsOpen(event.currentTarget.open)}
    >
      <summary className="flex cursor-pointer list-none flex-col gap-4 p-5 marker:hidden sm:flex-row sm:items-center sm:justify-between [&::-webkit-details-marker]:hidden">
        <div className="flex items-start gap-3">
          <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-brand-mint/40 text-brand-navy">
            <Icon className="size-5" />
          </span>
          <div>
            <h2 className="text-lg font-semibold text-brand-charcoal">{title}</h2>
            <p className="mt-1 text-sm leading-6 text-brand-charcoal/60">
              {description}
            </p>
          </div>
        </div>
        <div className="flex items-center justify-between gap-3 sm:justify-end">
          {badge}
          <span className="grid size-9 place-items-center rounded-lg border border-brand-charcoal/10 text-brand-navy transition group-open:rotate-180">
            <ChevronDown className="size-4" />
          </span>
        </div>
      </summary>
      <div className="border-t border-brand-charcoal/10 p-5">{children}</div>
    </details>
  );
}

function convertDoc<T>(snapshot: { id: string; data: () => object }) {
  return { id: snapshot.id, ...snapshot.data() } as T;
}

function dateValue(value: FirestoreDate | undefined) {
  if (!value) {
    return 0;
  }

  if (typeof value === "string") {
    return Date.parse(value);
  }

  if (typeof value === "number") {
    return value;
  }

  if (value instanceof Date) {
    return value.getTime();
  }

  if ("seconds" in value && typeof value.seconds === "number") {
    return value.seconds * 1000;
  }

  return 0;
}

function formatDateTime(value: FirestoreDate | undefined, locale: "en" | "es") {
  const time = dateValue(value);

  if (!time) {
    return locale === "es" ? "Ahora mismo" : "Just now";
  }

  return new Intl.DateTimeFormat(locale === "es" ? "es" : "en-US", {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(new Date(time));
}

function formatDuration(milliseconds: number) {
  const totalSeconds = Math.max(0, Math.floor(milliseconds / 1000));
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;

  if (hours > 0) {
    return `${hours}h ${String(minutes).padStart(2, "0")}m`;
  }

  return `${minutes}:${String(seconds).padStart(2, "0")}`;
}

function getOrderDuration(order: RestaurantOrder, now: number) {
  const start = dateValue(order.createdAt);

  if (!start) {
    return "0:00";
  }

  const end =
    getFulfillmentStatus(order) === "completed"
      ? dateValue(order.updatedAt) || now
      : now;

  return formatDuration(end - start);
}

function normalizeStatusLabel(value: string) {
  return value
    .split("_")
    .map((part) => part[0]?.toUpperCase() + part.slice(1))
    .join(" ");
}

function makeCustomerId(restaurantId: string, value: string) {
  const normalized = slugify(value).slice(0, 72);

  return `${restaurantId}_${normalized || `guest-${Date.now()}`}`;
}

function getFulfillmentStatus(order: RestaurantOrder): OrderFulfillmentStatus {
  return normalizeFulfillmentStatus({
    fulfillmentStatus: order.fulfillmentStatus,
    legacyStatus: order.status,
  });
}

function paymentAllowsKitchen(order: RestaurantOrder) {
  const paymentStatus = normalizePaymentStatus({
    paymentStatus: order.payment?.status,
    legacyStatus: order.status,
  });

  return ["paid", "partially_refunded", "refunded"].includes(
    paymentStatus,
  ) || paymentStatus === "not_required";
}

function isActiveKitchenOrder(order: RestaurantOrder) {
  if (!order.fulfillmentStatus) {
    return activeOrderStatuses.includes(order.status);
  }

  return (
    paymentAllowsKitchen(order) &&
    ["submitted", "accepted", "preparing", "ready"].includes(
      order.fulfillmentStatus,
    )
  );
}

function matchesOrderFilter(
  order: RestaurantOrder,
  filter: "active" | RestaurantOrderStatus,
) {
  if (filter === "active") {
    return isActiveKitchenOrder(order);
  }

  if (filter === "paid") {
    return order.payment
      ? ["paid", "partially_refunded", "refunded"].includes(
          order.payment.status,
        )
      : order.status === "paid";
  }

  if (
    filter === "cancelled" &&
    order.payment &&
    ["failed", "cancelled"].includes(order.payment.status)
  ) {
    return true;
  }

  if (!order.fulfillmentStatus) {
    return order.status === filter;
  }

  if (
    ["new", "preparing", "ready", "ready_for_checkout"].includes(filter) &&
    !paymentAllowsKitchen(order)
  ) {
    return false;
  }

  const fulfillment = getFulfillmentStatus(order);
  const fulfillmentFilters: Partial<
    Record<RestaurantOrderStatus, OrderFulfillmentStatus[]>
  > = {
    new: ["submitted"],
    preparing: ["preparing"],
    ready: ["ready"],
    ready_for_checkout: ["served"],
    completed: ["completed"],
    cancelled: ["cancelled"],
    abandoned: ["expired"],
  };

  return Boolean(fulfillmentFilters[filter]?.includes(fulfillment));
}

function getKitchenStatusLabel(order: RestaurantOrder) {
  if (!order.fulfillmentStatus) {
    return orderStatusLabels[order.status];
  }

  const labels: Record<OrderFulfillmentStatus, string> = {
    draft: "Draft",
    submitted: "New",
    accepted: "Accepted",
    preparing: "Preparing",
    ready: "Ready",
    served: "Served",
    completed: "Completed",
    cancelled: "Cancelled",
    expired: "Expired",
  };

  return labels[order.fulfillmentStatus];
}

function getOrderStatusTone(status: string) {
  if (status === "Completed") {
    return "bg-brand-mint/45 text-brand-navy";
  }

  if (status === "Paid") {
    return "bg-emerald-50 text-emerald-700";
  }

  if (
    status === "Cancelled" ||
    status === "Abandoned" ||
    status === "Expired"
  ) {
    return "bg-red-50 text-red-700";
  }

  if (
    status === "Ready" ||
    status === "Ready for checkout" ||
    status === "Served"
  ) {
    return "bg-amber-50 text-amber-700";
  }

  return "bg-white text-brand-charcoal";
}

type OrderTransition = {
  label: string;
  status: RestaurantOrderStatus;
  fulfillmentStatus?: OrderFulfillmentStatus;
};

function nextOrderTransition(order: RestaurantOrder): OrderTransition | null {
  if (order.fulfillmentStatus) {
    const transitions: Partial<
      Record<
        OrderFulfillmentStatus,
        {
          label: string;
          status: RestaurantOrderStatus;
          fulfillmentStatus: OrderFulfillmentStatus;
        }
      >
    > = {
      submitted: {
        label: "Accepted",
        status: "new",
        fulfillmentStatus: "accepted",
      },
      accepted: {
        label: "Preparing",
        status: "preparing",
        fulfillmentStatus: "preparing",
      },
      preparing: {
        label: "Ready",
        status: "ready",
        fulfillmentStatus: "ready",
      },
      ready: {
        label: "Served",
        status: "ready_for_checkout",
        fulfillmentStatus: "served",
      },
      served: {
        label: "Completed",
        status: "completed",
        fulfillmentStatus: "completed",
      },
    };

    return transitions[order.fulfillmentStatus] || null;
  }

  if (order.status === "new") {
    return { label: "Preparing", status: "preparing" };
  }

  if (order.status === "preparing") {
    return { label: "Ready", status: "ready" };
  }

  if (order.status === "ready") {
    return { label: "Ready for checkout", status: "ready_for_checkout" };
  }

  if (order.status === "ready_for_checkout") {
    return { label: "Paid", status: "paid" };
  }

  if (order.status === "paid") {
    return { label: "Completed", status: "completed" };
  }

  return null;
}

function formatMinorCurrency(
  amount: number,
  currency: string,
  locale: "en" | "es",
) {
  return new Intl.NumberFormat(locale === "es" ? "es" : "en-US", {
    style: "currency",
    currency: currency.toUpperCase(),
    minimumFractionDigits: 2,
  }).format(amount / 100);
}

function getOrderTotalMinor(order: RestaurantOrder) {
  return order.amounts?.total ?? Math.round(order.subtotal * 100);
}

function getOrderNetMinor(order: RestaurantOrder) {
  const total = getOrderTotalMinor(order);

  if (!order.payment || order.payment.status === "not_required") {
    return total;
  }

  const captured =
    order.payment.amountCaptured ??
    (["paid", "partially_refunded", "refunded"].includes(order.payment.status)
      ? total
      : 0);

  return Math.max(0, captured - (order.payment.amountRefunded || 0));
}

function formatOrderTotal(
  order: RestaurantOrder,
  locale: "en" | "es",
  fallbackCurrency: string,
) {
  return order.amounts
    ? formatMinorCurrency(
        order.amounts.total,
        order.amounts.currency || fallbackCurrency,
        locale,
      )
    : formatCurrency(order.subtotal);
}

function isSubmittedOrder(order: RestaurantOrder) {
  if (!order.fulfillmentStatus) {
    return order.status !== "abandoned" && order.status !== "cancelled";
  }

  return (
    paymentAllowsKitchen(order) &&
    !["draft", "expired", "cancelled"].includes(order.fulfillmentStatus)
  );
}

function paymentBadge(order: RestaurantOrder, locale: "en" | "es") {
  const status = order.payment?.status;

  if (!status || status === "not_required") {
    return {
      label: locale === "es" ? "Pagar en el restaurante" : "Pay at restaurant",
      className: "bg-sky-50 text-sky-700",
    };
  }

  if (status === "paid") {
    return {
      label: locale === "es" ? "Pagado en línea" : "Paid online",
      className: "bg-emerald-50 text-emerald-700",
    };
  }

  if (status === "partially_refunded") {
    return {
      label: locale === "es" ? "Reembolso parcial" : "Partially refunded",
      className: "bg-amber-50 text-amber-700",
    };
  }

  if (status === "refunded") {
    return {
      label: locale === "es" ? "Reembolsado" : "Refunded",
      className: "bg-amber-50 text-amber-700",
    };
  }

  if (status === "failed") {
    return {
      label: locale === "es" ? "Pago fallido" : "Payment failed",
      className: "bg-red-50 text-red-700",
    };
  }

  if (status === "cancelled") {
    return {
      label: locale === "es" ? "Pago cancelado" : "Payment cancelled",
      className: "bg-red-50 text-red-700",
    };
  }

  return {
    label:
      status === "processing"
        ? locale === "es"
          ? "Procesando el pago"
          : "Payment processing"
        : locale === "es"
          ? "Esperando el pago"
          : "Awaiting payment",
    className: "bg-amber-50 text-amber-700",
  };
}

function buildTableUrl({
  restaurant,
  table,
}: {
  restaurant: Restaurant;
  table: RestaurantTable;
}) {
  const origin =
    typeof window === "undefined" ? "https://flavouros.com" : window.location.origin;
  const url = new URL(`/menu/${restaurant.slug}`, origin);
  url.searchParams.set("table", table.code);

  return url.toString();
}

function TableQrCard({
  restaurant,
  table,
  onToggle,
}: {
  restaurant: Restaurant;
  table: RestaurantTable;
  onToggle: (table: RestaurantTable) => void;
}) {
  const { locale } = useLocale();
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const tableUrl = useMemo(
    () => buildTableUrl({ restaurant, table }),
    [restaurant, table],
  );

  useEffect(() => {
    let cancelled = false;

    async function createPreview() {
      const nextQr = await QRCode.toDataURL(tableUrl, {
        margin: 2,
        width: 360,
        color: {
          dark: "#1F2D60",
          light: "#FFFCF7",
        },
      });

      if (!cancelled) {
        setQrDataUrl(nextQr);
      }
    }

    void createPreview();

    return () => {
      cancelled = true;
    };
  }, [tableUrl]);

  async function copyUrl() {
    await navigator.clipboard.writeText(tableUrl);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1600);
  }

  function downloadQr() {
    if (!qrDataUrl) {
      return;
    }

    const link = document.createElement("a");
    link.download = `flavouros-${table.code}-qr.png`;
    link.href = qrDataUrl;
    link.click();
  }

  return (
    <div className="grid gap-3 rounded-lg border border-brand-charcoal/10 bg-white p-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="font-semibold text-brand-charcoal">{table.name}</p>
          <p className="mt-1 text-xs font-medium text-brand-charcoal/55">
            {table.seats} {locale === "es" ? "asientos" : "seats"} · {table.code}
          </p>
        </div>
        <Badge
          className={cn(
            table.isActive ? "bg-brand-mint/40 text-brand-navy" : "bg-brand-cream",
          )}
        >
          {translateOperationText(
            table.isActive ? "Active" : "Paused",
            locale,
          )}
        </Badge>
      </div>

      <div className="grid gap-3 sm:grid-cols-[112px_1fr] sm:items-center">
        <div className="grid aspect-square place-items-center rounded-lg bg-brand-cream p-3">
          {qrDataUrl ? (
            <img alt={`${table.name} QR code`} className="h-full w-full" src={qrDataUrl} />
          ) : (
            <QrCode className="size-10 text-brand-navy/30" />
          )}
        </div>
        <div className="min-w-0">
          <p className="truncate text-xs font-semibold text-brand-charcoal/60">
            {tableUrl}
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <Button type="button" variant="secondary" onClick={copyUrl}>
              <Copy className="size-4" />
              {copied
                ? locale === "es"
                  ? "Copiado"
                  : "Copied"
                : locale === "es"
                  ? "Copiar"
                  : "Copy"}
            </Button>
            <Button type="button" variant="secondary" onClick={downloadQr}>
              <Download className="size-4" />
              PNG
            </Button>
            <Button type="button" variant="ghost" onClick={() => onToggle(table)}>
              {table.isActive
                ? locale === "es"
                  ? "Pausar"
                  : "Pause"
                : locale === "es"
                  ? "Activar"
                  : "Activate"}
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}

export function PremiumOperationsManager({
  restaurant,
  dishes,
  planLabel,
}: {
  restaurant: Restaurant;
  dishes: Dish[];
  planLabel: string;
}) {
  const { locale } = useLocale();
  const [tables, setTables] = useState<RestaurantTable[]>([]);
  const [orders, setOrders] = useState<RestaurantOrder[]>([]);
  const [serviceRequests, setServiceRequests] = useState<ServiceRequest[]>([]);
  const [promotions, setPromotions] = useState<Promotion[]>([]);
  const [customers, setCustomers] = useState<CustomerProfile[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const [instructionsOpen, setInstructionsOpen] = useState(false);
  const [orderComposerOpen, setOrderComposerOpen] = useState(false);
  const [requestComposerOpen, setRequestComposerOpen] = useState(false);
  const [orderFilter, setOrderFilter] =
    useState<"active" | RestaurantOrderStatus>("active");
  const [tableDraft, setTableDraft] = useState({ name: "Table 1", seats: "4" });
  const [orderDraft, setOrderDraft] = useState({
    type: "pickup" as RestaurantOrderType,
    tableId: "",
    customerName: "",
    customerEmail: "",
    customerPhone: "",
    dishId: "",
    quantity: "1",
  });
  const [requestDraft, setRequestDraft] = useState({
    tableId: "",
    requestType: "waiter" as ServiceRequestType,
  });
  const [promotionDraft, setPromotionDraft] = useState({
    title: "",
    description: "",
    code: "",
    discountLabel: "",
  });

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000);

    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!instructionsOpen) {
      return;
    }

    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setInstructionsOpen(false);
      }
    };

    window.addEventListener("keydown", closeOnEscape);

    return () => window.removeEventListener("keydown", closeOnEscape);
  }, [instructionsOpen]);

  useEffect(() => {
    if (!db) {
      queueMicrotask(() => {
        setStatus(
          locale === "es"
            ? "Firebase no está configurado."
            : "Firebase is not configured.",
        );
        setLoading(false);
      });
      return;
    }

    queueMicrotask(() => setLoading(true));
    const firestore = db;
    const restaurantFilter = where("restaurantId", "==", restaurant.id);
    const unsubscribers = [
      onSnapshot(
        query(collection(firestore, "restaurantTables"), restaurantFilter),
        (snapshot) => {
          setTables(
            snapshot.docs
              .map((item) => convertDoc<RestaurantTable>(item))
              .sort((a, b) => a.name.localeCompare(b.name)),
          );
          setLoading(false);
        },
        (caught) => {
          setStatus(caught.message);
          setLoading(false);
        },
      ),
      onSnapshot(
        query(collection(firestore, "restaurantOrders"), restaurantFilter),
        (snapshot) => {
          setOrders(
            snapshot.docs
              .map((item) => convertDoc<RestaurantOrder>(item))
              .sort((a, b) => dateValue(b.createdAt) - dateValue(a.createdAt)),
          );
        },
        (caught) => setStatus(caught.message),
      ),
      onSnapshot(
        query(collection(firestore, "serviceRequests"), restaurantFilter),
        (snapshot) => {
          setServiceRequests(
            snapshot.docs
              .map((item) => convertDoc<ServiceRequest>(item))
              .sort((a, b) => dateValue(b.createdAt) - dateValue(a.createdAt)),
          );
        },
        (caught) => setStatus(caught.message),
      ),
      onSnapshot(
        query(collection(firestore, "promotions"), restaurantFilter),
        (snapshot) => {
          setPromotions(
            snapshot.docs
              .map((item) => convertDoc<Promotion>(item))
              .sort((a, b) => Number(b.isActive) - Number(a.isActive)),
          );
        },
        (caught) => setStatus(caught.message),
      ),
      onSnapshot(
        query(collection(firestore, "customerProfiles"), restaurantFilter),
        (snapshot) => {
          setCustomers(
            snapshot.docs
              .map((item) => convertDoc<CustomerProfile>(item))
              .sort((a, b) => b.totalSpend - a.totalSpend),
          );
        },
        (caught) => setStatus(caught.message),
      ),
    ];

    return () => {
      unsubscribers.forEach((unsubscribe) => unsubscribe());
    };
  }, [locale, restaurant.id]);

  const selectedDishId = orderDraft.dishId || dishes[0]?.id || "";
  const activeTables = tables.filter((table) => table.isActive);
  const activeOrders = orders.filter(isActiveKitchenOrder);
  const completedOrders = orders.filter(
    (order) => getFulfillmentStatus(order) === "completed",
  );
  const abandonedOrders = orders.filter((order) =>
    matchesOrderFilter(order, "abandoned"),
  );
  const submittedOrders = orders.filter(isSubmittedOrder);
  const openRequests = serviceRequests.filter((request) => request.status !== "resolved");
  const filteredOrders = orders.filter((order) =>
    matchesOrderFilter(order, orderFilter),
  );
  const summaryCurrency =
    restaurant.defaultCurrency ||
    orders.find((order) => order.amounts?.currency)?.amounts?.currency ||
    "usd";
  const totalRevenueMinor = completedOrders.reduce(
    (sum, order) => sum + getOrderNetMinor(order),
    0,
  );
  const openOrderValueMinor = activeOrders.reduce(
    (sum, order) => sum + getOrderTotalMinor(order),
    0,
  );
  const averageOrderMinor =
    completedOrders.length > 0
      ? Math.round(totalRevenueMinor / completedOrders.length)
      : 0;
  const popularDishCounts = new Map<string, { name: string; quantity: number }>();
  submittedOrders.forEach((order) => {
    order.items.forEach((item) => {
      const current = popularDishCounts.get(item.dishId) || {
        name: item.name,
        quantity: 0,
      };
      popularDishCounts.set(item.dishId, {
        name: item.name,
        quantity: current.quantity + item.quantity,
      });
    });
  });
  const popularDish = [...popularDishCounts.values()].sort(
    (a, b) => b.quantity - a.quantity,
  )[0];
  const peakHourCounts = new Map<number, number>();
  submittedOrders.forEach((order) => {
    const time = dateValue(
      order.submittedAt || order.payment?.paidAt || order.createdAt,
    );

    if (!time) {
      return;
    }

    const hour = new Date(time).getHours();
    peakHourCounts.set(hour, (peakHourCounts.get(hour) || 0) + 1);
  });
  const peakHourValue = [...peakHourCounts.entries()].sort((a, b) => b[1] - a[1])[0];
  const peakHour = peakHourValue
    ? new Intl.DateTimeFormat(locale === "es" ? "es" : "en-US", {
      hour: "numeric",
    }).format(new Date(2026, 0, 1, peakHourValue[0]))
    : locale === "es"
      ? "Sin pedidos todavía"
      : "No orders yet";

  async function createTable(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!db || !tableDraft.name.trim()) {
      return;
    }

    setBusy("table");
    setStatus(null);

    try {
      const name = tableDraft.name.trim();
      await addDoc(collection(db, "restaurantTables"), {
        restaurantId: restaurant.id,
        name,
        code: slugify(`${name}-${Date.now().toString(36)}`),
        seats: Math.max(1, Number(tableDraft.seats || 1)),
        isActive: true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setTableDraft({ name: `Table ${tables.length + 2}`, seats: "4" });
      setStatus(
        locale === "es" ? "Código QR de mesa creado." : "Table QR created.",
      );
    } catch (caught) {
      setStatus(
        caught instanceof Error
          ? caught.message
          : locale === "es"
            ? "No se pudo crear la mesa."
            : "Could not create table.",
      );
    } finally {
      setBusy(null);
    }
  }

  async function toggleTable(table: RestaurantTable) {
    if (!db) {
      return;
    }

    await updateDoc(doc(db, "restaurantTables", table.id), {
      isActive: !table.isActive,
      updatedAt: serverTimestamp(),
    });
  }

  async function upsertCustomerFromOrder({
    customerId,
    name,
    email,
    phone,
  }: {
    customerId: string;
    name: string;
    email?: string;
    phone?: string;
  }) {
    if (!db) {
      return;
    }

    const customerRef = doc(db, "customerProfiles", customerId);
    const existing = await getDoc(customerRef);

    await setDoc(
      customerRef,
      existing.exists()
        ? {
            name,
            email: email || "",
            phone: phone || "",
            updatedAt: serverTimestamp(),
          }
        : {
            restaurantId: restaurant.id,
            name,
            email: email || "",
            phone: phone || "",
            visits: 0,
            totalSpend: 0,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          },
      { merge: true },
    );
  }

  async function createOrder(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!db) {
      return;
    }

    const dish = dishes.find((item) => item.id === selectedDishId);

    if (!dish) {
      setStatus(
        locale === "es"
          ? "Agrega un plato antes de crear el pedido."
          : "Add a dish before creating an order.",
      );
      return;
    }

    setBusy("order");
    setStatus(null);

    try {
      const quantity = Math.max(1, Number(orderDraft.quantity || 1));
      const table = tables.find((item) => item.id === orderDraft.tableId);
      const customerName = orderDraft.customerName.trim() || "Guest";
      const customerKey =
        orderDraft.customerEmail.trim() ||
        orderDraft.customerPhone.trim() ||
        customerName;
      const customerId =
        customerName === "Guest" && !orderDraft.customerEmail && !orderDraft.customerPhone
          ? ""
          : makeCustomerId(restaurant.id, customerKey);

      if (customerId) {
        await upsertCustomerFromOrder({
          customerId,
          name: customerName,
          email: orderDraft.customerEmail.trim(),
          phone: orderDraft.customerPhone.trim(),
        });
      }

      await addDoc(collection(db, "restaurantOrders"), {
        restaurantId: restaurant.id,
        orderNumber: `#${String(Date.now()).slice(-6)}`,
        type: orderDraft.type,
        status: "new",
        tableId: orderDraft.type === "table" ? table?.id || "" : "",
        tableLabel: orderDraft.type === "table" ? table?.name || "Table order" : "",
        customerId,
        customerName,
        customerEmail: orderDraft.customerEmail.trim(),
        customerPhone: orderDraft.customerPhone.trim(),
        items: [
          {
            dishId: dish.id,
            name: dish.name,
            quantity,
            price: dish.price,
          },
        ],
        subtotal: dish.price * quantity,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setOrderDraft((current) => ({
        ...current,
        customerName: "",
        customerEmail: "",
        customerPhone: "",
        quantity: "1",
      }));
      setStatus(locale === "es" ? "Pedido creado." : "Order created.");
    } catch (caught) {
      setStatus(
        caught instanceof Error
          ? caught.message
          : locale === "es"
            ? "No se pudo crear el pedido."
            : "Could not create order.",
      );
    } finally {
      setBusy(null);
    }
  }

  async function updateOrderStatus(
    order: RestaurantOrder,
    status: RestaurantOrderStatus,
    fulfillmentStatus?: OrderFulfillmentStatus,
  ) {
    if (!db) {
      return;
    }

    const update: Record<string, unknown> = {
      status,
      updatedAt: serverTimestamp(),
    };

    if (fulfillmentStatus) {
      update.fulfillmentStatus = fulfillmentStatus;
    }

    await updateDoc(doc(db, "restaurantOrders", order.id), update);

    // Stripe-paid orders update loyalty once, authoritatively, from the
    // verified webhook. Keep this client-side increment only for legacy
    // pay-at-restaurant orders so completion cannot double-count revenue.
    if (status === "completed" && order.customerId && !order.payment) {
      const customerSpend = order.amounts
        ? getOrderNetMinor(order) / 100
        : order.subtotal;

      await setDoc(
        doc(db, "customerProfiles", order.customerId),
        {
          visits: increment(1),
          totalSpend: increment(customerSpend),
          lastOrderAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        },
        { merge: true },
      );
    }
  }

  async function createServiceRequest(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!db) {
      return;
    }

    const table = tables.find((item) => item.id === requestDraft.tableId);

    if (!table) {
      setStatus(
        locale === "es"
          ? "Crea o selecciona una mesa antes de agregar la solicitud."
          : "Create or select a table before adding a request.",
      );
      return;
    }

    setBusy("request");
    setStatus(null);

    try {
      await addDoc(collection(db, "serviceRequests"), {
        restaurantId: restaurant.id,
        tableId: table.id,
        tableLabel: table.name,
        requestType: requestDraft.requestType,
        status: "open",
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setStatus(
        locale === "es"
          ? "Solicitud al mesero creada."
          : "Waiter request created.",
      );
    } catch (caught) {
      setStatus(
        caught instanceof Error ? caught.message : "Could not create waiter request.",
      );
    } finally {
      setBusy(null);
    }
  }

  async function updateRequestStatus(
    request: ServiceRequest,
    nextStatus: ServiceRequestStatus,
  ) {
    if (!db) {
      return;
    }

    await updateDoc(doc(db, "serviceRequests", request.id), {
      status: nextStatus,
      updatedAt: serverTimestamp(),
    });
  }

  async function createPromotion(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!db || !promotionDraft.title.trim()) {
      return;
    }

    setBusy("promotion");
    setStatus(null);

    try {
      await addDoc(collection(db, "promotions"), {
        restaurantId: restaurant.id,
        title: promotionDraft.title.trim(),
        description: promotionDraft.description.trim(),
        code: promotionDraft.code.trim().toUpperCase(),
        discountLabel: promotionDraft.discountLabel.trim(),
        isActive: true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setPromotionDraft({
        title: "",
        description: "",
        code: "",
        discountLabel: "",
      });
      setStatus(
        locale === "es" ? "Promoción creada." : "Promotion created.",
      );
    } catch (caught) {
      setStatus(
        caught instanceof Error ? caught.message : "Could not create promotion.",
      );
    } finally {
      setBusy(null);
    }
  }

  async function togglePromotion(promotion: Promotion) {
    if (!db) {
      return;
    }

    await updateDoc(doc(db, "promotions", promotion.id), {
      isActive: !promotion.isActive,
      updatedAt: serverTimestamp(),
    });
  }

  async function addLoyaltyVisit(customer: CustomerProfile) {
    if (!db) {
      return;
    }

    await setDoc(
      doc(db, "customerProfiles", customer.id),
      {
        visits: increment(1),
        updatedAt: serverTimestamp(),
      },
      { merge: true },
    );
  }

  return (
    <div className="grid gap-6">
      <PageHeader
        eyebrow="Live workspace"
        title="Operations"
        description="Run today’s orders, kitchen queue, and guest service from one screen."
        action={
          <div className="flex items-center gap-2">
            <Badge>
              {translatePlanText(planLabel, locale)}{" "}
              {locale === "es" ? "operaciones" : "operations"}
            </Badge>
            <button
              className="grid size-10 place-items-center rounded-lg border border-brand-charcoal/10 bg-white text-brand-navy shadow-sm transition hover:border-brand-navy/25 hover:bg-brand-cream focus:outline-none focus:ring-2 focus:ring-brand-mint"
              type="button"
              aria-label={
                locale === "es"
                  ? "Abrir instrucciones de operaciones"
                  : "Open operations instructions"
              }
              title={
                locale === "es"
                  ? "Cómo funcionan las operaciones"
                  : "How operations works"
              }
              onClick={() => setInstructionsOpen(true)}
            >
              <CircleHelp className="size-5" />
            </button>
          </div>
        }
      />

      <section
        aria-label={
          locale === "es" ? "Resumen de operaciones" : "Operations insights"
        }
        className="grid grid-cols-2 gap-3 xl:grid-cols-4"
      >
        {[
          {
            label: locale === "es" ? "Ingresos completados" : "Completed revenue",
            value: formatMinorCurrency(
              totalRevenueMinor,
              summaryCurrency,
              locale,
            ),
            detail: `${completedOrders.length} ${
              locale === "es" ? "completados" : "completed"
            }`,
            icon: BarChart3,
          },
          {
            label: locale === "es" ? "Valor de pedidos abiertos" : "Open order value",
            value: formatMinorCurrency(
              openOrderValueMinor,
              summaryCurrency,
              locale,
            ),
            detail: `${activeOrders.length} ${
              locale === "es" ? "en curso" : "in progress"
            }`,
            icon: ShoppingBag,
          },
          {
            label: locale === "es" ? "Hora pico" : "Peak hour",
            value: peakHour,
            detail: `${locale === "es" ? "Prom." : "Avg."} ${formatMinorCurrency(
              averageOrderMinor,
              summaryCurrency,
              locale,
            )}`,
            icon: Clock3,
          },
          {
            label: locale === "es" ? "Plato popular" : "Popular dish",
            value:
              popularDish?.name ||
              (locale === "es" ? "Sin pedidos todavía" : "No orders yet"),
            detail: popularDish
              ? `${popularDish.quantity} ${
                  locale === "es" ? "pedidos" : "ordered"
                }`
              : `${abandonedOrders.length} ${
                  locale === "es" ? "abandonados" : "abandoned"
                }`,
            icon: CheckCircle2,
          },
        ].map((metric) => {
          const Icon = metric.icon;

          return (
            <div
              key={metric.label}
              className="flex min-w-0 items-center gap-3 rounded-xl border border-brand-charcoal/10 bg-white p-3 shadow-sm"
            >
              <span className="hidden size-9 shrink-0 place-items-center rounded-lg bg-brand-mint/35 text-brand-navy sm:grid">
                <Icon className="size-4" />
              </span>
              <div className="min-w-0">
                <p className="truncate text-[11px] font-bold uppercase tracking-wide text-brand-charcoal/45">
                  {metric.label}
                </p>
                <p className="mt-0.5 truncate text-lg font-bold text-brand-navy">
                  {metric.value}
                </p>
                <p className="truncate text-xs text-brand-charcoal/50">{metric.detail}</p>
              </div>
            </div>
          );
        })}
      </section>

      {status ? (
        <div className="rounded-lg border border-brand-mint bg-brand-mint/25 px-4 py-3 text-sm font-semibold text-brand-navy">
          {status}
        </div>
      ) : null}

      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1.65fr)_minmax(20rem,0.85fr)]">
        <section
          id="orders"
          className="scroll-mt-24 overflow-hidden rounded-xl border border-brand-charcoal/10 bg-white shadow-sm"
        >
          <div className="flex flex-col gap-4 border-b border-brand-charcoal/10 bg-brand-navy px-5 py-4 text-white sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-3">
              <span className="grid size-10 place-items-center rounded-lg bg-brand-mint text-brand-navy">
                <ShoppingBag className="size-5" />
              </span>
              <div>
                <h2 className="text-lg font-semibold">
                  {locale === "es"
                    ? "Pedidos y cola de cocina"
                    : "Orders & kitchen queue"}
                </h2>
                <p className="mt-0.5 text-xs text-white/65">
                  {locale === "es"
                    ? "Pedidos, estados, tiempos y preparación en vivo"
                    : "Live orders, status, timing, and fulfillment"}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <Badge className="border-white/15 bg-white/10 text-white">
                {activeOrders.length} {locale === "es" ? "activos" : "active"}
              </Badge>
              <Button
                className="h-10 bg-brand-mint text-brand-navy hover:bg-brand-mint/90"
                type="button"
                onClick={() => setOrderComposerOpen((current) => !current)}
              >
                <Plus className="size-4" />
                {locale === "es" ? "Nuevo pedido" : "New order"}
              </Button>
            </div>
          </div>

          <div className="p-5">
            {orderComposerOpen ? (
              <div className="mb-6 rounded-xl border border-brand-mint bg-brand-mint/10 p-4">
                <div className="mb-4 flex items-start justify-between gap-3">
                  <div>
                    <h3 className="font-semibold text-brand-charcoal">
                      {locale === "es"
                        ? "Crear un pedido del equipo"
                        : "Create a staff order"}
                    </h3>
                    <p className="mt-1 text-xs leading-5 text-brand-charcoal/55">
                      {locale === "es"
                        ? "Los pedidos QR de clientes aparecen automáticamente en la cola."
                        : "Guest QR orders appear in the queue automatically."}
                    </p>
                  </div>
                  <button
                    className="grid size-9 place-items-center rounded-lg text-brand-charcoal/60 hover:bg-white"
                    type="button"
                    aria-label={
                      locale === "es"
                        ? "Cerrar formulario de pedido"
                        : "Close order form"
                    }
                    onClick={() => setOrderComposerOpen(false)}
                  >
                    <X className="size-4" />
                  </button>
                </div>
                <form className="grid gap-3 lg:grid-cols-2" onSubmit={createOrder}>
          <label className="grid gap-2 text-sm font-medium text-brand-charcoal">
            {locale === "es" ? "Tipo de pedido" : "Order type"}
            <select
              className="h-11 rounded-lg border border-brand-charcoal/10 bg-white px-3 text-sm outline-none focus:border-brand-navy focus:ring-4 focus:ring-brand-mint/35"
              value={orderDraft.type}
              onChange={(event) =>
                setOrderDraft((current) => ({
                  ...current,
                  type: event.target.value as RestaurantOrderType,
                }))
              }
            >
              <option value="pickup">
                {locale === "es" ? "Para recoger" : "Pickup"}
              </option>
              <option value="table">
                {locale === "es" ? "Mesa" : "Table"}
              </option>
            </select>
          </label>
          <label className="grid gap-2 text-sm font-medium text-brand-charcoal">
            {locale === "es" ? "Mesa" : "Table"}
            <select
              className="h-11 rounded-lg border border-brand-charcoal/10 bg-white px-3 text-sm outline-none focus:border-brand-navy focus:ring-4 focus:ring-brand-mint/35 disabled:opacity-50"
              disabled={orderDraft.type !== "table"}
              value={orderDraft.tableId}
              onChange={(event) =>
                setOrderDraft((current) => ({ ...current, tableId: event.target.value }))
              }
            >
              <option value="">
                {locale === "es" ? "Seleccionar mesa" : "Select table"}
              </option>
              {activeTables.map((table) => (
                <option key={table.id} value={table.id}>
                  {table.name}
                </option>
              ))}
            </select>
          </label>
          <Field
            label={locale === "es" ? "Nombre del cliente" : "Customer name"}
            value={orderDraft.customerName}
            onChange={(event) =>
              setOrderDraft((current) => ({
                ...current,
                customerName: event.target.value,
              }))
            }
          />
          <Field
            label={locale === "es" ? "Correo del cliente" : "Customer email"}
            type="email"
            value={orderDraft.customerEmail}
            onChange={(event) =>
              setOrderDraft((current) => ({
                ...current,
                customerEmail: event.target.value,
              }))
            }
          />
          <label className="grid gap-2 text-sm font-medium text-brand-charcoal">
            {locale === "es" ? "Plato" : "Dish"}
            <select
              className="h-11 rounded-lg border border-brand-charcoal/10 bg-white px-3 text-sm outline-none focus:border-brand-navy focus:ring-4 focus:ring-brand-mint/35"
              value={selectedDishId}
              onChange={(event) =>
                setOrderDraft((current) => ({ ...current, dishId: event.target.value }))
              }
            >
              {dishes.map((dish) => (
                <option key={dish.id} value={dish.id}>
                  {dish.name} · {formatCurrency(dish.price)}
                </option>
              ))}
            </select>
          </label>
          <Field
            label={locale === "es" ? "Cantidad" : "Quantity"}
            type="number"
            min={1}
            value={orderDraft.quantity}
            onChange={(event) =>
              setOrderDraft((current) => ({
                ...current,
                quantity: event.target.value,
              }))
            }
          />
          <Field
            label={locale === "es" ? "Teléfono del cliente" : "Customer phone"}
            value={orderDraft.customerPhone}
            onChange={(event) =>
              setOrderDraft((current) => ({
                ...current,
                customerPhone: event.target.value,
              }))
            }
          />
          <Button className="self-end" disabled={busy === "order"} type="submit">
            {busy === "order" ? <Loader2 className="size-4 animate-spin" /> : <Plus className="size-4" />}
            {locale === "es" ? "Crear pedido" : "Create order"}
          </Button>
                </form>
              </div>
            ) : null}

        <div>
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h3 className="text-base font-semibold text-brand-charcoal">
                {locale === "es" ? "Lista de pedidos en vivo" : "Live order list"}
              </h3>
              <p className="mt-1 text-sm leading-6 text-brand-charcoal/60">
                {locale === "es"
                  ? "Los pedidos completados se ocultan salvo que selecciones ese filtro."
                  : "Completed orders are hidden unless the Completed filter is selected."}
              </p>
            </div>
            <Badge>
              {filteredOrders.length} {locale === "es" ? "mostrados" : "shown"}
            </Badge>
          </div>

          <div className="mt-4 flex gap-2 overflow-x-auto pb-1">
            {orderStatusFilterOptions.map((option) => {
              const count =
                option.value === "active"
                  ? activeOrders.length
                  : orders.filter((order) =>
                      matchesOrderFilter(order, option.value),
                    ).length;
              const selected = orderFilter === option.value;

              return (
                <button
                  key={option.value}
                  className={cn(
                    "inline-flex h-10 shrink-0 items-center gap-2 rounded-full border px-4 text-sm font-semibold transition",
                    selected
                      ? "border-brand-navy bg-brand-navy text-white shadow-sm"
                      : "border-brand-charcoal/10 bg-white text-brand-charcoal hover:border-brand-navy hover:text-brand-navy",
                  )}
                  onClick={() => setOrderFilter(option.value)}
                  type="button"
                >
                  {translateOperationText(option.label, locale)}
                  <span
                    className={cn(
                      "rounded-full px-2 py-0.5 text-xs",
                      selected ? "bg-white/15 text-white" : "bg-brand-cream",
                    )}
                  >
                    {count}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="mt-4 grid max-h-[42rem] gap-3 overflow-y-auto pr-1">
            {filteredOrders.length ? (
              filteredOrders.map((order) => {
                const next = nextOrderTransition(order);
                const kitchenStatus = getKitchenStatusLabel(order);
                const payment = paymentBadge(order, locale);
                const fulfillment = getFulfillmentStatus(order);
                const showPaymentDetails = Boolean(
                  order.payment &&
                    ["paid", "partially_refunded", "refunded"].includes(
                      order.payment.status,
                    ),
                );

                return (
                  <div
                    key={order.id}
                    className="grid gap-3 rounded-lg border border-brand-charcoal/10 bg-white p-4 lg:grid-cols-[1fr_auto] lg:items-center"
                  >
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="font-semibold text-brand-charcoal">
                          {order.orderNumber} ·{" "}
                          {order.customerName ||
                            order.customer?.name ||
                            (locale === "es" ? "Cliente de mesa" : "Table guest")}
                        </p>
                        <Badge className={getOrderStatusTone(kitchenStatus)}>
                          {translateOperationText(
                            kitchenStatus,
                            locale,
                          )}
                        </Badge>
                        <Badge className={payment.className}>
                          {payment.label}
                        </Badge>
                        <Badge>
                          {order.type === "pickup"
                            ? locale === "es"
                              ? "Para recoger"
                              : "Pickup"
                            : order.tableLabel}
                        </Badge>
                      </div>
                      <p className="mt-2 text-sm text-brand-charcoal/65">
                        {order.items
                          .map((item) => `${item.quantity}x ${item.name}`)
                          .join(", ")}{" "}
                        · {formatOrderTotal(order, locale, summaryCurrency)}
                      </p>
                      {showPaymentDetails ? (
                        <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs font-medium text-brand-charcoal/55">
                          <span>
                            {locale === "es" ? "Total" : "Total"}{" "}
                            {formatOrderTotal(order, locale, summaryCurrency)}
                          </span>
                          {order.amounts?.tip ? (
                            <span>
                              {locale === "es" ? "Propina" : "Tip"}{" "}
                              {formatMinorCurrency(
                                order.amounts.tip,
                                order.amounts.currency || summaryCurrency,
                                locale,
                              )}
                            </span>
                          ) : null}
                          {order.payment?.paidAt ? (
                            <span>
                              {locale === "es" ? "Pagado" : "Paid"}{" "}
                              {formatDateTime(order.payment.paidAt, locale)}
                            </span>
                          ) : null}
                          {order.payment?.paymentMethodType ? (
                            <span>
                              {locale === "es" ? "Método" : "Method"}{" "}
                              {normalizeStatusLabel(
                                order.payment.paymentMethodType,
                              )}
                            </span>
                          ) : null}
                        </div>
                      ) : null}
                      <div className="mt-2 flex flex-wrap items-center gap-2">
                        <span className="inline-flex items-center gap-1 rounded-full bg-brand-mint/40 px-3 py-1 text-xs font-bold text-brand-navy">
                          <Clock3 className="size-3.5" />
                          {fulfillment === "completed"
                            ? `${locale === "es" ? "Completado en" : "Completed in"} ${getOrderDuration(order, now)}`
                            : `${locale === "es" ? "Abierto" : "Open"} ${getOrderDuration(order, now)}`}
                        </span>
                        <span className="text-xs font-medium text-brand-charcoal/45">
                          {locale === "es" ? "Creado" : "Placed"}{" "}
                          {formatDateTime(order.createdAt, locale)}
                        </span>
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-2 lg:justify-end">
                      {next ? (
                        <Button
                          type="button"
                          onClick={() =>
                            updateOrderStatus(
                              order,
                              next.status,
                              next.fulfillmentStatus,
                            )
                          }
                        >
                          {locale === "es" ? "Mover a" : "Move to"}{" "}
                          {translateOperationText(next.label, locale)}
                        </Button>
                      ) : null}
                      {!["expired", "cancelled", "completed"].includes(
                        fulfillment,
                      ) ? (
                        <Button
                          type="button"
                          variant="secondary"
                          onClick={() =>
                            updateOrderStatus(
                              order,
                              order.fulfillmentStatus
                                ? "cancelled"
                                : "abandoned",
                              order.fulfillmentStatus
                                ? "cancelled"
                                : undefined,
                            )
                          }
                        >
                          {locale === "es" ? "Abandonar" : "Abandon"}
                        </Button>
                      ) : null}
                    </div>
                  </div>
                );
              })
            ) : (
              <p className="rounded-lg bg-brand-cream px-4 py-3 text-sm font-semibold text-brand-charcoal/60">
                {locale === "es" ? "No hay pedidos" : "No"}{" "}
                {translateOperationText(
                  orderFilter === "active"
                    ? "Active"
                    : orderStatusLabels[orderFilter],
                  locale,
                ).toLowerCase()}{" "}
                {locale === "es" ? "para mostrar." : "orders to show."}
              </p>
            )}
          </div>
        </div>
          </div>
        </section>

        <section
          id="waiter-requests"
          className="scroll-mt-24 overflow-hidden rounded-xl border border-brand-charcoal/10 bg-white shadow-sm xl:sticky xl:top-24"
        >
          <div className="flex items-center justify-between gap-3 border-b border-brand-charcoal/10 bg-amber-50 px-5 py-4">
            <div className="flex items-center gap-3">
              <span className="grid size-10 place-items-center rounded-lg bg-amber-100 text-amber-800">
                <Bell className="size-5" />
              </span>
              <div>
                <h2 className="font-semibold text-brand-charcoal">
                  {locale === "es" ? "Solicitudes al mesero" : "Waiter requests"}
                </h2>
                <p className="mt-0.5 text-xs text-brand-charcoal/55">
                  {locale === "es"
                    ? "Solicitudes de clientes pendientes"
                    : "Guest calls needing attention"}
                </p>
              </div>
            </div>
            <Badge className={openRequests.length ? "bg-amber-100 text-amber-800" : "bg-white"}>
              {openRequests.length} {locale === "es" ? "abiertas" : "open"}
            </Badge>
          </div>

          <div className="p-5">
            <Button
              className="w-full"
              variant="secondary"
              type="button"
              onClick={() => setRequestComposerOpen((current) => !current)}
            >
              <Plus className="size-4" />
              {locale === "es"
                ? "Agregar solicitud al mesero"
                : "Add waiter request"}
            </Button>

          {requestComposerOpen ? (
            <form className="mt-4 grid gap-3 rounded-lg bg-brand-cream p-3" onSubmit={createServiceRequest}>
            <label className="grid gap-2 text-sm font-medium text-brand-charcoal">
              {locale === "es" ? "Mesa" : "Table"}
              <select
                className="h-11 rounded-lg border border-brand-charcoal/10 bg-white px-3 text-sm outline-none focus:border-brand-navy focus:ring-4 focus:ring-brand-mint/35"
                value={requestDraft.tableId}
                onChange={(event) =>
                  setRequestDraft((current) => ({
                    ...current,
                    tableId: event.target.value,
                  }))
                }
              >
                <option value="">
                  {locale === "es" ? "Seleccionar mesa" : "Select table"}
                </option>
                {activeTables.map((table) => (
                  <option key={table.id} value={table.id}>
                    {table.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="grid gap-2 text-sm font-medium text-brand-charcoal">
              {locale === "es" ? "Solicitud" : "Request"}
              <select
                className="h-11 rounded-lg border border-brand-charcoal/10 bg-white px-3 text-sm outline-none focus:border-brand-navy focus:ring-4 focus:ring-brand-mint/35"
                value={requestDraft.requestType}
                onChange={(event) =>
                  setRequestDraft((current) => ({
                    ...current,
                    requestType: event.target.value as ServiceRequestType,
                  }))
                }
              >
                {serviceRequestTypes.map((item) => (
                  <option key={item.value} value={item.value}>
                    {translateOperationText(item.label, locale)}
                  </option>
                ))}
              </select>
            </label>
            <Button className="self-end" disabled={busy === "request"} type="submit">
              {busy === "request" ? <Loader2 className="size-4 animate-spin" /> : <Plus className="size-4" />}
              {locale === "es" ? "Agregar solicitud" : "Add request"}
            </Button>
          </form>
          ) : null}

          <div className="mt-4 grid max-h-[38rem] gap-3 overflow-y-auto pr-1">
            {openRequests.length ? (
              openRequests.slice(0, 12).map((request) => (
                <div
                  key={request.id}
                    className="grid gap-3 rounded-lg border border-brand-charcoal/10 bg-white p-4"
                >
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="font-semibold text-brand-charcoal">
                        {request.tableLabel}
                      </p>
                      <Badge>
                        {translateOperationText(
                          serviceRequestTypes.find(
                            (item) => item.value === request.requestType,
                          )?.label || normalizeStatusLabel(request.requestType),
                          locale,
                        )}
                      </Badge>
                      <Badge>
                        {translateOperationText(
                          normalizeStatusLabel(request.status),
                          locale,
                        )}
                      </Badge>
                    </div>
                    <p className="mt-1 text-xs font-medium text-brand-charcoal/45">
                      {formatDateTime(request.createdAt, locale)}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {request.status === "open" ? (
                      <Button
                        type="button"
                        onClick={() => updateRequestStatus(request, "acknowledged")}
                      >
                        {locale === "es" ? "Atender" : "Acknowledge"}
                      </Button>
                    ) : null}
                    {request.status !== "resolved" ? (
                      <Button
                        type="button"
                        variant="secondary"
                        onClick={() => updateRequestStatus(request, "resolved")}
                      >
                        {locale === "es" ? "Resolver" : "Resolve"}
                      </Button>
                    ) : null}
                  </div>
                </div>
              ))
            ) : (
              <p className="rounded-lg bg-brand-cream px-4 py-3 text-sm font-semibold text-brand-charcoal/60">
                {locale === "es"
                  ? "No hay solicitudes abiertas. Todo está al día."
                  : "No open requests. You're all caught up."}
              </p>
            )}
          </div>
          </div>
        </section>
      </div>

      <OperationSection
        id="table-qr"
        title={locale === "es" ? "Códigos QR de mesa" : "Table QR codes"}
        description={
          locale === "es"
            ? "Crea enlaces de menú específicos para el QR de cada mesa."
            : "Create table-specific menu links for QR placement."
        }
        icon={QrCode}
        badge={
          <Badge>
            {activeTables.length} {locale === "es" ? "activas" : "active"}
          </Badge>
        }
      >
        <form className="grid gap-3 sm:grid-cols-[1fr_120px_auto]" onSubmit={createTable}>
          <Field
            label={locale === "es" ? "Nombre de la mesa" : "Table name"}
            value={tableDraft.name}
            onChange={(event) =>
              setTableDraft((current) => ({ ...current, name: event.target.value }))
            }
          />
          <Field
            label={locale === "es" ? "Asientos" : "Seats"}
            type="number"
            min={1}
            value={tableDraft.seats}
            onChange={(event) =>
              setTableDraft((current) => ({ ...current, seats: event.target.value }))
            }
          />
          <Button className="self-end" disabled={busy === "table"} type="submit">
            {busy === "table" ? <Loader2 className="size-4 animate-spin" /> : <Plus className="size-4" />}
            {locale === "es" ? "Agregar mesa" : "Add table"}
          </Button>
        </form>

        <div className="mt-5 grid gap-3">
          {loading ? (
            <p className="text-sm font-semibold text-brand-charcoal/55">
              {locale === "es"
                ? "Cargando códigos QR de mesa..."
                : "Loading table QRs..."}
            </p>
          ) : tables.length ? (
            tables.map((table) => (
              <TableQrCard
                key={table.id}
                restaurant={restaurant}
                table={table}
                onToggle={toggleTable}
              />
            ))
          ) : (
            <p className="rounded-lg bg-brand-cream px-4 py-3 text-sm font-semibold text-brand-charcoal/60">
              {locale === "es"
                ? "Todavía no hay mesas. Agrega una para generar su código QR."
                : "No tables yet. Add one to generate a table-specific QR code."}
            </p>
          )}
        </div>
      </OperationSection>

      <OperationSection
        id="customers"
        title={
          locale === "es" ? "Clientes y fidelidad" : "Customers and loyalty"
        }
        description={
          locale === "es"
            ? "Los perfiles se crean desde los pedidos y registran las visitas de fidelidad."
            : "Customer profiles are created from orders and can track loyalty visits."
        }
        icon={Users}
        badge={
          <Badge>
            {customers.length} {locale === "es" ? "perfiles" : "profiles"}
          </Badge>
        }
      >
        <div className="grid gap-3">
          {customers.length ? (
            customers.slice(0, 8).map((customer) => (
              <div
                key={customer.id}
                className="grid gap-3 rounded-lg border border-brand-charcoal/10 bg-white p-4 sm:grid-cols-[1fr_auto] sm:items-center"
              >
                <div>
                  <p className="font-semibold text-brand-charcoal">{customer.name}</p>
                  <p className="mt-1 text-sm text-brand-charcoal/60">
                    {customer.email ||
                      customer.phone ||
                      (locale === "es" ? "Sin contacto" : "No contact")}{" "}
                    · {customer.visits || 0}{" "}
                    {locale === "es" ? "visitas" : "visits"} ·{" "}
                    {formatCurrency(customer.totalSpend || 0)}
                  </p>
                  <p className="mt-1 text-xs font-medium text-brand-charcoal/45">
                    {locale === "es" ? "Último pedido" : "Last order"}{" "}
                    {formatDateTime(customer.lastOrderAt, locale)}
                  </p>
                </div>
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => addLoyaltyVisit(customer)}
                >
                  {locale === "es"
                    ? "Agregar visita de fidelidad"
                    : "Add loyalty visit"}
                </Button>
              </div>
            ))
          ) : (
            <p className="rounded-lg bg-brand-cream px-4 py-3 text-sm font-semibold text-brand-charcoal/60">
              {locale === "es"
                ? "Crea un pedido con datos del cliente para iniciar un perfil."
                : "Create an order with customer details to start a profile."}
            </p>
          )}
        </div>
      </OperationSection>

      <OperationSection
        id="promotions"
        title={locale === "es" ? "Promociones" : "Promotions"}
        description={
          locale === "es"
            ? "Crea promociones y cupones para las campañas del restaurante."
            : "Create active promotions and coupon codes for restaurant campaigns."
        }
        icon={TicketPercent}
        badge={
          <Badge>
            {promotions.filter((promotion) => promotion.isActive).length}{" "}
            {locale === "es" ? "activas" : "active"}
          </Badge>
        }
      >
        <form className="grid gap-3 lg:grid-cols-2" onSubmit={createPromotion}>
          <Field
            label={
              locale === "es" ? "Título de la promoción" : "Promotion title"
            }
            value={promotionDraft.title}
            onChange={(event) =>
              setPromotionDraft((current) => ({
                ...current,
                title: event.target.value,
              }))
            }
          />
          <Field
            label={locale === "es" ? "Código del cupón" : "Coupon code"}
            value={promotionDraft.code}
            onChange={(event) =>
              setPromotionDraft((current) => ({
                ...current,
                code: event.target.value,
              }))
            }
          />
          <Field
            label={
              locale === "es" ? "Texto del descuento" : "Discount label"
            }
            placeholder={locale === "es" ? "20% de descuento" : "20% off"}
            value={promotionDraft.discountLabel}
            onChange={(event) =>
              setPromotionDraft((current) => ({
                ...current,
                discountLabel: event.target.value,
              }))
            }
          />
          <TextareaField
            label={locale === "es" ? "Descripción" : "Description"}
            value={promotionDraft.description}
            onChange={(event) =>
              setPromotionDraft((current) => ({
                ...current,
                description: event.target.value,
              }))
            }
          />
          <Button className="lg:col-span-2" disabled={busy === "promotion"} type="submit">
            {busy === "promotion" ? <Loader2 className="size-4 animate-spin" /> : <Plus className="size-4" />}
            {locale === "es" ? "Crear promoción" : "Create promotion"}
          </Button>
        </form>

        <div className="mt-6 grid gap-3 lg:grid-cols-2">
          {promotions.length ? (
            promotions.map((promotion) => (
              <div
                key={promotion.id}
                className="grid gap-3 rounded-lg border border-brand-charcoal/10 bg-white p-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="font-semibold text-brand-charcoal">
                      {promotion.title}
                    </p>
                    <p className="mt-1 text-sm text-brand-charcoal/60">
                      {promotion.discountLabel ||
                        (locale === "es" ? "Promoción" : "Promotion")}{" "}
                      · {promotion.code || (locale === "es" ? "Sin código" : "No code")}
                    </p>
                  </div>
                  <Badge
                    className={promotion.isActive ? "bg-brand-mint/45 text-brand-navy" : ""}
                  >
                    {translateOperationText(
                      promotion.isActive ? "Active" : "Paused",
                      locale,
                    )}
                  </Badge>
                </div>
                {promotion.description ? (
                  <p className="text-sm leading-6 text-brand-charcoal/65">
                    {promotion.description}
                  </p>
                ) : null}
                <Button
                  className="w-fit"
                  type="button"
                  variant="secondary"
                  onClick={() => togglePromotion(promotion)}
                >
                  {promotion.isActive
                    ? locale === "es"
                      ? "Pausar"
                      : "Pause"
                    : locale === "es"
                      ? "Activar"
                      : "Activate"}
                </Button>
              </div>
            ))
          ) : (
            <p className="rounded-lg bg-brand-cream px-4 py-3 text-sm font-semibold text-brand-charcoal/60 lg:col-span-2">
              {locale === "es"
                ? "Todavía no hay promociones."
                : "No promotions yet."}
            </p>
          )}
        </div>
      </OperationSection>

      {instructionsOpen ? (
        <div className="fixed inset-0 z-50 grid place-items-center p-4 sm:p-6">
          <button
            className="absolute inset-0 bg-brand-charcoal/60 backdrop-blur-sm"
            type="button"
            aria-label={
              locale === "es"
                ? "Cerrar instrucciones de operaciones"
                : "Close operations instructions"
            }
            onClick={() => setInstructionsOpen(false)}
          />
          <section
            className="relative max-h-[90vh] w-full max-w-4xl overflow-y-auto rounded-2xl bg-white shadow-2xl"
            role="dialog"
            aria-modal="true"
            aria-labelledby="operations-help-title"
          >
            <div className="sticky top-0 z-10 flex items-start justify-between gap-4 border-b border-brand-charcoal/10 bg-white/95 p-5 backdrop-blur sm:p-6">
              <div>
                <p className="text-xs font-bold uppercase text-brand-navy">
                  {locale === "es" ? "Guía del equipo" : "Staff guide"}
                </p>
                <h2 id="operations-help-title" className="mt-1 text-2xl font-bold text-brand-navy">
                  {locale === "es"
                    ? "Cómo usar operaciones"
                    : "How to use operations"}
                </h2>
                <p className="mt-1 text-sm text-brand-charcoal/60">
                  {locale === "es"
                    ? "Desde configurar una mesa hasta completar un pedido en seis pasos."
                    : "From table setup to a completed order in six steps."}
                </p>
              </div>
              <button
                className="grid size-10 shrink-0 place-items-center rounded-lg border border-brand-charcoal/10 text-brand-charcoal hover:bg-brand-cream"
                type="button"
                aria-label={
                  locale === "es" ? "Cerrar instrucciones" : "Close instructions"
                }
                onClick={() => setInstructionsOpen(false)}
              >
                <X className="size-5" />
              </button>
            </div>
            <div className="grid gap-3 p-5 sm:grid-cols-2 sm:p-6">
              {operationInstructions.map((item) => {
                const Icon = item.icon;

                return (
                  <div key={item.title} className="rounded-xl border border-brand-charcoal/10 bg-brand-cream/55 p-4">
                    <div className="flex items-center gap-3">
                      <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-brand-mint/45 text-brand-navy">
                        <Icon className="size-4" />
                      </span>
                      <h3 className="text-sm font-semibold text-brand-charcoal">
                        {translateOperationText(item.title, locale)}
                      </h3>
                    </div>
                    <p className="mt-3 text-xs leading-5 text-brand-charcoal/65">
                      {translateOperationText(item.body, locale)}
                    </p>
                  </div>
                );
              })}
            </div>
          </section>
        </div>
      ) : null}
    </div>
  );
}
