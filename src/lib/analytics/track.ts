"use client";

import { AnalyticsEventType } from "@/types";

export async function trackAnalyticsEvent({
  restaurantId,
  eventType,
  dishId,
  categoryId,
  location,
}: {
  restaurantId: string;
  eventType: AnalyticsEventType;
  dishId?: string;
  categoryId?: string;
  location?: {
    latitude: number;
    longitude: number;
    accuracy?: number;
  };
}) {
  const payload = {
    restaurantId,
    eventType,
    dishId: dishId || null,
    categoryId: categoryId || null,
    latitude: location?.latitude ?? null,
    longitude: location?.longitude ?? null,
    accuracy: location?.accuracy ?? null,
    timestamp: new Date().toISOString(),
  };

  try {
    const response = await fetch("/api/analytics", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify(payload),
    });

    if (response.ok) {
      return;
    }
  } catch {
    // Keep a local trace for offline/local testing.
  }

  if (typeof window !== "undefined") {
    const existing = JSON.parse(
      window.localStorage.getItem("flavouros.analytics") || "[]",
    ) as unknown[];
    window.localStorage.setItem(
      "flavouros.analytics",
      JSON.stringify([...existing.slice(-50), payload]),
    );
    return;
  }
}
