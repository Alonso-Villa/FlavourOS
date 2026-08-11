import "server-only";

import { randomUUID } from "crypto";
import {
  FieldValue,
  Timestamp,
  type Firestore,
} from "firebase-admin/firestore";
import Stripe from "stripe";
import type { RestaurantAccessContext } from "@/lib/auth/require-restaurant-access";
import { writeRestaurantAuditLog } from "@/lib/audit/log";
import { StripeConnectApiError } from "@/lib/stripe/errors";
import { absoluteUrl } from "@/lib/utils";
import {
  Restaurant,
  RestaurantPaymentMode,
  RestaurantStripeConnect,
  StripeConnectStatus,
} from "@/types";

const CONNECT_ACCOUNT_LOCK_MS = 2 * 60 * 1000;
const CONNECT_PLATFORM_METADATA = "flavouros";
const ONLINE_PAYMENT_MODES = new Set<RestaurantPaymentMode>([
  "pay_online_required",
  "pay_online_optional",
]);

type AuditActorType = "user" | "system" | "stripe";
type AuditMetadataValue = string | number | boolean | null;

export type SafeStripeConnectStatus = {
  status: StripeConnectStatus;
  chargesEnabled: boolean;
  payoutsEnabled: boolean;
  detailsSubmitted: boolean;
  currentlyDue: string[];
  eventuallyDue: string[];
  pastDue: string[];
  disabledReason: string | null;
  country: string | null;
  defaultCurrency: string | null;
  paymentsEnabled: boolean;
  acceptTips: boolean;
  statementDescriptor: string | null;
  testMode: boolean;
  paymentMode: RestaurantPaymentMode;
  accountIdLast4: string | null;
};

export type ConnectSettingsPatch = {
  paymentsEnabled?: boolean;
  acceptTips?: boolean;
  statementDescriptor?: string | null;
  paymentMode?: RestaurantPaymentMode;
};

type InternalStripeConnectData = Partial<RestaurantStripeConnect> & {
  creationLockId?: string;
  creationLockExpiresAt?: Timestamp;
};

function uniqueRequirements(values: string[] | null | undefined) {
  return Array.from(
    new Set(
      (values || [])
        .filter((value): value is string => typeof value === "string")
        .map((value) => value.trim())
        .filter(Boolean),
    ),
  ).slice(0, 100);
}

function configuredNonNegativeInteger(name: string, fallback: number) {
  const value = process.env[name];

  if (!value) {
    return fallback;
  }

  const parsed = Number(value);

  if (!Number.isSafeInteger(parsed) || parsed < 0) {
    throw new StripeConnectApiError(
      "INTERNAL_ERROR",
      `${name} must be configured as a non-negative integer.`,
      500,
    );
  }

  return parsed;
}

function getTimestampMillis(value: unknown) {
  if (
    value &&
    typeof value === "object" &&
    "toMillis" in value &&
    typeof value.toMillis === "function"
  ) {
    return value.toMillis();
  }

  return 0;
}

function stripeEnvironment() {
  return process.env.STRIPE_SECRET_KEY?.startsWith("sk_live_")
    ? "live"
    : "test";
}

function getRestaurantMenuUrl(restaurant: Restaurant) {
  const base = process.env.NEXT_PUBLIC_APP_URL;

  if (!base || !restaurant.slug) {
    return undefined;
  }

  try {
    const normalizedBase = base.startsWith("http") ? base : `https://${base}`;
    const url = new URL(`/menu/${encodeURIComponent(restaurant.slug)}`, normalizedBase);

    return url.protocol === "https:" ? url.toString() : undefined;
  } catch {
    return undefined;
  }
}

function getConnectRedirectUrl(
  variable:
    | "STRIPE_CONNECT_REFRESH_URL"
    | "STRIPE_CONNECT_RETURN_URL",
  fallbackPath: string,
) {
  const configured = process.env[variable] || absoluteUrl(fallbackPath);

  try {
    const url = new URL(configured);

    if (url.protocol !== "https:" && url.hostname !== "localhost") {
      throw new Error("Connect redirects must use HTTPS outside localhost.");
    }

    return url.toString();
  } catch {
    throw new StripeConnectApiError(
      "INTERNAL_ERROR",
      `${variable} is not configured as a valid URL.`,
      500,
    );
  }
}

function connectUpdateFields(
  values: Record<string, unknown>,
): Record<string, unknown> {
  return Object.fromEntries(
    Object.entries(values)
      .filter(([, value]) => value !== undefined)
      .map(([key, value]) => [`stripeConnect.${key}`, value]),
  );
}

function auditRecord({
  action,
  actorType,
  actorUserId,
  metadata,
}: {
  action: string;
  actorType: AuditActorType;
  actorUserId?: string;
  metadata?: Record<string, AuditMetadataValue>;
}) {
  return {
    action,
    actorType,
    ...(actorUserId ? { actorUserId } : {}),
    createdAt: FieldValue.serverTimestamp(),
    metadata: metadata || {},
  };
}

export function normalizeStripeConnectStatus(
  account: Stripe.Account,
): StripeConnectStatus {
  const requirements = account.requirements;
  const currentlyDue = uniqueRequirements(requirements?.currently_due);
  const pastDue = uniqueRequirements(requirements?.past_due);
  const disabledReason = requirements?.disabled_reason || null;

  if (
    disabledReason === "listed" ||
    disabledReason?.startsWith("rejected.")
  ) {
    return "disabled";
  }

  if (account.charges_enabled && account.payouts_enabled) {
    return "active";
  }

  if (pastDue.length > 0 || disabledReason) {
    return "restricted";
  }

  if (currentlyDue.length > 0) {
    return "requirements_due";
  }

  if (account.details_submitted) {
    return "pending_verification";
  }

  return "onboarding_started";
}

export function normalizeStripeConnectAccount(
  account: Stripe.Account,
  existing?: Partial<RestaurantStripeConnect> | null,
): RestaurantStripeConnect {
  const status = normalizeStripeConnectStatus(account);
  const normalized: RestaurantStripeConnect = {
    accountId: account.id,
    status,
    chargesEnabled: account.charges_enabled,
    payoutsEnabled: account.payouts_enabled,
    detailsSubmitted: account.details_submitted,
    currentlyDue: uniqueRequirements(account.requirements?.currently_due),
    eventuallyDue: uniqueRequirements(account.requirements?.eventually_due),
    pastDue: uniqueRequirements(account.requirements?.past_due),
    disabledReason: account.requirements?.disabled_reason || null,
    country: account.country || undefined,
    defaultCurrency: account.default_currency || undefined,
    paymentsEnabled:
      account.charges_enabled && existing?.paymentsEnabled === true,
    acceptTips: existing?.acceptTips === true,
    platformFeeBps:
      existing?.platformFeeBps ??
      configuredNonNegativeInteger("FLAVOUROS_PLATFORM_FEE_BPS", 50),
    minimumPlatformFeeCents:
      existing?.minimumPlatformFeeCents ??
      configuredNonNegativeInteger(
        "FLAVOUROS_MINIMUM_PLATFORM_FEE_CENTS",
        0,
      ),
    testMode: stripeEnvironment() === "test",
  };

  if (existing?.statementDescriptor) {
    normalized.statementDescriptor = existing.statementDescriptor;
  }

  if (existing?.onboardingStartedAt) {
    normalized.onboardingStartedAt = existing.onboardingStartedAt;
  }

  if (existing?.connectedAt) {
    normalized.connectedAt = existing.connectedAt;
  }

  return normalized;
}

export function getSafeStripeConnectStatus(
  restaurant: Restaurant,
): SafeStripeConnectStatus {
  const connect = restaurant.stripeConnect;

  return {
    status: connect?.status || "not_connected",
    chargesEnabled: connect?.chargesEnabled === true,
    payoutsEnabled: connect?.payoutsEnabled === true,
    detailsSubmitted: connect?.detailsSubmitted === true,
    currentlyDue: uniqueRequirements(connect?.currentlyDue),
    eventuallyDue: uniqueRequirements(connect?.eventuallyDue),
    pastDue: uniqueRequirements(connect?.pastDue),
    disabledReason: connect?.disabledReason || null,
    country: connect?.country || null,
    defaultCurrency: connect?.defaultCurrency || null,
    paymentsEnabled: connect?.paymentsEnabled === true,
    acceptTips: connect?.acceptTips === true,
    statementDescriptor: connect?.statementDescriptor || null,
    testMode: connect?.testMode === true,
    paymentMode: restaurant.ordering?.paymentMode || "pay_at_restaurant",
    accountIdLast4: connect?.accountId
      ? connect.accountId.slice(-4)
      : null,
  };
}

export function assertStripeAccountOwnership(
  account: Stripe.Account,
  restaurantId: string,
) {
  if (
    account.metadata?.restaurantId !== restaurantId ||
    account.metadata?.platform !== CONNECT_PLATFORM_METADATA
  ) {
    throw new StripeConnectApiError(
      "FORBIDDEN",
      "The connected Stripe account does not belong to this restaurant.",
      403,
    );
  }
}

export async function retrieveOwnedConnectedAccount({
  stripe,
  restaurant,
}: {
  stripe: Stripe;
  restaurant: Restaurant;
}) {
  const accountId = restaurant.stripeConnect?.accountId;

  if (!accountId) {
    throw new StripeConnectApiError(
      "PAYMENTS_NOT_CONFIGURED",
      "Connect this restaurant to Stripe first.",
      409,
    );
  }

  const account = await stripe.accounts.retrieve(accountId);
  assertStripeAccountOwnership(account, restaurant.id);

  return account;
}

export async function syncStripeConnectedAccount({
  db,
  restaurant,
  account,
}: {
  db: Firestore;
  restaurant: Restaurant;
  account: Stripe.Account;
}) {
  assertStripeAccountOwnership(account, restaurant.id);

  const previous = restaurant.stripeConnect;
  const normalized = normalizeStripeConnectAccount(account, previous);
  const update: Record<string, unknown> = {
    ...connectUpdateFields(normalized as unknown as Record<string, unknown>),
    "stripeConnect.lastSyncedAt": FieldValue.serverTimestamp(),
    updatedAt: FieldValue.serverTimestamp(),
  };

  if (normalized.status === "active" && !previous?.connectedAt) {
    update["stripeConnect.connectedAt"] = FieldValue.serverTimestamp();
  }

  const restaurantRef = db.collection("restaurants").doc(restaurant.id);
  const batch = db.batch();
  batch.update(restaurantRef, update);
  batch.set(
    db.collection("stripeConnectedAccounts").doc(account.id),
    {
      accountId: account.id,
      restaurantId: restaurant.id,
      testMode: stripeEnvironment() === "test",
      updatedAt: FieldValue.serverTimestamp(),
    },
    { merge: true },
  );

  if (normalized.status === "active" && previous?.status !== "active") {
    batch.set(
      restaurantRef.collection("auditLogs").doc(),
      auditRecord({
        action: "stripe.onboarding.completed",
        actorType: "system",
        metadata: {
          accountIdLast4: account.id.slice(-4),
          testMode: stripeEnvironment() === "test",
        },
      }),
    );
    batch.set(
      db
        .collection("analytics")
        .doc(`stripe_connect_completed_${restaurant.id}`),
      {
        restaurantId: restaurant.id,
        eventType: "stripe_connect_completed",
        planTier: restaurant.subscriptionPlan || restaurant.plan,
        testMode: stripeEnvironment() === "test",
        timestamp: FieldValue.serverTimestamp(),
      },
      { merge: true },
    );
  } else if (
    normalized.status === "requirements_due" &&
    previous?.status !== "requirements_due"
  ) {
    batch.set(
      restaurantRef.collection("auditLogs").doc(),
      auditRecord({
        action: "stripe.requirements_due",
        actorType: "system",
        metadata: {
          requirementCount: normalized.currentlyDue.length,
        },
      }),
    );
    batch.set(
      db
        .collection("analytics")
        .doc(`stripe_connect_requirements_due_${restaurant.id}`),
      {
        restaurantId: restaurant.id,
        eventType: "stripe_connect_requirements_due",
        planTier: restaurant.subscriptionPlan || restaurant.plan,
        testMode: stripeEnvironment() === "test",
        timestamp: FieldValue.serverTimestamp(),
      },
      { merge: true },
    );
  }

  await batch.commit();

  return {
    ...restaurant,
    stripeConnect: normalized,
  } satisfies Restaurant;
}

async function clearAccountCreationLock({
  db,
  restaurantId,
  lockId,
}: {
  db: Firestore;
  restaurantId: string;
  lockId: string;
}) {
  const restaurantRef = db.collection("restaurants").doc(restaurantId);

  await db.runTransaction(async (transaction) => {
    const snapshot = await transaction.get(restaurantRef);
    const connect = snapshot.data()?.stripeConnect as
      | InternalStripeConnectData
      | undefined;

    if (connect?.creationLockId !== lockId) {
      return;
    }

    transaction.update(restaurantRef, {
      "stripeConnect.creationLockId": FieldValue.delete(),
      "stripeConnect.creationLockExpiresAt": FieldValue.delete(),
    });
  });
}

export async function ensureStripeConnectedAccount({
  stripe,
  context,
}: {
  stripe: Stripe;
  context: RestaurantAccessContext;
}) {
  const lockId = randomUUID();
  const reservation = await context.db.runTransaction(async (transaction) => {
    const snapshot = await transaction.get(context.restaurantRef);
    const connect = snapshot.data()?.stripeConnect as
      | InternalStripeConnectData
      | undefined;

    if (connect?.accountId) {
      return {
        accountId: connect.accountId,
        lockId: null,
      };
    }

    if (
      connect?.creationLockId &&
      getTimestampMillis(connect.creationLockExpiresAt) > Date.now()
    ) {
      throw new StripeConnectApiError(
        "CONFLICT",
        "Stripe account setup is already in progress. Try again shortly.",
        409,
      );
    }

    transaction.update(context.restaurantRef, {
      "stripeConnect.creationLockId": lockId,
      "stripeConnect.creationLockExpiresAt": Timestamp.fromMillis(
        Date.now() + CONNECT_ACCOUNT_LOCK_MS,
      ),
      updatedAt: FieldValue.serverTimestamp(),
    });

    return {
      accountId: null,
      lockId,
    };
  });

  if (reservation.accountId) {
    const restaurant = {
      ...context.restaurant,
      stripeConnect: {
        ...(context.restaurant.stripeConnect || {
          status: "onboarding_started" as const,
          chargesEnabled: false,
          payoutsEnabled: false,
          detailsSubmitted: false,
          currentlyDue: [],
          eventuallyDue: [],
          pastDue: [],
          paymentsEnabled: false,
          acceptTips: false,
          testMode: true,
        }),
        accountId: reservation.accountId,
      },
    };
    const account = await retrieveOwnedConnectedAccount({
      stripe,
      restaurant,
    });
    const syncedRestaurant = await syncStripeConnectedAccount({
      db: context.db,
      restaurant,
      account,
    });

    return {
      account,
      restaurant: syncedRestaurant,
      created: false,
    };
  }

  try {
    const menuUrl = getRestaurantMenuUrl(context.restaurant);
    const account = await stripe.accounts.create(
      {
        type: "express",
        email: context.user.email || undefined,
        capabilities: {
          card_payments: {
            requested: true,
          },
          transfers: {
            requested: true,
          },
        },
        business_profile: {
          name: context.restaurant.name.slice(0, 100),
          ...(menuUrl ? { url: menuUrl } : {}),
        },
        metadata: {
          restaurantId: context.restaurant.id,
          platform: CONNECT_PLATFORM_METADATA,
          environment: stripeEnvironment(),
        },
      },
      {
        idempotencyKey: `flavouros-connect-account:${context.restaurant.id}`,
      },
    );
    const normalized = normalizeStripeConnectAccount(
      account,
      context.restaurant.stripeConnect,
    );

    await context.db.runTransaction(async (transaction) => {
      const snapshot = await transaction.get(context.restaurantRef);
      const connect = snapshot.data()?.stripeConnect as
        | InternalStripeConnectData
        | undefined;

      if (connect?.accountId && connect.accountId !== account.id) {
        throw new StripeConnectApiError(
          "CONFLICT",
          "This restaurant already has a different Stripe account.",
          409,
        );
      }

      if (!connect?.accountId && connect?.creationLockId !== lockId) {
        throw new StripeConnectApiError(
          "CONFLICT",
          "Stripe account setup changed while the account was being created.",
          409,
        );
      }

      transaction.update(context.restaurantRef, {
        ...connectUpdateFields(normalized as unknown as Record<string, unknown>),
        "stripeConnect.creationLockId": FieldValue.delete(),
        "stripeConnect.creationLockExpiresAt": FieldValue.delete(),
        "stripeConnect.lastSyncedAt": FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp(),
      });
      transaction.set(
        context.restaurantRef.collection("auditLogs").doc(),
        auditRecord({
          action: "stripe.account.created",
          actorType: "user",
          actorUserId: context.user.uid,
          metadata: {
            accountIdLast4: account.id.slice(-4),
            testMode: stripeEnvironment() === "test",
          },
        }),
      );
      transaction.set(
        context.db.collection("stripeConnectedAccounts").doc(account.id),
        {
          accountId: account.id,
          restaurantId: context.restaurant.id,
          testMode: stripeEnvironment() === "test",
          createdAt: FieldValue.serverTimestamp(),
          updatedAt: FieldValue.serverTimestamp(),
        },
        { merge: true },
      );
      transaction.set(
        context.db
          .collection("analytics")
          .doc(`stripe_connect_started_${context.restaurant.id}`),
        {
          restaurantId: context.restaurant.id,
          eventType: "stripe_connect_started",
          planTier:
            context.restaurant.subscriptionPlan ||
            context.restaurant.plan,
          testMode: stripeEnvironment() === "test",
          timestamp: FieldValue.serverTimestamp(),
        },
        { merge: true },
      );
    });

    return {
      account,
      restaurant: {
        ...context.restaurant,
        stripeConnect: normalized,
      } satisfies Restaurant,
      created: true,
    };
  } catch (error) {
    await clearAccountCreationLock({
      db: context.db,
      restaurantId: context.restaurant.id,
      lockId,
    }).catch(() => undefined);
    throw error;
  }
}

export async function createStripeOnboardingLink({
  stripe,
  context,
  account,
}: {
  stripe: Stripe;
  context: RestaurantAccessContext;
  account: Stripe.Account;
}) {
  assertStripeAccountOwnership(account, context.restaurant.id);

  const link = await stripe.accountLinks.create({
    account: account.id,
    refresh_url: getConnectRedirectUrl(
      "STRIPE_CONNECT_REFRESH_URL",
      "/dashboard/operations?stripe=refresh",
    ),
    return_url: getConnectRedirectUrl(
      "STRIPE_CONNECT_RETURN_URL",
      "/dashboard/operations?stripe=return",
    ),
    type: "account_onboarding",
    collection_options: {
      fields: "eventually_due",
      future_requirements: "include",
    },
  });

  const batch = context.db.batch();
  batch.update(context.restaurantRef, {
    "stripeConnect.onboardingStartedAt": FieldValue.serverTimestamp(),
    updatedAt: FieldValue.serverTimestamp(),
  });
  batch.set(
    context.restaurantRef.collection("auditLogs").doc(),
    auditRecord({
      action: "stripe.onboarding.started",
      actorType: "user",
      actorUserId: context.user.uid,
      metadata: {
        accountIdLast4: account.id.slice(-4),
        testMode: stripeEnvironment() === "test",
      },
    }),
  );
  await batch.commit();

  return link.url;
}

export async function createStripeDashboardLoginLink({
  stripe,
  context,
  account,
}: {
  stripe: Stripe;
  context: RestaurantAccessContext;
  account: Stripe.Account;
}) {
  assertStripeAccountOwnership(account, context.restaurant.id);

  if (account.type !== "express") {
    throw new StripeConnectApiError(
      "PAYMENTS_NOT_CONFIGURED",
      "Stripe-hosted payment settings are unavailable for this account.",
      409,
    );
  }

  const link = await stripe.accounts.createLoginLink(account.id);

  await writeRestaurantAuditLog({
    db: context.db,
    restaurantId: context.restaurant.id,
    action: "stripe.dashboard.opened",
    actorType: "user",
    actorUserId: context.user.uid,
    metadata: {
      accountIdLast4: account.id.slice(-4),
    },
  });

  return link.url;
}

export async function updateStripeConnectSettings({
  stripe,
  context,
  patch,
}: {
  stripe: Stripe;
  context: RestaurantAccessContext;
  patch: ConnectSettingsPatch;
}) {
  const account = await retrieveOwnedConnectedAccount({
    stripe,
    restaurant: context.restaurant,
  });
  const syncedRestaurant = await syncStripeConnectedAccount({
    db: context.db,
    restaurant: context.restaurant,
    account,
  });
  const previousPaymentsEnabled =
    syncedRestaurant.stripeConnect?.paymentsEnabled === true;
  const nextPaymentsEnabled =
    patch.paymentsEnabled ?? previousPaymentsEnabled;
  let nextPaymentMode =
    patch.paymentMode ||
    syncedRestaurant.ordering?.paymentMode ||
    "pay_at_restaurant";

  if (nextPaymentsEnabled && !account.charges_enabled) {
    throw new StripeConnectApiError(
      "PAYMENTS_DISABLED",
      "Stripe must enable charges before online payments can be turned on.",
      409,
    );
  }

  if (
    patch.paymentMode &&
    ONLINE_PAYMENT_MODES.has(patch.paymentMode) &&
    !nextPaymentsEnabled
  ) {
    throw new StripeConnectApiError(
      "PAYMENTS_DISABLED",
      "Enable online payments before selecting an online payment mode.",
      409,
    );
  }

  if (patch.paymentsEnabled === false) {
    nextPaymentMode = "pay_at_restaurant";
  } else if (
    patch.paymentsEnabled === true &&
    nextPaymentMode === "pay_at_restaurant" &&
    patch.paymentMode === undefined
  ) {
    nextPaymentMode = "pay_online_required";
  }

  const restaurantRef = context.db
    .collection("restaurants")
    .doc(context.restaurant.id);

  await context.db.runTransaction(async (transaction) => {
    const snapshot = await transaction.get(restaurantRef);
    const currentAccountId = snapshot.data()?.stripeConnect?.accountId;

    if (currentAccountId !== account.id) {
      throw new StripeConnectApiError(
        "CONFLICT",
        "The connected Stripe account changed. Refresh and try again.",
        409,
      );
    }

    const update: Record<string, unknown> = {
      "stripeConnect.paymentsEnabled": nextPaymentsEnabled,
      "ordering.paymentMode": nextPaymentMode,
      updatedAt: FieldValue.serverTimestamp(),
    };

    if (patch.paymentsEnabled === true) {
      update["ordering.tableOrdersEnabled"] = true;
    }

    if (patch.acceptTips !== undefined) {
      update["stripeConnect.acceptTips"] = patch.acceptTips;
    }

    if (patch.statementDescriptor !== undefined) {
      update["stripeConnect.statementDescriptor"] =
        patch.statementDescriptor || FieldValue.delete();
    }

    transaction.update(restaurantRef, update);
    transaction.set(
      restaurantRef.collection("auditLogs").doc(),
      auditRecord({
        action:
          previousPaymentsEnabled !== nextPaymentsEnabled
            ? nextPaymentsEnabled
              ? "stripe.payments.enabled"
              : "stripe.payments.disabled"
            : "stripe.settings.updated",
        actorType: "user",
        actorUserId: context.user.uid,
        metadata: {
          paymentsEnabled: nextPaymentsEnabled,
          acceptTips:
            patch.acceptTips ??
            syncedRestaurant.stripeConnect?.acceptTips ===
              true,
          paymentMode: nextPaymentMode,
          statementDescriptorUpdated:
            patch.statementDescriptor !== undefined,
        },
      }),
    );

    if (
      nextPaymentsEnabled &&
      previousPaymentsEnabled !== nextPaymentsEnabled
    ) {
      transaction.set(
        context.db
          .collection("analytics")
          .doc(`online_payments_enabled_${context.restaurant.id}`),
        {
          restaurantId: context.restaurant.id,
          eventType: "online_payments_enabled",
          planTier:
            context.restaurant.subscriptionPlan ||
            context.restaurant.plan,
          testMode: stripeEnvironment() === "test",
          timestamp: FieldValue.serverTimestamp(),
        },
        { merge: true },
      );
    }
  });

  return {
    ...syncedRestaurant,
    ordering: {
      tableOrdersEnabled:
        syncedRestaurant.ordering?.tableOrdersEnabled !== false,
      ...syncedRestaurant.ordering,
      paymentMode: nextPaymentMode,
    },
    stripeConnect: {
      ...syncedRestaurant.stripeConnect!,
      paymentsEnabled: nextPaymentsEnabled,
      acceptTips:
        patch.acceptTips ??
        syncedRestaurant.stripeConnect?.acceptTips ===
          true,
      ...(patch.statementDescriptor !== undefined
        ? patch.statementDescriptor
          ? { statementDescriptor: patch.statementDescriptor }
          : { statementDescriptor: undefined }
        : {}),
    },
  } satisfies Restaurant;
}
