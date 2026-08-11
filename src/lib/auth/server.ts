import { NextResponse } from "next/server";
import { getAdminAuth } from "@/lib/firebase/admin";

export async function requireFirebaseUser(request: Request) {
  const authHeader = request.headers.get("authorization") || "";
  const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7) : "";
  const adminAuth = getAdminAuth();

  if (!adminAuth || !token) {
    return {
      user: null,
      response: NextResponse.json({ error: "Unauthorized." }, { status: 401 }),
    };
  }

  try {
    const user = await adminAuth.verifyIdToken(token);
    return { user, response: null };
  } catch {
    return {
      user: null,
      response: NextResponse.json({ error: "Invalid auth token." }, { status: 401 }),
    };
  }
}
