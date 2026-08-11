"use client";

import { AlertCircle, Loader2, Store } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Panel } from "@/components/ui/section";
import { useLocale } from "@/components/i18n/locale-provider";

export function DashboardLoading() {
  const { t } = useLocale();

  return (
    <Panel className="grid min-h-80 place-items-center p-8">
      <div className="text-center">
        <Loader2 className="mx-auto size-8 animate-spin text-brand-navy" />
        <p className="mt-4 text-sm font-semibold text-brand-charcoal/80">
          {t("state.loadingRestaurant", "Loading your restaurant workspace...")}
        </p>
      </div>
    </Panel>
  );
}

export function DashboardError({ message }: { message: string }) {
  const { t } = useLocale();

  return (
    <Panel className="p-5">
      <div className="flex items-start gap-3">
        <span className="grid size-10 place-items-center rounded-lg bg-red-50 text-red-700">
          <AlertCircle className="size-5" />
        </span>
        <div>
          <h2 className="font-semibold text-brand-charcoal">
            {t("state.workspaceError", "Workspace error")}
          </h2>
          <p className="mt-1 text-sm leading-6 text-brand-charcoal/70">{message}</p>
        </div>
      </div>
    </Panel>
  );
}

export function EmptyRestaurantState() {
  const { t } = useLocale();

  return (
    <Panel className="grid min-h-80 place-items-center p-8">
      <div className="max-w-md text-center">
        <span className="mx-auto grid size-12 place-items-center rounded-lg bg-brand-mint/25 text-brand-navy">
          <Store className="size-6" />
        </span>
        <h2 className="mt-4 text-xl font-semibold text-brand-charcoal">
          {t("state.settingUp", "Setting up your restaurant")}
        </h2>
        <p className="mt-2 text-sm leading-6 text-brand-charcoal/70">
          {t(
            "state.settingUpDetail",
            "FlavourOS is creating your first restaurant, categories, and starter dishes. Refresh if this takes more than a few seconds.",
          )}
        </p>
        <Button className="mt-5" onClick={() => window.location.reload()}>
          {t("state.refresh", "Refresh")}
        </Button>
      </div>
    </Panel>
  );
}
