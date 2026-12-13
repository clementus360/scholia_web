"use client";

import { memo } from "react";
import type { NormalizedEvent } from "@/lib/types";
import { formatEventDate, formatEventDuration } from "@/lib/text-format";
import { ContextCard, EmptyContextCard } from "@/components/context/context-primitives";

/**
 * Where the passage falls in the story: each event shown between the one
 * before it and the one after, so a reader sees the sequence rather than a
 * label. An event that only contains another one in the list (the "Second
 * Missionary Journey" around "Paul preaches in Athens") becomes the heading of
 * that one rather than a card of its own.
 */
function EventsTabComponent({ events }: { events: NormalizedEvent[] }) {
  if (events.length === 0) {
    return (
      <EmptyContextCard
        title="No events"
        description="This verse is not linked to an event on the timeline. Poetry, proverbs and letters often are not; narrative passages usually are."
      />
    );
  }

  const byId = new Map(events.map((event) => [event.id, event]));
  const containers = new Set(
    events.map((event) => event.partOf?.id).filter((id): id is string => Boolean(id && byId.has(id))),
  );
  const shown = events.filter((event) => !containers.has(event.id));

  return (
    <ol className="space-y-3">
      {shown.map((event) => (
        <li key={event.id}>
          <EventCard event={event} episode={event.partOf ? (byId.get(event.partOf.id) ?? null) : null} />
        </li>
      ))}
    </ol>
  );
}

export const EventsTab = memo(EventsTabComponent);

function EventCard({ event, episode }: { event: NormalizedEvent; episode: NormalizedEvent | null }) {
  const date = formatEventDate(event.startDate);
  const duration = formatEventDuration(event.duration);
  const episodeTitle = episode?.title ?? event.partOf?.title ?? "";
  const episodeMeta = episode
    ? [formatEventDate(episode.startDate), formatEventDuration(episode.duration)].filter(Boolean).join(", ")
    : "";

  return (
    <ContextCard className="p-4">
      {episodeTitle ? (
        <p className="text-xs text-ink-3">
          Part of <span className="font-medium text-ink-2">{episodeTitle}</span>
          {episodeMeta ? ` · ${episodeMeta}` : ""}
        </p>
      ) : null}

      <ol className="relative mt-2">
        {event.follows ? <Step title={event.follows.title} label="Before" /> : null}
        <Step
          title={event.title}
          label={[date, duration && duration !== "1 day" ? `lasting ${duration}` : ""].filter(Boolean).join(", ")}
          current
          isLast={!event.followedBy}
        >
          {event.locations.length > 0 ? (
            <p className="mt-1 text-xs leading-5 text-ink-2">
              <span className="text-ink-3">Where: </span>
              {event.locations.map((place) => place.title).join(", ")}
            </p>
          ) : null}
        </Step>
        {event.followedBy ? <Step title={event.followedBy.title} label="After" isLast /> : null}
      </ol>
    </ContextCard>
  );
}

/** One stop on the line: a dot, a line down to the next, and its text. */
function Step({
  title,
  label,
  current = false,
  isLast = false,
  children,
}: {
  title: string;
  label: string;
  current?: boolean;
  isLast?: boolean;
  children?: React.ReactNode;
}) {
  return (
    <li className={`relative pl-6 ${isLast ? "" : "pb-3"}`}>
      {!isLast ? <span aria-hidden="true" className="absolute left-[5px] top-3 bottom-0 w-px bg-line-strong" /> : null}
      <span
        aria-hidden="true"
        className={`absolute left-0 top-1 h-[11px] w-[11px] rounded-full border-2 ${
          current ? "border-rubric bg-rubric" : "border-line-strong bg-paper"
        }`}
      />
      {current ? (
        <>
          <p className="text-sm font-semibold text-ink">{title}</p>
          {label ? <p className="text-xs text-ink-3">{label}</p> : null}
          {children}
        </>
      ) : (
        <p className="text-xs leading-5 text-ink-3">
          <span className="text-ink-3">{label}: </span>
          <span className="text-ink-2">{title}</span>
        </p>
      )}
    </li>
  );
}
