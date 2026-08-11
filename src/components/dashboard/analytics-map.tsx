"use client";

import { latLngBounds } from "leaflet";
import { useEffect } from "react";
import {
  CircleMarker,
  MapContainer,
  Popup,
  TileLayer,
  useMap,
} from "react-leaflet";
import { useLocale } from "@/components/i18n/locale-provider";
import type { AnalyticsEvent } from "@/types";

function formatTimestamp(
  value: AnalyticsEvent["timestamp"],
  locale: "en" | "es",
) {
  if (typeof value === "string" || typeof value === "number") {
    return new Date(value).toLocaleString(locale === "es" ? "es" : "en-US");
  }

  if (value instanceof Date) {
    return value.toLocaleString(locale === "es" ? "es" : "en-US");
  }

  if (value && typeof value === "object" && "seconds" in value) {
    return new Date(value.seconds * 1000).toLocaleString(
      locale === "es" ? "es" : "en-US",
    );
  }

  return locale === "es" ? "Visita reciente" : "Recent visit";
}

function FitLocationBounds({
  points,
}: {
  points: Array<{ latitude: number; longitude: number }>;
}) {
  const map = useMap();

  useEffect(() => {
    if (!points.length) {
      return;
    }

    if (points.length === 1) {
      map.setView([points[0].latitude, points[0].longitude], 10);
      return;
    }

    const bounds = latLngBounds(
      points.map((point) => [point.latitude, point.longitude]),
    );
    map.fitBounds(bounds, { padding: [42, 42], maxZoom: 11 });
  }, [map, points]);

  return null;
}

export function AnalyticsMap({ events }: { events: AnalyticsEvent[] }) {
  const { locale } = useLocale();
  const points = events.flatMap((event) =>
    typeof event.latitude === "number" && typeof event.longitude === "number"
      ? [
          {
            id: event.id,
            latitude: event.latitude,
            longitude: event.longitude,
            accuracy: event.accuracy,
            timestamp: event.timestamp,
          },
        ]
      : [],
  );

  return (
    <div className="relative overflow-hidden rounded-lg border border-brand-charcoal/10">
      <MapContainer
        center={[20, 0]}
        className="h-[420px] w-full"
        scrollWheelZoom={false}
        zoom={2}
      >
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        <FitLocationBounds points={points} />
        {points.map((point) => (
          <CircleMarker
            center={[point.latitude, point.longitude]}
            key={point.id}
            pathOptions={{
              color: "#1F2D60",
              fillColor: "#A1FFBD",
              fillOpacity: 0.82,
              weight: 2,
            }}
            radius={9}
          >
            <Popup>
              <strong>{locale === "es" ? "Vista del menú" : "Menu view"}</strong>
              <br />
              {formatTimestamp(point.timestamp, locale)}
              {point.accuracy ? (
                <>
                  <br />
                  {locale === "es" ? "Precisión aprox." : "Approx. accuracy"}:{" "}
                  {point.accuracy.toLocaleString()} m
                </>
              ) : null}
            </Popup>
          </CircleMarker>
        ))}
      </MapContainer>
      {!points.length ? (
        <div className="pointer-events-none absolute inset-x-4 top-4 z-[500] rounded-lg border border-brand-charcoal/10 bg-white/92 px-4 py-3 text-sm font-medium text-brand-charcoal shadow-sm backdrop-blur">
          {locale === "es"
            ? "Las vistas del menú con ubicación aparecerán aquí."
            : "Location-enabled menu views will appear here."}
        </div>
      ) : null}
    </div>
  );
}
