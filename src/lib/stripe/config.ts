import "server-only";

function integerEnvironmentValue(
  name: string,
  fallback: number,
  maximum: number,
) {
  const raw = process.env[name];

  if (!raw) {
    return fallback;
  }

  const value = Number(raw);

  if (!Number.isSafeInteger(value) || value < 0 || value > maximum) {
    throw new Error(`${name} must be an integer from 0 to ${maximum}.`);
  }

  return value;
}

export function getPlatformFeeConfig() {
  return {
    feeBps: integerEnvironmentValue(
      "FLAVOUROS_PLATFORM_FEE_BPS",
      50,
      10_000,
    ),
    minimumFeeCents: integerEnvironmentValue(
      "FLAVOUROS_MINIMUM_PLATFORM_FEE_CENTS",
      0,
      1_000_000,
    ),
  };
}

export function getPublicStripePublishableKey() {
  const key = process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY;

  if (!key) {
    throw new Error("NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY is not configured.");
  }

  return key;
}

export function isStripeSecretKeyLiveMode() {
  return process.env.STRIPE_SECRET_KEY?.startsWith("sk_live_") ?? false;
}

export function getApplicationBaseUrl(requestUrl?: string) {
  const configured = process.env.NEXT_PUBLIC_APP_URL?.trim().replace(/\/+$/, "");

  if (configured) {
    return configured;
  }

  if (requestUrl) {
    return new URL(requestUrl).origin;
  }

  return "http://localhost:3000";
}

export function getConnectReturnUrls(requestUrl?: string) {
  const baseUrl = getApplicationBaseUrl(requestUrl);

  return {
    refreshUrl:
      process.env.STRIPE_CONNECT_REFRESH_URL ||
      `${baseUrl}/dashboard/operations?stripe=refresh`,
    returnUrl:
      process.env.STRIPE_CONNECT_RETURN_URL ||
      `${baseUrl}/dashboard/operations?stripe=return`,
  };
}
