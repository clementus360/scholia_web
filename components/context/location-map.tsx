"use client";

import { useEffect, useMemo, useRef } from "react";
import L from "leaflet";
import { MapContainer, Marker, Popup, TileLayer, useMap } from "react-leaflet";
import type { MappableLocation } from "@/lib/types";

import "leaflet/dist/leaflet.css";

/**
 * Renders the located places for a passage on an OpenStreetMap base layer.
 *
 * This module is loaded through `next/dynamic` with `ssr: false` (see
 * `geography-tab.tsx`) because Leaflet reaches for `window` at import time.
 * Every location handed here is a `MappableLocation`, meaning its coordinates
 * were already validated in `lib/context-normalize.ts`.
 */

type LocationMapProps = {
  locations: MappableLocation[];
  activeLocationId?: string | null;
  onSelectLocation?: (locationId: string) => void;
  className?: string;
};

const SINGLE_POINT_ZOOM = 8;
const MAX_FITTED_ZOOM = 9;

/**
 * Leaflet's default marker icon is loaded from bundler-relative image URLs that
 * break under Turbopack, so markers are drawn as HTML instead. This also lets
 * them pick up the app's palette.
 */
function createMarkerIcon(label: string, isActive: boolean): L.DivIcon {
  const size = isActive ? 30 : 22;
  const background = isActive ? "#db6700" : "#fffaf4";
  const border = isActive ? "#a34e00" : "#c99b6a";
  const dot = isActive ? "#ffffff" : "#db6700";

  return L.divIcon({
    className: "scholia-map-marker",
    html: `
      <span
        title="${escapeAttribute(label)}"
        style="
          display:flex;
          align-items:center;
          justify-content:center;
          width:${size}px;
          height:${size}px;
          border-radius:9999px;
          background:${background};
          border:2px solid ${border};
          box-shadow:0 2px 6px rgba(60,40,20,0.35);
        "
      >
        <span style="width:${isActive ? 8 : 6}px;height:${isActive ? 8 : 6}px;border-radius:9999px;background:${dot};"></span>
      </span>
    `,
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
    popupAnchor: [0, -(size / 2)],
  });
}

function escapeAttribute(value: string): string {
  return value.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

/** Frames the map on the current set of places whenever that set changes. */
function FitToLocations({ locations }: { locations: MappableLocation[] }) {
  const map = useMap();

  // Depend on the coordinates themselves; the array identity changes on every
  // parent render and would otherwise re-fit the map continuously.
  const signature = locations
    .map((location) => `${location.id}:${location.point.latitude},${location.point.longitude}`)
    .join("|");

  useEffect(() => {
    if (locations.length === 0) {
      return;
    }

    if (locations.length === 1) {
      const { latitude, longitude } = locations[0].point;
      map.setView([latitude, longitude], SINGLE_POINT_ZOOM);
      return;
    }

    const bounds = L.latLngBounds(
      locations.map((location) => [location.point.latitude, location.point.longitude] as [number, number]),
    );

    map.fitBounds(bounds, { padding: [32, 32], maxZoom: MAX_FITTED_ZOOM });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [map, signature]);

  return null;
}

/**
 * The context sidebar is drag-resizable. Leaflet caches its container size, so
 * without this the tiles are left clipped or letterboxed after a resize.
 */
function InvalidateOnResize() {
  const map = useMap();

  useEffect(() => {
    const container = map.getContainer();
    const observer = new ResizeObserver(() => {
      map.invalidateSize({ animate: false });
    });

    observer.observe(container);

    return () => {
      observer.disconnect();
    };
  }, [map]);

  return null;
}

export default function LocationMap({
  locations,
  activeLocationId,
  onSelectLocation,
  className,
}: LocationMapProps) {
  const markerRefs = useRef<Map<string, L.Marker>>(new Map());

  const center = useMemo<[number, number]>(() => {
    if (locations.length === 0) {
      // Roughly the eastern Mediterranean, so an empty map is still plausible.
      return [31.7, 35.2];
    }

    return [locations[0].point.latitude, locations[0].point.longitude];
  }, [locations]);

  // Opening the popup for the card the reader is looking at ties the list and
  // the map together without moving the viewport out from under them.
  useEffect(() => {
    if (!activeLocationId) {
      return;
    }

    markerRefs.current.get(activeLocationId)?.openPopup();
  }, [activeLocationId]);

  if (locations.length === 0) {
    return null;
  }

  return (
    <MapContainer
      center={center}
      zoom={SINGLE_POINT_ZOOM}
      scrollWheelZoom={false}
      className={className ?? "h-56 w-full"}
      style={{ background: "#f3ece3" }}
    >
      <TileLayer
        url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
        maxZoom={18}
      />
      <FitToLocations locations={locations} />
      <InvalidateOnResize />

      {locations.map((location) => (
        <Marker
          key={location.id}
          position={[location.point.latitude, location.point.longitude]}
          icon={createMarkerIcon(location.name, location.id === activeLocationId)}
          ref={(marker) => {
            if (marker) {
              markerRefs.current.set(location.id, marker);
            } else {
              markerRefs.current.delete(location.id);
            }
          }}
          eventHandlers={{
            click: () => onSelectLocation?.(location.id),
          }}
        >
          <Popup>
            <span className="block text-sm font-semibold text-[#241d17]">{location.name}</span>
            {location.modernName ? (
              <span className="mt-0.5 block text-xs text-[#6f6458]">Today: {location.modernName}</span>
            ) : null}
            {location.featureType ? (
              <span className="mt-0.5 block text-xs text-[#8f8171]">{location.featureType}</span>
            ) : null}
          </Popup>
        </Marker>
      ))}
    </MapContainer>
  );
}
