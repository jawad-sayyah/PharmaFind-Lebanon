import { useEffect, useRef } from 'react';
import L from 'leaflet';
import type { Pharmacy } from '../types/index.ts';

interface PharmacyMapProps {
  pharmacies: Pharmacy[];
  selectedId: number | null;
  userCenter: { lat: number; lng: number } | null;
  onSelectPharmacy: (pharmacy: Pharmacy) => void;
}

const DEFAULT_TILE_URL =
  import.meta.env.VITE_MAP_TILE_URL || 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png';
const DEFAULT_ATTRIBUTION =
  import.meta.env.VITE_MAP_ATTRIBUTION || '&copy; OpenStreetMap contributors';

export function PharmacyMap({
  pharmacies,
  selectedId,
  userCenter,
  onSelectPharmacy,
}: PharmacyMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const markersLayerRef = useRef<L.LayerGroup | null>(null);

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = L.map(containerRef.current, {
      center: [33.8938, 35.5018], // Beirut center
      zoom: 10,
      zoomControl: true,
    });

    L.tileLayer(DEFAULT_TILE_URL, {
      attribution: DEFAULT_ATTRIBUTION,
      maxZoom: 19,
    }).addTo(map);

    const layer = L.layerGroup().addTo(map);
    mapRef.current = map;
    markersLayerRef.current = layer;

    return () => {
      map.remove();
      mapRef.current = null;
      markersLayerRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    const layer = markersLayerRef.current;
    if (!map || !layer) return;

    layer.clearLayers();

    if (userCenter) {
      L.circleMarker([userCenter.lat, userCenter.lng], {
        radius: 8,
        color: '#0f172a',
        weight: 2,
        fillColor: '#38bdf8',
        fillOpacity: 0.9,
      })
        .bindTooltip('Your Search Reference Point')
        .addTo(layer);
    }

    const bounds: L.LatLngTuple[] = [];

    for (const p of pharmacies) {
      const isSelected = p.id === selectedId;
      const marker = L.circleMarker([p.latitude, p.longitude], {
        radius: isSelected ? 11 : 8,
        color: isSelected ? '#0f172a' : '#ffffff',
        weight: isSelected ? 3 : 2,
        fillColor: isSelected ? '#0f766e' : '#0d9488',
        fillOpacity: 0.95,
      });

      const stockLine = p.medicineStock
        ? `<div style="margin-top:4px;font-weight:600;color:#0f766e;">$${Number(p.medicineStock.unitPrice).toFixed(2)} · ${p.medicineStock.availableQuantity} in stock</div>`
        : '';
      const distLine =
        p.distanceKm !== null && p.distanceKm !== undefined
          ? `<div style="color:#475569;font-size:12px;">${p.distanceKm} km away</div>`
          : '';

      marker.bindPopup(
        `<div style="min-width:170px;">
          <div style="font-weight:700;color:#0f172a;">${p.name}</div>
          <div style="color:#475569;font-size:12px;">${p.city}</div>
          ${distLine}
          ${stockLine}
        </div>`,
      );

      marker.on('click', () => {
        onSelectPharmacy(p);
      });

      marker.addTo(layer);
      bounds.push([p.latitude, p.longitude]);
    }

    if (selectedId) {
      const selected = pharmacies.find((p) => p.id === selectedId);
      if (selected) {
        map.setView([selected.latitude, selected.longitude], Math.max(map.getZoom(), 13), {
          animate: true,
        });
      }
    } else if (bounds.length > 0) {
      map.fitBounds(bounds, { padding: [40, 40], maxZoom: 13 });
    }
  }, [pharmacies, selectedId, userCenter, onSelectPharmacy]);

  return (
    <div
      ref={containerRef}
      data-testid="pharmacy-leaflet-map"
      className="w-full h-[460px] lg:h-[540px] rounded-xl border border-slate-200 bg-slate-100 overflow-hidden"
      aria-label="Interactive map of approved pharmacies in Lebanon"
    />
  );
}
