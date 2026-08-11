import { ZodError } from "zod";
import { apiError, apiSuccess } from "@/lib/api/responses";
import {
  CheckoutError,
  createPaidTableOrder,
} from "@/lib/orders/create-paid-table-order";
import { tableCheckoutSchema } from "@/lib/validation/checkout";

export const runtime = "nodejs";

export async function POST(
  request: Request,
  context: { params: Promise<{ restaurantSlug: string }> },
) {
  try {
    const { restaurantSlug } = await context.params;
    const body = await request.json().catch(() => null);
    const input = tableCheckoutSchema.parse(body);
    const result = await createPaidTableOrder({
      request,
      restaurantSlug,
      input,
    });

    return apiSuccess(result);
  } catch (error) {
    if (error instanceof ZodError) {
      return apiError(
        "INVALID_REQUEST",
        "Review the checkout information and try again.",
        400,
      );
    }

    if (error instanceof CheckoutError) {
      return apiError(error.code, error.message, error.status);
    }

    console.error("Table checkout creation failed", {
      name: error instanceof Error ? error.name : "UnknownError",
    });

    return apiError(
      "INTERNAL_ERROR",
      "Online payment is temporarily unavailable.",
      500,
    );
  }
}
