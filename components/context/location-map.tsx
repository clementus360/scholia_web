"use client";

import { useEffect, useMemo, useRef } from "react";
import L from "leaflet";
import { MapContainer, Marker, Popup, TileLayer, useMap } from "react-leaflet";
import type { MappableLocation } from "@/lib/types";
import { displayPlaceName } from "@/lib/text-format";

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
  /**
   * Numbers to print on markers, matching the cards below the map, and which
   * places are only near the passage (drawn lighter). Unlisted places get a
   * plain dot.
   */
  markers?: Record<string, { number: number; secondary?: boolean }>;
};

const SINGLE_POINT_ZOOM = 8;
const MAX_FITTED_ZOOM = 9;

/**
 * Leaflet's default marker icon is loaded from bundler-relative image URLs that
 * break under Turbopack, so markers are drawn as HTML instead. This also lets
 * them pick up the app's palette.
 */
function createMarkerIcon(
  label: string,
  isActive: boolean,
  marker?: { number: number; secondary?: boolean },
): L.DivIcon {
  const size = isActive ? 28 : 22;
  const secondary = Boolean(marker?.secondary) && !isActive;
  const background = isActive ? "#8f1b38" : secondary ? "#ffffff" : "#8f1b38";
  const border = isActive ? "#74162e" : secondary ? "#8f1b38" : "#ffffff";
  const color = secondary ? "#8f1b38" : "#ffffff";
  const content = marker
    ? `<span style="font:600 11px/1 'Hanken Grotesk',system-ui,sans-serif;color:${color};">${marker.number}</span>`
    : `<span style="width:6px;height:6px;border-radius:9999px;background:${color};"></span>`;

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
          border:2px ${secondary ? "dashed" : "solid"} ${border};
          box-shadow:0 1px 4px rgba(26,25,21,0.3);
        "
      >${content}</span>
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
      map.setView([latitude, longitude], SINGLE_POINT_ZOOM, { animate: false });
      return;
    }

    const bounds = L.latLngBounds(
      locations.map((location) => [location.point.latitude, location.point.longitude] as [number, number]),
    );

    // Not animated: switching tab mid-animation unmounts the map, and Leaflet
    // then reads a position from a pane that no longer exists.
    map.fitBounds(bounds, { padding: [32, 32], maxZoom: MAX_FITTED_ZOOM, animate: false });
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
  markers,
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
      style={{ background: "var(--sunken)" }}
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
          icon={createMarkerIcon(displayPlaceName(location.name), location.id === activeLocationId, markers?.[location.id])}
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
            <span className="block text-sm font-semibold text-ink">{displayPlaceName(location.name)}</span>
            {location.modernName ? (
              <span className="mt-0.5 block text-xs text-ink-2">Today: {location.modernName}</span>
            ) : null}
            {location.featureType ? (
              <span className="mt-0.5 block text-xs text-ink-3">{location.featureType}</span>
            ) : null}
          </Popup>
        </Marker>
      ))}
    </MapContainer>
  );
}
