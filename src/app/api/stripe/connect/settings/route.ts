import { z } from "zod";
import {
  requireRestaurantAccess,
  requireWebPaymentsEntitlement,
} from "@/lib/auth/require-restaurant-access";
import {
  getSafeStripeConnectStatus,
  updateStripeConnectSettings,
} from "@/lib/stripe/connect";
import {
  stripeApiError,
  stripeApiSuccess,
  stripeConnectErrorResponse,
} from "@/lib/stripe/errors";
import { getStripeServer } from "@/lib/stripe/server";

const statementDescriptorSchema = z
  .union([z.string().trim().max(22), z.null()])
  .refine(
    (value) =>
      value === null ||
      value === "" ||
      (value.length >= 5 &&
        /[A-Za-z]/.test(value) &&
        !/[<>'"\\*]/.test(value)),
    {
      message:
        "Statement descriptors must be 5–22 characters, include a letter, and exclude unsupported symbols.",
    },
  )
  .transform((value) =>
    typeof value === "string" ? value.toUpperCase() : value,
  );

const requestSchema = z
  .object({
    restaurantId: z.string().trim().min(1).max(160),
    paymentsEnabled: z.boolean().optional(),
    acceptTips: z.boolean().optional(),
    statementDescriptor: statementDescriptorSchema.optional(),
    paymentMode: z
      .enum([
        "pay_online_required",
        "pay_online_optional",
        "pay_at_restaurant",
      ])
      .optional(),
  })
  .strict()
  .refine(
    (value) =>
      value.paymentsEnabled !== undefined ||
      value.acceptTips !== undefined ||
      value.statementDescriptor !== undefined ||
      value.paymentMode !== undefined,
    {
      message: "Choose at least one payment setting to update.",
    },
  );

export async function POST(request: Request) {
  try {
    const parsed = requestSchema.safeParse(
      await request.json().catch(() => null),
    );

    if (!parsed.success) {
      return stripeApiError(
        "INVALID_REQUEST",
        parsed.error.issues[0]?.message || "Invalid payment settings.",
        400,
      );
    }

    const access = await requireRestaurantAccess(
      request,
      parsed.data.restaurantId,
    );

    if (!access.ok) {
      return access.response;
    }

    const entitlementError = await requireWebPaymentsEntitlement(access.context);

    if (entitlementError) {
      return entitlementError;
    }

    const {
      restaurantId: _restaurantId,
      ...patch
    } = parsed.data;
    void _restaurantId;
    const restaurant = await updateStripeConnectSettings({
      stripe: getStripeServer(),
      context: access.context,
      patch,
    });

    return stripeApiSuccess(getSafeStripeConnectStatus(restaurant));
  } catch (error) {
    return stripeConnectErrorResponse(
      error,
      "Payment settings could not be updated.",
    );
  }
}
