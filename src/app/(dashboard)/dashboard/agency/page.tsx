"use client";

import {
  BarChart3,
  Building2,
  Files,
  FolderKanban,
  Gauge,
  Library,
  Plus,
  ReceiptText,
  ShieldCheck,
  UserPlus,
} from "lucide-react";
import { useState } from "react";
import { useAuth } from "@/components/auth/auth-provider";
import { useLocale } from "@/components/i18n/locale-provider";
import { useDashboardData } from "@/components/dashboard/dashboard-data-provider";
import {
  DashboardError,
  DashboardLoading,
  EmptyRestaurantState,
} from "@/components/dashboard/dashboard-state";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { PageHeader, Panel } from "@/components/ui/section";
import { createPartnerRestaurant } from "@/lib/firebase/firestore";
import {
  canManageMultipleRestaurants,
  getPlanDetails,
} from "@/lib/plans";
import { translatePlanText } from "@/lib/plan-localization";
import { slugify } from "@/lib/utils";
import { Restaurant, SubscriptionTier } from "@/types";

const partnerCapabilities = [
  {
    title: "Client management",
    detail: "Track client restaurants from one dashboard. Full CRM workflows are prepared as a future module.",
    icon: FolderKanban,
    state: "Architecture ready",
  },
  {
    title: "Invite restaurant owners",
    detail: "RBAC permissions are in place. Invite email flows will connect to this permission layer next.",
    icon: UserPlus,
    state: "Permission ready",
  },
  {
    title: "Invite staff",
    detail: "Staff roles are defined for Owner, Manager, and Staff access boundaries.",
    icon: UserPlus,
    state: "Permission ready",
  },
  {
    title: "Cross restaurant analytics",
    detail: "Restaurant-level analytics are already scoped and can roll up across this restaurant list.",
    icon: BarChart3,
    state: "Data ready",
  },
  {
    title: "Shared media library",
    detail: "Storage accounting is centralized. Shared media library UI is planned for Partner workflows.",
    icon: Library,
    state: "Flag ready",
  },
  {
    title: "Bulk menu updates",
    detail: "Bulk operations will use this restaurant selection model without changing dashboard structure.",
    icon: Files,
    state: "Flag ready",
  },
  {
    title: "Centralized billing",
    detail: "Partner subscriptions bill from one Stripe customer and sync all owned restaurants.",
    icon: ReceiptText,
    state: "Live architecture",
  },
  {
    title: "White label reports",
    detail: "Reporting permissions and plan flags are ready for generated agency reports.",
    icon: ShieldCheck,
    state: "Flag ready",
  },
] as const;

const agencySpanish: Record<string, string> = {
  "Client management": "Gestión de clientes",
  "Track client restaurants from one dashboard. Full CRM workflows are prepared as a future module.":
    "Administra restaurantes clientes desde un solo panel. Los flujos completos de CRM están preparados como un módulo futuro.",
  "Invite restaurant owners": "Invitar propietarios",
  "RBAC permissions are in place. Invite email flows will connect to this permission layer next.":
    "Los permisos por rol ya están disponibles. Los correos de invitación se conectarán a esta capa.",
  "Invite staff": "Invitar al equipo",
  "Staff roles are defined for Owner, Manager, and Staff access boundaries.":
    "Los roles de propietario, gerente y personal ya tienen límites de acceso definidos.",
  "Cross restaurant analytics": "Analíticas entre restaurantes",
  "Restaurant-level analytics are already scoped and can roll up across this restaurant list.":
    "Las analíticas por restaurante pueden consolidarse en esta lista.",
  "Shared media library": "Biblioteca multimedia compartida",
  "Storage accounting is centralized. Shared media library UI is planned for Partner workflows.":
    "El almacenamiento está centralizado y la biblioteca compartida está prevista para el flujo Socio.",
  "Bulk menu updates": "Actualizaciones masivas de menú",
  "Bulk operations will use this restaurant selection model without changing dashboard structure.":
    "Las operaciones masivas usarán este selector sin cambiar la estructura del panel.",
  "Centralized billing": "Facturación centralizada",
  "Partner subscriptions bill from one Stripe customer and sync all owned restaurants.":
    "Las suscripciones Socio facturan a un solo cliente de Stripe y sincronizan sus restaurantes.",
  "White label reports": "Informes de marca blanca",
  "Reporting permissions and plan flags are ready for generated agency reports.":
    "Los permisos y funciones están preparados para generar informes de agencia.",
  "Architecture ready": "Arquitectura lista",
  "Permission ready": "Permisos listos",
  "Data ready": "Datos listos",
  "Flag ready": "Función preparada",
  "Live architecture": "Arquitectura activa",
};

function translateAgencyText(value: string, locale: "en" | "es") {
  return locale === "es" ? agencySpanish[value] || value : value;
}

function formatRestaurantLimit(limit: number, locale: "en" | "es") {
  return Number.isFinite(limit)
    ? String(limit)
    : locale === "es"
      ? "Ilimitado"
      : "Unlimited";
}

function createRestaurantCopy({
  source,
  ownerId,
  index,
}: {
  source: Restaurant;
  ownerId: string;
  index: number;
}): Restaurant {
  const id =
    typeof crypto !== "undefined" && "randomUUID" in crypto
      ? `restaurant_${crypto.randomUUID()}`
      : `restaurant_${Date.now()}`;
  const name = `Client Restaurant ${index}`;

  return {
    ...source,
    id,
    ownerId,
    name,
    slug: `${slugify(name)}-${id.slice(-6).toLowerCase()}`,
    socialLinks: {
      instagram: "",
      facebook: "",
      linkedin: "",
      custom: [],
    },
    actionLinks: [],
    plan: source.subscriptionPlan || source.plan || SubscriptionTier.Partner,
    subscriptionPlan:
      source.subscriptionPlan || source.plan || SubscriptionTier.Partner,
    subscriptionStatus: source.subscriptionStatus || "active",
    storageUsedBytes: 0,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
}

export default function AgencyPage() {
  const { user } = useAuth();
  const { locale } = useLocale();
  const {
    restaurant,
    restaurants,
    activeRestaurantId,
    setActiveRestaurantId,
    subscription,
    userProfile,
    loading,
    error,
  } = useDashboardData();
  const [creating, setCreating] = useState(false);
  const [status, setStatus] = useState<string | null>(null);

  if (loading) {
    return <DashboardLoading />;
  }

  if (error) {
    return <DashboardError message={error} />;
  }

  if (!restaurant) {
    return <EmptyRestaurantState />;
  }

  const plan = subscription?.plan || restaurant.subscriptionPlan || restaurant.plan;
  const details = getPlanDetails(plan);
  const restaurantLimit = details.permissions.restaurants;
  const canCreateRestaurant =
    Number.isFinite(restaurantLimit) ? restaurants.length < restaurantLimit : true;
  const hasPartnerAccess = canManageMultipleRestaurants(plan, userProfile);

  if (!hasPartnerAccess) {
    return (
      <DashboardError
        message={
          locale === "es"
            ? "El panel de agencia está disponible en los planes Socio y Empresarial."
            : "The agency dashboard is available on Partner and Enterprise plans."
        }
      />
    );
  }

  async function createTestRestaurant() {
    if (!user || !restaurant || !canCreateRestaurant) {
      return;
    }

    setCreating(true);
    setStatus(null);

    try {
      const nextRestaurant = createRestaurantCopy({
        source: restaurant,
        ownerId: user.uid,
        index: restaurants.length + 1,
      });

      await createPartnerRestaurant({
        sourceRestaurantId: restaurant.id,
        restaurant: nextRestaurant,
      });
      setActiveRestaurantId(nextRestaurant.id);
      setStatus(
        locale === "es"
          ? "Restaurante de prueba creado. Usa el selector para cambiar de cliente."
          : "Test restaurant created. Use the switcher to move between clients.",
      );
    } catch (caught) {
      setStatus(
        caught instanceof Error
          ? caught.message
          : locale === "es"
            ? "No se pudo crear el restaurante de prueba."
            : "Could not create the test restaurant.",
      );
    } finally {
      setCreating(false);
    }
  }

  return (
    <div className="grid gap-8">
      <PageHeader
        eyebrow="Partner"
        title="Agency dashboard"
        description="Manage client restaurants from one dashboard. This screen exposes the Partner architecture so you can test switching, limits, centralized billing, and future agency modules."
        action={
          <Badge>
            {translatePlanText(details.name, locale)} ·{" "}
            {locale === "es" ? "Acceso de agencia" : "Agency access"}
          </Badge>
        }
      />

      <div className="grid gap-4 md:grid-cols-3">
        <Panel className="p-5">
          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="text-sm font-semibold text-brand-charcoal/60">
                {locale === "es" ? "Restaurantes" : "Restaurants"}
              </p>
              <h2 className="mt-2 text-3xl font-semibold text-brand-charcoal">
                {restaurants.length}/{formatRestaurantLimit(restaurantLimit, locale)}
              </h2>
            </div>
            <span className="grid size-12 place-items-center rounded-lg bg-brand-mint/35 text-brand-navy">
              <Building2 className="size-5" />
            </span>
          </div>
        </Panel>
        <Panel className="p-5">
          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="text-sm font-semibold text-brand-charcoal/60">
                {locale === "es" ? "Almacenamiento" : "Storage"}
              </p>
              <h2 className="mt-2 text-3xl font-semibold text-brand-charcoal">
                {locale === "es" ? "Ilimitado" : "Unlimited"}
              </h2>
            </div>
            <span className="grid size-12 place-items-center rounded-lg bg-brand-mint/35 text-brand-navy">
              <Gauge className="size-5" />
            </span>
          </div>
        </Panel>
        <Panel className="p-5">
          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="text-sm font-semibold text-brand-charcoal/60">
                {locale === "es" ? "Funciones" : "Flags"}
              </p>
              <h2 className="mt-2 text-lg font-semibold text-brand-charcoal">
                {locale === "es"
                  ? "Límites de restaurantes · Panel de agencia"
                  : "Restaurant limits · Agency dashboard"}
              </h2>
            </div>
            <span className="grid size-12 place-items-center rounded-lg bg-brand-mint/35 text-brand-navy">
              <ShieldCheck className="size-5" />
            </span>
          </div>
        </Panel>
      </div>

      <Panel className="p-5">
        <div className="grid gap-5 lg:grid-cols-[1fr_auto] lg:items-end">
          <div>
            <h2 className="text-lg font-semibold text-brand-charcoal">
              {locale === "es" ? "Selector de restaurante" : "Restaurant switcher"}
            </h2>
            <p className="mt-2 max-w-2xl text-sm leading-6 text-brand-charcoal/70">
              {locale === "es"
                ? "Las cuentas Socio pueden administrar hasta cinco restaurantes desde el mismo panel. Crea uno de prueba para verificar el selector."
                : "Partner accounts can manage up to five client restaurants from the same dashboard. Create a test restaurant to verify the switcher."}
            </p>
          </div>
          <Button
            disabled={creating || !canCreateRestaurant}
            onClick={createTestRestaurant}
          >
            <Plus className="size-4" />
            {creating
              ? locale === "es"
                ? "Creando..."
                : "Creating..."
              : locale === "es"
                ? "Crear restaurante de prueba"
                : "Create test restaurant"}
          </Button>
        </div>
        {status ? (
          <p className="mt-4 rounded-lg border border-brand-charcoal/10 bg-brand-cream px-3 py-2 text-sm font-semibold text-brand-charcoal/80">
            {status}
          </p>
        ) : null}
        {!canCreateRestaurant ? (
          <p className="mt-4 rounded-lg border border-brand-charcoal/10 bg-brand-cream px-3 py-2 text-sm font-semibold text-brand-charcoal/80">
            {locale === "es"
              ? "Este espacio Socio alcanzó su límite de restaurantes."
              : "This Partner workspace has reached its restaurant limit."}
          </p>
        ) : null}
        <div className="mt-5 divide-y divide-brand-charcoal/10 rounded-lg border border-brand-charcoal/10">
          {restaurants.map((item) => (
            <button
              key={item.id}
              className="flex w-full items-center justify-between gap-4 p-4 text-left transition hover:bg-brand-cream"
              onClick={() => setActiveRestaurantId(item.id)}
              type="button"
            >
              <span>
                <span className="block font-semibold text-brand-charcoal">
                  {item.name}
                </span>
                <span className="mt-1 block text-sm text-brand-charcoal/60">
                  /menu/{item.slug}
                </span>
              </span>
              {item.id === activeRestaurantId ? (
                <Badge>{locale === "es" ? "Activo" : "Active"}</Badge>
              ) : (
                <Badge>{locale === "es" ? "Cambiar" : "Switch"}</Badge>
              )}
            </button>
          ))}
        </div>
      </Panel>

      <div className="grid gap-4 lg:grid-cols-2">
        {partnerCapabilities.map((capability) => {
          const Icon = capability.icon;

          return (
            <Panel key={capability.title} className="p-5">
              <div className="flex items-start gap-4">
                <span className="grid size-11 shrink-0 place-items-center rounded-lg bg-brand-mint/35 text-brand-navy">
                  <Icon className="size-5" />
                </span>
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-lg font-semibold text-brand-charcoal">
                      {translateAgencyText(capability.title, locale)}
                    </h2>
                    <Badge>{translateAgencyText(capability.state, locale)}</Badge>
                  </div>
                  <p className="mt-2 text-sm leading-6 text-brand-charcoal/70">
                    {translateAgencyText(capability.detail, locale)}
                  </p>
                </div>
              </div>
            </Panel>
          );
        })}
      </div>
    </div>
  );
}
