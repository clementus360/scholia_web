"use client";

import { memo, useState } from "react";
import Image from "next/image";
import dynamic from "next/dynamic";
import { extractLinkedReferences, formatCoordinate } from "@/lib/text-format";
import type { NormalizedLocation, MappableLocation } from "@/lib/types";
import {
  ContextCard,
  EmptyContextCard,
  Panel,
  Pill,
  ReferenceChips,
  StructuredProse,
} from "@/components/context/context-primitives";

/**
 * Leaflet touches `window` on import, so the map is client-only and kept out of
 * the initial bundle - most passages have no mappable place at all.
 */
const LocationMap = dynamic(() => import("@/components/context/location-map"), {
  ssr: false,
  loading: () => <MapSkeleton label="Loading map..." />,
});

function MapSkeleton({ label }: { label: string }) {
  return (
    <div className="flex h-56 w-full items-center justify-center rounded-xl border border-line bg-paper text-xs text-ink-3">
      {label}
    </div>
  );
}

function PassageMap({
  locations,
  activeLocationId,
  onSelectLocation,
}: {
  locations: MappableLocation[];
  activeLocationId: string | null;
  onSelectLocation: (locationId: string) => void;
}) {
  return (
    <ContextCard className="p-3">
      <div className="flex items-baseline justify-between gap-2">
        <p className="text-xs font-semibold text-ink-3">Places in this passage</p>
        <span className="text-[11px] text-ink-3">
          {locations.length} mapped
        </span>
      </div>
      <div className="mt-2 overflow-hidden rounded-xl border border-line">
        <LocationMap
          locations={locations}
          activeLocationId={activeLocationId}
          onSelectLocation={onSelectLocation}
          className="h-56 w-full"
        />
      </div>
    </ContextCard>
  );
}

function LocationCard({
  location,
  isActive,
  onFocus,
}: {
  location: NormalizedLocation;
  isActive: boolean;
  onFocus: (locationId: string) => void;
}) {
  const sourceReferences = extractLinkedReferences(location.sourceInfo).slice(0, 20);
  const hasCoordinates = location.point !== null;

  return (
    <ContextCard className={`overflow-hidden transition ${isActive ? "ring-2 ring-ink/40" : ""}`}>
      {location.imageUrl ? (
        <Image
          src={location.imageUrl}
          alt={location.name}
          width={640}
          height={256}
          className="h-32 w-full object-cover"
          unoptimized
        />
      ) : null}
      <div className="p-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            {location.modernName ? (
              <p className="text-xs font-medium text-ink-3">{location.modernName}</p>
            ) : null}
            <h4 className="mt-2 text-sm font-semibold text-ink">{location.name}</h4>
          </div>
          {location.featureType ? (
            <span className="shrink-0 rounded-full bg-surface px-2.5 py-1 text-xs font-medium text-ink-2">
              {location.featureType}
            </span>
          ) : null}
        </div>

        {location.geometryType ? (
          <div className="mt-3 flex flex-wrap gap-2">
            <Pill>{location.geometryType}</Pill>
          </div>
        ) : null}

        {hasCoordinates && location.point ? (
          <div className="mt-3">
            <div className="grid grid-cols-2 gap-2 text-xs text-ink-2">
              <div className="rounded-xl bg-surface px-3 py-2">
                <p className="text-ink-3">Latitude</p>
                <p className="mt-1 font-medium text-ink">
                  {formatCoordinate(location.point.latitude, "lat")}
                </p>
              </div>
              <div className="rounded-xl bg-surface px-3 py-2">
                <p className="text-ink-3">Longitude</p>
                <p className="mt-1 font-medium text-ink">
                  {formatCoordinate(location.point.longitude, "lng")}
                </p>
              </div>
            </div>
            <div className="mt-2 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => onFocus(location.id)}
                className="rounded-full bg-rubric px-3 py-1.5 text-[11px] font-medium text-white transition hover:bg-rubric-2"
              >
                Show on map
              </button>
              <a
                href={`https://www.openstreetmap.org/?mlat=${location.point.latitude}&mlon=${location.point.longitude}#map=9/${location.point.latitude}/${location.point.longitude}`}
                target="_blank"
                rel="noreferrer"
                className="rounded-full border border-line bg-surface px-3 py-1.5 text-[11px] font-medium text-ink-2 transition hover:bg-paper"
              >
                Open in OpenStreetMap
              </a>
            </div>
          </div>
        ) : (
          <p className="mt-3 rounded-xl bg-surface px-3 py-2 text-xs text-ink-3">
            No coordinates recorded for this place, so it cannot be mapped.
          </p>
        )}

        <ReferenceChips references={sourceReferences} idPrefix={location.id} />

        <Panel title="Source notes">
          <StructuredProse text={location.sourceInfo} emptyLabel="No source notes available." />
        </Panel>

        {location.imageUrl && (location.imageAuthor || location.creditUrl) ? (
          <p className="mt-3 text-[11px] text-ink-3">
            Image{location.imageAuthor ? ` by ${location.imageAuthor}` : ""}
            {location.creditUrl ? (
              <>
                {" · "}
                <a href={location.creditUrl} target="_blank" rel="noreferrer" className="font-medium text-ink">
                  credit
                </a>
              </>
            ) : null}
          </p>
        ) : null}
      </div>
    </ContextCard>
  );
}

function GeographyTabComponent({ locations, mappableLocations }: {
  locations: NormalizedLocation[];
  mappableLocations: MappableLocation[];
}) {
  const [activeLocationId, setActiveLocationId] = useState<string | null>(null);

  if (locations.length === 0) {
    return (
      <EmptyContextCard
        title="No geography context"
        description="This verse does not currently have linked locations in the dataset."
      />
    );
  }

  const unmappedCount = locations.length - mappableLocations.length;

  return (
    <div className="space-y-3">
      {mappableLocations.length > 0 ? (
        <PassageMap
          locations={mappableLocations}
          activeLocationId={activeLocationId}
          onSelectLocation={setActiveLocationId}
        />
      ) : null}

      {unmappedCount > 0 && mappableLocations.length > 0 ? (
        <p className="px-1 text-[11px] text-ink-3">
          {unmappedCount} {unmappedCount === 1 ? "place has" : "places have"} no coordinates and {unmappedCount === 1 ? "is" : "are"} not shown on the map.
        </p>
      ) : null}

      {locations.map((location) => (
        <LocationCard
          key={location.id}
          location={location}
          isActive={location.id === activeLocationId}
          onFocus={setActiveLocationId}
        />
      ))}
    </div>
  );
}

export const GeographyTab = memo(GeographyTabComponent);
