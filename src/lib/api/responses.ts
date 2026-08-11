import { NextResponse } from "next/server";

export type ApiErrorCode =
  | "UNAUTHENTICATED"
  | "FORBIDDEN"
  | "PREMIUM_REQUIRED"
  | "PAYMENTS_NOT_CONFIGURED"
  | "PAYMENTS_DISABLED"
  | "TABLE_NOT_FOUND"
  | "TABLE_INACTIVE"
  | "ITEM_UNAVAILABLE"
  | "INVALID_MODIFIERS"
  | "ORDER_TOTAL_CHANGED"
  | "RATE_LIMITED"
  | "STRIPE_ERROR"
  | "INTERNAL_ERROR"
  | "INVALID_REQUEST";

export function apiSuccess<T>(data: T, init?: ResponseInit) {
  return NextResponse.json({ ok: true as const, data }, init);
}

export function apiError(
  code: ApiErrorCode,
  message: string,
  status: number,
) {
  return NextResponse.json(
    {
      ok: false as const,
      error: { code, message },
    },
    { status },
  );
}
