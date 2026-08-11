import {
  requireRestaurantAccess,
  requireWebPaymentsEntitlement,
} from "@/lib/auth/require-restaurant-access";
import {
  getSafeStripeConnectStatus,
  retrieveOwnedConnectedAccount,
  syncStripeConnectedAccount,
} from "@/lib/stripe/connect";
import {
  stripeApiError,
  stripeApiSuccess,
  stripeConnectErrorResponse,
} from "@/lib/stripe/errors";
import { getStripeServer } from "@/lib/stripe/server";

export async function GET(request: Request) {
  try {
    const restaurantId =
      new URL(request.url).searchParams.get("restaurantId")?.trim() || "";

    if (!restaurantId || restaurantId.length > 160) {
      return stripeApiError(
        "INVALID_REQUEST",
        "A valid restaurant ID is required.",
        400,
      );
    }

    const access = await requireRestaurantAccess(request, restaurantId);

    if (!access.ok) {
      return access.response;
    }

    const entitlementError = await requireWebPaymentsEntitlement(access.context);

    if (entitlementError) {
      return entitlementError;
    }

    if (!access.context.restaurant.stripeConnect?.accountId) {
      return stripeApiSuccess(
        getSafeStripeConnectStatus(access.context.restaurant),
      );
    }

    const stripe = getStripeServer();
    const account = await retrieveOwnedConnectedAccount({
      stripe,
      restaurant: access.context.restaurant,
    });
    const restaurant = await syncStripeConnectedAccount({
      db: access.context.db,
      restaurant: access.context.restaurant,
      account,
    });

    return stripeApiSuccess(getSafeStripeConnectStatus(restaurant));
  } catch (error) {
    return stripeConnectErrorResponse(
      error,
      "Stripe payment status could not be refreshed.",
    );
  }
}
