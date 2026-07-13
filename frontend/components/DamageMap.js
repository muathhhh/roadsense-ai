"use client";

import { MapContainer, TileLayer, CircleMarker, Popup } from "react-leaflet";
import "leaflet/dist/leaflet.css";

// ألوان حسب الخطورة — يطابق تصميم الـ Wireframes
const COLORS = {
  high: "#dc2626",
  medium: "#f59e0b",
  low: "#3b82f6",
};

// مركز جدة — نقطة البداية الافتراضية
const JEDDAH = [21.5433, 39.1728];

export default function DamageMap({ reports = [], onSelect }) {
  return (
    <MapContainer
      center={JEDDAH}
      zoom={12}
      className="h-full w-full rounded-xl"
      scrollWheelZoom
    >
      {/* OpenStreetMap — مجاني بلا مفتاح API */}
      <TileLayer
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
        url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
      />

      {reports.map((r) => (
        <CircleMarker
          key={r.id}
          center={[r.location.lat, r.location.lng]}
          radius={8}
          pathOptions={{
            color: COLORS[r.severity] || "#64748b",
            fillColor: COLORS[r.severity] || "#64748b",
            fillOpacity: 0.7,
            weight: 2,
          }}
          eventHandlers={{ click: () => onSelect?.(r.id) }}
        >
          <Popup>
            <div className="text-right" dir="rtl">
              <p className="font-semibold">
                {r.type === "pothole" ? "حفرة" : "تشقق"}
              </p>
              <p className="text-xs text-slate-500">
                خطورة: {{ high: "عالية", medium: "متوسطة", low: "منخفضة" }[r.severity]}
              </p>
              <p className="text-xs text-slate-500">
                الثقة: {Math.round(r.confidence * 100)}%
              </p>
            </div>
          </Popup>
        </CircleMarker>
      ))}
    </MapContainer>
  );
}