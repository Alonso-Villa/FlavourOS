"use client";

import { BarChart3, Brush, Loader2, ShieldCheck, Soup, UserMinus, UserPlus } from "lucide-react";
import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import { useAuth } from "@/components/auth/auth-provider";
import { useLocale } from "@/components/i18n/locale-provider";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Panel } from "@/components/ui/section";
import {
  DELEGATE_PERMISSION_GROUPS,
  filterDelegatePermissions,
  getDelegatePermissionGroupIds,
  normalizeDelegateEmail,
} from "@/lib/delegate-access";
import { cn } from "@/lib/utils";
import { DelegateAccess, Restaurant } from "@/types";

const groupIcons = {
  menu: Soup,
  branding: Brush,
  analytics: BarChart3,
} as const;

export function DelegatesManager({ restaurant }: { restaurant: Restaurant }) {
  const { user } = useAuth();
  const { t } = useLocale();
  const [delegates, setDelegates] = useState<DelegateAccess[]>([]);
  const [delegateEmail, setDelegateEmail] = useState("");
  const [delegateDisplayName, setDelegateDisplayName] = useState("");
  const [selectedGroups, setSelectedGroups] = useState<string[]>(
    DELEGATE_PERMISSION_GROUPS.map((group) => group.id),
  );
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [pendingDelegateId, setPendingDelegateId] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const getAuthHeader = useCallback(async () => {
    if (!user) {
      throw new Error("Sign in before managing delegates.");
    }

    return `Bearer ${await user.getIdToken()}`;
  }, [user]);

  const selectedPermissions = useMemo(
    () =>
      filterDelegatePermissions(
        DELEGATE_PERMISSION_GROUPS.filter((group) =>
          selectedGroups.includes(group.id),
        ).flatMap((group) => group.permissions),
      ),
    [selectedGroups],
  );

  const loadDelegates = useCallback(async () => {
    if (!user) {
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const response = await fetch(
        `/api/delegate-access?restaurantId=${encodeURIComponent(restaurant.id)}`,
        {
          headers: {
            Authorization: await getAuthHeader(),
          },
        },
      );
      const payload = (await response.json()) as {
        delegates?: DelegateAccess[];
        error?: string;
      };

      if (!response.ok) {
        throw new Error(payload.error || "Could not load delegates.");
      }

      setDelegates(payload.delegates || []);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not load delegates.");
    } finally {
      setLoading(false);
    }
  }, [getAuthHeader, restaurant.id, user]);

  useEffect(() => {
    queueMicrotask(() => {
      void loadDelegates();
    });
  }, [loadDelegates]);

  function toggleGroup(groupId: string) {
    setSelectedGroups((current) =>
      current.includes(groupId)
        ? current.filter((item) => item !== groupId)
        : [...current, groupId],
    );
  }

  function upsertDelegate(nextDelegate: DelegateAccess) {
    setDelegates((current) => {
      const withoutExisting = current.filter((item) => item.id !== nextDelegate.id);
      return [...withoutExisting, nextDelegate].sort((a, b) =>
        a.delegateEmail.localeCompare(b.delegateEmail),
      );
    });
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setError(null);
    setNotice(null);

    try {
      const normalizedEmail = normalizeDelegateEmail(delegateEmail);
      const response = await fetch("/api/delegate-access", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: await getAuthHeader(),
        },
        body: JSON.stringify({
          restaurantId: restaurant.id,
          delegateEmail: normalizedEmail,
          delegateDisplayName,
          permissions: selectedPermissions,
        }),
      });
      const payload = (await response.json()) as {
        delegate?: DelegateAccess;
        error?: string;
      };

      if (!response.ok || !payload.delegate) {
        throw new Error(payload.error || "Could not save delegate access.");
      }

      upsertDelegate(payload.delegate);
      setDelegateEmail("");
      setDelegateDisplayName("");
      setSelectedGroups(DELEGATE_PERMISSION_GROUPS.map((group) => group.id));
      setNotice(
        `${normalizedEmail} ${t("delegates.canAccess", "can access")} ${restaurant.name}.`,
      );
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not save delegate access.");
    } finally {
      setSaving(false);
    }
  }

  async function revokeDelegate(delegate: DelegateAccess) {
    setPendingDelegateId(delegate.id);
    setError(null);
    setNotice(null);

    try {
      const response = await fetch(
        `/api/delegate-access?id=${encodeURIComponent(delegate.id)}`,
        {
          method: "DELETE",
          headers: {
            Authorization: await getAuthHeader(),
          },
        },
      );
      const payload = (await response.json()) as {
        delegate?: DelegateAccess;
        error?: string;
      };

      if (!response.ok || !payload.delegate) {
        throw new Error(payload.error || "Could not revoke delegate access.");
      }

      upsertDelegate(payload.delegate);
      setNotice(
        `${delegate.delegateEmail} ${t(
          "delegates.noLongerAccess",
          "no longer has access.",
        )}`,
      );
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not revoke delegate access.");
    } finally {
      setPendingDelegateId(null);
    }
  }

  const sortedDelegates = [...delegates].sort((a, b) => {
    if (a.status !== b.status) {
      return a.status === "active" ? -1 : 1;
    }

    return a.delegateEmail.localeCompare(b.delegateEmail);
  });

  function localizedGroup(groupId: (typeof DELEGATE_PERMISSION_GROUPS)[number]["id"]) {
    if (groupId === "menu") {
      return {
        label: t("delegates.menuGroup", "Menus & content"),
        description: t(
          "delegates.menuGroupDetail",
          "Categories, dishes, availability, specials, AI copy, and media uploads.",
        ),
      };
    }

    if (groupId === "branding") {
      return {
        label: t("delegates.brandingGroup", "Branding"),
        description: t(
          "delegates.brandingGroupDetail",
          "Restaurant profile, public links, logo, cover media, theme, and colors.",
        ),
      };
    }

    return {
      label: t("delegates.analyticsGroup", "Analytics"),
      description: t(
        "delegates.analyticsGroupDetail",
        "Menu views, dish clicks, category activity, and location insights.",
      ),
    };
  }

  function localizedPermissionLabels(permissions: DelegateAccess["permissions"]) {
    return getDelegatePermissionGroupIds(permissions).map(
      (groupId) => localizedGroup(groupId).label,
    );
  }

  return (
    <div className="grid gap-5">
      <Panel className="p-5">
        <form className="grid gap-5" onSubmit={handleSubmit}>
          <div className="grid gap-4 lg:grid-cols-2">
            <label className="grid gap-2 text-sm font-semibold text-brand-charcoal">
              {t("delegates.email", "Delegate email")}
              <input
                className="h-11 rounded-lg border border-brand-charcoal/10 bg-white px-3 text-sm font-medium outline-none focus:border-brand-navy focus:ring-4 focus:ring-brand-mint/35"
                type="email"
                value={delegateEmail}
                onChange={(event) => setDelegateEmail(event.target.value)}
                placeholder="agency@example.com"
                required
              />
            </label>

            <label className="grid gap-2 text-sm font-semibold text-brand-charcoal">
              {t("delegates.displayName", "Display name")}
              <input
                className="h-11 rounded-lg border border-brand-charcoal/10 bg-white px-3 text-sm font-medium outline-none focus:border-brand-navy focus:ring-4 focus:ring-brand-mint/35"
                type="text"
                value={delegateDisplayName}
                onChange={(event) => setDelegateDisplayName(event.target.value)}
                placeholder={t(
                  "delegates.contactPlaceholder",
                  "Agency contact",
                )}
                maxLength={80}
              />
            </label>
          </div>

          <div className="grid gap-3 md:grid-cols-3">
            {DELEGATE_PERMISSION_GROUPS.map((group) => {
              const selected = selectedGroups.includes(group.id);
              const Icon = groupIcons[group.id];
              const localized = localizedGroup(group.id);

              return (
                <button
                  key={group.id}
                  type="button"
                  className={cn(
                    "grid min-h-36 gap-3 rounded-lg border p-4 text-left transition",
                    selected
                      ? "border-brand-navy bg-brand-mint/25"
                      : "border-brand-charcoal/10 bg-white hover:bg-brand-cream",
                  )}
                  aria-pressed={selected}
                  onClick={() => toggleGroup(group.id)}
                >
                  <span className="flex items-center justify-between gap-3">
                    <span className="grid size-10 place-items-center rounded-lg bg-white text-brand-navy shadow-sm">
                      <Icon className="size-5" />
                    </span>
                    {selected ? <ShieldCheck className="size-5 text-brand-navy" /> : null}
                  </span>
                  <span>
                    <span className="block text-sm font-semibold text-brand-charcoal">
                      {localized.label}
                    </span>
                    <span className="mt-1 block text-xs leading-5 text-brand-charcoal/65">
                      {localized.description}
                    </span>
                  </span>
                </button>
              );
            })}
          </div>

          <div className="flex flex-col gap-3 border-t border-brand-charcoal/10 pt-5 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-wrap gap-2">
              {selectedPermissions.length ? (
                localizedPermissionLabels(selectedPermissions).map((label) => (
                  <Badge key={label} className="bg-brand-cream">
                    {label}
                  </Badge>
                ))
              ) : (
                <Badge>{t("delegates.noScopes", "No scopes selected")}</Badge>
              )}
            </div>
            <Button type="submit" disabled={saving || !selectedPermissions.length}>
              {saving ? <Loader2 className="size-4 animate-spin" /> : <UserPlus className="size-4" />}
              {t("delegates.save", "Save delegate")}
            </Button>
          </div>
        </form>
      </Panel>

      {notice ? (
        <div className="rounded-lg border border-brand-mint bg-brand-mint/25 px-4 py-3 text-sm font-semibold text-brand-navy">
          {notice}
        </div>
      ) : null}

      {error ? (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm font-semibold text-red-700">
          {error}
        </div>
      ) : null}

      <Panel className="overflow-hidden">
        <div className="flex flex-col gap-3 border-b border-brand-charcoal/10 p-5 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-lg font-semibold text-brand-charcoal">
              {t("delegates.current", "Current delegates")}
            </h2>
            <p className="mt-1 text-sm text-brand-charcoal/60">
              {t(
                "delegates.ownerOnly",
                "Billing, subscription changes, and delegate management stay with the owner account.",
              )}
            </p>
          </div>
          <Badge>
            {sortedDelegates.filter((item) => item.status === "active").length}{" "}
            {t("delegates.active", "active")}
          </Badge>
        </div>

        {loading ? (
          <div className="grid min-h-48 place-items-center p-8 text-sm font-semibold text-brand-charcoal/60">
            <span className="inline-flex items-center gap-2">
              <Loader2 className="size-4 animate-spin" />
              {t("delegates.loading", "Loading delegates...")}
            </span>
          </div>
        ) : sortedDelegates.length ? (
          <div className="divide-y divide-brand-charcoal/10">
            {sortedDelegates.map((delegate) => {
              const labels = localizedPermissionLabels(delegate.permissions);
              const revoked = delegate.status === "revoked";

              return (
                <div
                  key={delegate.id}
                  className={cn(
                    "grid gap-4 p-5 lg:grid-cols-[1fr_auto] lg:items-center",
                    revoked ? "bg-brand-cream/45" : null,
                  )}
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="truncate text-base font-semibold text-brand-charcoal">
                        {delegate.delegateDisplayName || delegate.delegateEmail}
                      </h3>
                      <Badge className={revoked ? "bg-brand-cream" : "bg-brand-mint/45 text-brand-navy"}>
                        {revoked
                          ? t("delegates.revoked", "Revoked")
                          : delegate.delegateUserId
                          ? t("delegates.accepted", "Accepted")
                          : t("delegates.waiting", "Waiting for sign-in")}
                      </Badge>
                    </div>
                    <p className="mt-1 text-sm text-brand-charcoal/60">
                      {delegate.delegateEmail}
                    </p>
                    <div className="mt-3 flex flex-wrap gap-2">
                      {labels.map((label) => (
                        <Badge key={label} className="bg-brand-cream">
                          {label}
                        </Badge>
                      ))}
                    </div>
                  </div>

                  <Button
                    type="button"
                    variant="secondary"
                    disabled={revoked || pendingDelegateId === delegate.id}
                    onClick={() => revokeDelegate(delegate)}
                  >
                    {pendingDelegateId === delegate.id ? (
                      <Loader2 className="size-4 animate-spin" />
                    ) : (
                      <UserMinus className="size-4" />
                    )}
                    {t("delegates.revoke", "Revoke")}
                  </Button>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="p-5 text-sm leading-6 text-brand-charcoal/60">
            {t(
              "delegates.empty",
              "No delegates have been added for this restaurant yet.",
            )}
          </div>
        )}
      </Panel>
    </div>
  );
}
