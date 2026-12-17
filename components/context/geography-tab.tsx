"use client";

import { memo, useState } from "react";
import Image from "next/image";
import dynamic from "next/dynamic";
import { displayPlaceName } from "@/lib/text-format";
import { formatReferenceLabel } from "@/lib/reference";
import type { ChapterLocation, MappableLocation, NormalizedLocation } from "@/lib/types";
import { ContextCard, EmptyContextCard, StructuredProse } from "@/components/context/context-primitives";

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

type NumberedPlace = {
  location: NormalizedLocation;
  number: number;
  /** Set for places named elsewhere in the chapter, not in the passage. */
  namedIn: string | null;
};

/**
 * The places of a passage on one map, numbered to match the cards below.
 *
 * Places the passage names come first. Places named elsewhere in the same
 * chapter follow, drawn lighter and labelled with the verse that names them:
 * "Moses stretched out his hand over the sea" names no place, but Exodus 14:2
 * puts the crossing at Pi-hahiroth, and that is what a reader wants to see.
 */
function GeographyTabComponent({
  locations,
  chapterLocations,
  onSelectVerse,
}: {
  locations: NormalizedLocation[];
  chapterLocations: ChapterLocation[];
  onSelectVerse: (verseId: string) => void;
}) {
  const [activeLocationId, setActiveLocationId] = useState<string | null>(null);
  const [showChapter, setShowChapter] = useState(false);

  const own: NumberedPlace[] = locations.map((location, index) => ({ location, number: index + 1, namedIn: null }));
  const nearby: NumberedPlace[] = chapterLocations.map((location, index) => ({
    location,
    number: own.length + index + 1,
    namedIn: location.namedIn,
  }));

  if (own.length === 0 && nearby.length === 0) {
    return (
      <EmptyContextCard
        title="No places here"
        description="Neither this verse nor the rest of its chapter names a place the corpus records."
      />
    );
  }

  // With places of its own, the chapter's are offered rather than shown: they
  // would otherwise outnumber the passage's on its own map.
  const chapterVisible = own.length === 0 || showChapter;
  const listed = chapterVisible ? [...own, ...nearby] : own;
  const mappable = listed.filter(
    (place): place is NumberedPlace & { location: MappableLocation } => place.location.point !== null,
  );
  const markers = Object.fromEntries(
    mappable.map((place) => [place.location.id, { number: place.number, secondary: place.namedIn !== null }]),
  );
  const unmapped = listed.length - mappable.length;

  return (
    <div className="space-y-3">
      {own.length === 0 ? (
        <p className="px-1 text-xs leading-5 text-ink-2">
          This verse names no place. These are named elsewhere in the chapter, nearest first.
        </p>
      ) : null}

      {mappable.length > 0 ? (
        <ContextCard className="overflow-hidden">
          <LocationMap
            locations={mappable.map((place) => place.location)}
            markers={markers}
            activeLocationId={activeLocationId}
            onSelectLocation={setActiveLocationId}
            className="h-60 w-full"
          />
          <p className="border-t border-line px-3 py-2 text-[11px] leading-4 text-ink-3">
            {own.length > 0 && chapterVisible && nearby.length > 0
              ? "Solid: named in this verse. Dashed: named nearby in the chapter. "
              : ""}
            {unmapped > 0
              ? `${unmapped} ${unmapped === 1 ? "place has" : "places have"} no known location and ${unmapped === 1 ? "is" : "are"} not on the map.`
              : ""}
          </p>
        </ContextCard>
      ) : null}

      {listed.map((place) => (
        <LocationCard
          key={place.location.id}
          place={place}
          isActive={place.location.id === activeLocationId}
          onFocus={setActiveLocationId}
          onSelectVerse={onSelectVerse}
        />
      ))}

      {own.length > 0 && nearby.length > 0 ? (
        <button
          type="button"
          onClick={() => setShowChapter((value) => !value)}
          aria-expanded={showChapter}
          className="w-full rounded-xl border border-dashed border-line-strong px-3 py-2.5 text-xs font-medium text-ink-2 transition hover:bg-surface"
        >
          {showChapter
            ? "Hide places from the rest of the chapter"
            : `${nearby.length} more ${nearby.length === 1 ? "place" : "places"} named nearby in this chapter`}
        </button>
      ) : null}
    </div>
  );
}

export const GeographyTab = memo(GeographyTabComponent);

function LocationCard({
  place,
  isActive,
  onFocus,
  onSelectVerse,
}: {
  place: NumberedPlace;
  isActive: boolean;
  onFocus: (locationId: string) => void;
  onSelectVerse: (verseId: string) => void;
}) {
  const { location, number, namedIn } = place;
  const name = displayPlaceName(location.name);
  const modern =
    location.modernName && location.modernName.toLowerCase() !== name.toLowerCase() ? location.modernName : "";
  const kind = location.featureType ? capitalize(location.featureType) : "";
  const point = location.point;

  return (
    <ContextCard className={`overflow-hidden transition ${isActive ? "ring-2 ring-rubric/40" : ""}`}>
      {location.imageUrl ? (
        <figure>
          <Image
            src={location.imageUrl}
            alt={`${name}${modern ? `, today ${modern}` : ""}`}
            width={640}
            height={256}
            className="h-32 w-full object-cover"
            unoptimized
          />
          {location.imageAuthor || location.creditUrl ? (
            <figcaption className="px-4 pt-1.5 text-[10px] text-ink-3">
              Photo{location.imageAuthor ? `: ${location.imageAuthor}` : ""}
              {location.creditUrl ? (
                <>
                  {" · "}
                  <a href={location.creditUrl} target="_blank" rel="noreferrer" className="underline decoration-line-strong underline-offset-2 hover:text-ink">
                    source
                  </a>
                </>
              ) : null}
            </figcaption>
          ) : null}
        </figure>
      ) : null}

      <div className="p-4">
        <div className="flex items-start gap-3">
          <span
            aria-hidden="true"
            className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[11px] font-semibold ${
              namedIn ? "border-2 border-dashed border-rubric text-rubric" : "bg-rubric text-on-fill"
            }`}
          >
            {number}
          </span>
          <div className="min-w-0">
            <h4 className="text-sm font-semibold text-ink">{name}</h4>
            {kind || modern ? (
              <p className="mt-0.5 text-xs text-ink-3">
                {[kind, modern ? `today ${modern}` : ""].filter(Boolean).join(" · ")}
              </p>
            ) : null}
          </div>
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1.5 pl-9 text-xs">
          {namedIn ? (
            <button
              type="button"
              onClick={() => onSelectVerse(namedIn)}
              className="font-medium text-rubric hover:text-rubric-2"
            >
              Named in {formatReferenceLabel(namedIn)}
            </button>
          ) : null}
          {point ? (
            <>
              <button type="button" onClick={() => onFocus(location.id)} className="font-medium text-ink-2 hover:text-ink">
                Show on map
              </button>
              <a
                href={`https://www.openstreetmap.org/?mlat=${point.latitude}&mlon=${point.longitude}#map=9/${point.latitude}/${point.longitude}`}
                target="_blank"
                rel="noreferrer"
                className="font-medium text-ink-2 hover:text-ink"
              >
                OpenStreetMap ↗
              </a>
            </>
          ) : (
            <span className="text-ink-3">Location unknown</span>
          )}
        </div>

        {location.sourceInfo ? (
          <details className="group mt-3 border-t border-line pt-3">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-2 text-xs font-medium text-ink-2 hover:text-ink">
              About this place
              <svg aria-hidden="true" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.8" className="h-3.5 w-3.5 text-ink-3 transition-transform group-open:rotate-180">
                <path strokeLinecap="round" strokeLinejoin="round" d="m4 6 4 4 4-4" />
              </svg>
            </summary>
            <StructuredProse text={location.sourceInfo} emptyLabel="" />
          </details>
        ) : null}
      </div>
    </ContextCard>
  );
}

function capitalize(value: string): string {
  const text = value.replace(/[_-]+/g, " ").trim();
  return text.charAt(0).toUpperCase() + text.slice(1);
}
