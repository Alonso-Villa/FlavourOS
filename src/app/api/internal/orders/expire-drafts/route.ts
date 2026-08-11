import {
  createHash,
  timingSafeEqual,
} from "node:crypto";
import { getAdminDb } from "@/lib/firebase/admin";
import { expireDraftOrders } from "@/lib/orders/expire-drafts";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function authorized(request: Request) {
  const configured = process.env.ORDER_CLEANUP_SECRET;
  const supplied = request.headers
    .get("authorization")
    ?.replace(/^Bearer\s+/i, "");

  if (!configured || !supplied) {
    return false;
  }

  const expected = createHash("sha256").update(configured).digest();
  const actual = createHash("sha256").update(supplied).digest();

  return timingSafeEqual(expected, actual);
}

export async function POST(request: Request) {
  if (!authorized(request)) {
    return Response.json({ error: "Unauthorized." }, { status: 401 });
  }

  const db = getAdminDb();

  if (!db) {
    return Response.json(
      { error: "Order storage is unavailable." },
      { status: 503 },
    );
  }

  try {
    const result = await expireDraftOrders({ db });

    return Response.json({ ok: true, data: result });
  } catch (error) {
    console.error("Draft expiry job failed", {
      errorName: error instanceof Error ? error.name : "UnknownError",
    });

    return Response.json(
      { error: "Draft expiry job failed." },
      { status: 500 },
    );
  }
}
