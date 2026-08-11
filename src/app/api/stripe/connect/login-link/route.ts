import { z } from "zod";
import {
  requireRestaurantAccess,
  requireWebPaymentsEntitlement,
} from "@/lib/auth/require-restaurant-access";
import {
  createStripeDashboardLoginLink,
  retrieveOwnedConnectedAccount,
  syncStripeConnectedAccount,
} from "@/lib/stripe/connect";
import {
  stripeApiError,
  stripeApiSuccess,
  stripeConnectErrorResponse,
} from "@/lib/stripe/errors";
import { getStripeServer } from "@/lib/stripe/server";

const requestSchema = z
  .object({
    restaurantId: z.string().trim().min(1).max(160),
  })
  .strict();

export async function POST(request: Request) {
  try {
    const parsed = requestSchema.safeParse(
      await request.json().catch(() => null),
    );

    if (!parsed.success) {
      return stripeApiError(
        "INVALID_REQUEST",
        "A valid restaurant ID is required.",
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

    const stripe = getStripeServer();
    const account = await retrieveOwnedConnectedAccount({
      stripe,
      restaurant: access.context.restaurant,
    });
    await syncStripeConnectedAccount({
      db: access.context.db,
      restaurant: access.context.restaurant,
      account,
    });
    const url = await createStripeDashboardLoginLink({
      stripe,
      context: access.context,
      account,
    });

    return stripeApiSuccess({ url });
  } catch (error) {
    return stripeConnectErrorResponse(
      error,
      "Stripe payment settings could not be opened.",
    );
  }
}
