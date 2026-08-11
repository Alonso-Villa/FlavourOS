import "server-only";

import { NextResponse } from "next/server";

export type StripeApiErrorCode =
  | "UNAUTHENTICATED"
  | "FORBIDDEN"
  | "PREMIUM_REQUIRED"
  | "PAYMENTS_NOT_CONFIGURED"
  | "PAYMENTS_DISABLED"
  | "INVALID_REQUEST"
  | "NOT_FOUND"
  | "CONFLICT"
  | "STRIPE_ERROR"
  | "INTERNAL_ERROR";

export type StripeApiSuccess<T> = {
  ok: true;
  data: T;
};

export type StripeApiFailure = {
  ok: false;
  error: {
    code: StripeApiErrorCode;
    message: string;
  };
};

export class StripeConnectApiError extends Error {
  readonly code: StripeApiErrorCode;
  readonly status: number;

  constructor(code: StripeApiErrorCode, message: string, status: number) {
    super(message);
    this.name = "StripeConnectApiError";
    this.code = code;
    this.status = status;
  }
}

export function stripeApiSuccess<T>(data: T, status = 200) {
  return NextResponse.json<StripeApiSuccess<T>>(
    {
      ok: true,
      data,
    },
    { status },
  );
}

export function stripeApiError(
  code: StripeApiErrorCode,
  message: string,
  status: number,
) {
  return NextResponse.json<StripeApiFailure>(
    {
      ok: false,
      error: {
        code,
        message,
      },
    },
    { status },
  );
}

export function stripeConnectErrorResponse(
  error: unknown,
  fallbackMessage = "Stripe could not complete this request.",
) {
  if (error instanceof StripeConnectApiError) {
    return stripeApiError(error.code, error.message, error.status);
  }

  const errorName = error instanceof Error ? error.name : "UnknownError";
  console.error("Stripe Connect request failed.", { errorName });

  return stripeApiError("STRIPE_ERROR", fallbackMessage, 502);
}
