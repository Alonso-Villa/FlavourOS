import { apiError, apiSuccess } from "@/lib/api/responses";
import { getAdminDb } from "@/lib/firebase/admin";
import { CheckoutError } from "@/lib/orders/create-paid-table-order";
import { requirePublicOrderAccess } from "@/lib/orders/public-order-access";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(
  request: Request,
  context: {
    params: Promise<{ restaurantSlug: string; orderId: string }>;
  },
) {
  try {
    const db = getAdminDb();

    if (!db) {
      return apiError(
        "INTERNAL_ERROR",
        "Order status is temporarily unavailable.",
        503,
      );
    }

    const { restaurantSlug, orderId } = await context.params;
    const order = await requirePublicOrderAccess({
      db,
      request,
      restaurantSlug,
      orderId,
    });
    const data = order.data() || {};

    return apiSuccess(
      {
        orderId: order.id,
        orderNumber: data.orderNumber,
        tableLabel: data.tableLabel,
        fulfillmentStatus: data.fulfillmentStatus || data.status,
        paymentStatus: data.payment?.status || "not_required",
        amounts: data.amounts || null,
        paidAt:
          typeof data.payment?.paidAt?.toDate === "function"
            ? data.payment.paidAt.toDate().toISOString()
            : null,
        failureCode: data.payment?.failureCode || null,
      },
      {
        headers: {
          "Cache-Control": "private, no-store",
        },
      },
    );
  } catch (error) {
    if (error instanceof CheckoutError) {
      return apiError(error.code, error.message, error.status);
    }

    return apiError(
      "INTERNAL_ERROR",
      "Order status is temporarily unavailable.",
      500,
    );
  }
}
