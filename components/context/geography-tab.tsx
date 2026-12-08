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
    <div className="flex h-56 w-full items-center justify-center rounded-[14px] border border-black/8 bg-[#efe7e9] text-xs text-[#8f8171]">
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
        <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#7b6d5c]">Places in this passage</p>
        <span className="text-[11px] text-[#8f8171]">
          {locations.length} mapped
        </span>
      </div>
      <div className="mt-2 overflow-hidden rounded-[14px] border border-black/8">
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
    <ContextCard className={`overflow-hidden transition ${isActive ? "ring-2 ring-[#8f1b38]/40" : ""}`}>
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
              <p className="text-[11px] uppercase tracking-[0.2em] text-[#a58d73]">{location.modernName}</p>
            ) : null}
            <h4 className="mt-2 text-sm font-semibold text-[#241d17]">{location.name}</h4>
          </div>
          {location.featureType ? (
            <span className="shrink-0 rounded-full bg-white px-2.5 py-1 text-xs font-medium text-[#6a5a4a]">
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
            <div className="grid grid-cols-2 gap-2 text-xs text-[#6f6458]">
              <div className="rounded-[14px] bg-white px-3 py-2">
                <p className="text-[#a09082]">Latitude</p>
                <p className="mt-1 font-medium text-[#241d17]">
                  {formatCoordinate(location.point.latitude, "lat")}
                </p>
              </div>
              <div className="rounded-[14px] bg-white px-3 py-2">
                <p className="text-[#a09082]">Longitude</p>
                <p className="mt-1 font-medium text-[#241d17]">
                  {formatCoordinate(location.point.longitude, "lng")}
                </p>
              </div>
            </div>
            <div className="mt-2 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => onFocus(location.id)}
                className="rounded-full bg-[#8f1b38] px-3 py-1.5 text-[11px] font-medium text-white transition hover:bg-[#7d1831]"
              >
                Show on map
              </button>
              <a
                href={`https://www.openstreetmap.org/?mlat=${location.point.latitude}&mlon=${location.point.longitude}#map=9/${location.point.latitude}/${location.point.longitude}`}
                target="_blank"
                rel="noreferrer"
                className="rounded-full border border-black/8 bg-white px-3 py-1.5 text-[11px] font-medium text-[#764a55] transition hover:bg-[#fbf0f3]"
              >
                Open in OpenStreetMap
              </a>
            </div>
          </div>
        ) : (
          <p className="mt-3 rounded-[14px] bg-white px-3 py-2 text-xs text-[#8f8171]">
            No coordinates recorded for this place, so it cannot be mapped.
          </p>
        )}

        <ReferenceChips references={sourceReferences} idPrefix={location.id} />

        <Panel title="Source notes">
          <StructuredProse text={location.sourceInfo} emptyLabel="No source notes available." />
        </Panel>

        {location.imageUrl && (location.imageAuthor || location.creditUrl) ? (
          <p className="mt-3 text-[11px] text-[#8f8171]">
            Image{location.imageAuthor ? ` by ${location.imageAuthor}` : ""}
            {location.creditUrl ? (
              <>
                {" · "}
                <a href={location.creditUrl} target="_blank" rel="noreferrer" className="font-medium text-[#892a42]">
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
        <p className="px-1 text-[11px] text-[#8f8171]">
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
