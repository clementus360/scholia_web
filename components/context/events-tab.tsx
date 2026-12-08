"use client";

import { memo } from "react";
import type { NormalizedEvent } from "@/lib/types";
import { formatEventDate, formatEventDuration } from "@/lib/text-format";
import { ContextCard, EmptyContextCard } from "@/components/context/context-primitives";

/**
 * Events arrive ordered by the dataset's own `sort_key` (applied in
 * `lib/context-normalize.ts`), so this renders them as a chronological list.
 */
function EventsTabComponent({ events }: { events: NormalizedEvent[] }) {
  if (events.length === 0) {
    return (
      <EmptyContextCard
        title="No events"
        description="This verse is not currently linked to any timeline events in the dataset."
      />
    );
  }

  return (
    <ol className="space-y-3">
      {events.map((event, index) => {
        const date = formatEventDate(event.startDate);
        const duration = formatEventDuration(event.duration);

        return (
          <li key={event.id}>
            <ContextCard className="p-4">
              <div className="flex items-center justify-between gap-3">
                <p className="text-[11px] uppercase tracking-[0.2em] text-[#a58d73]">Event {index + 1}</p>
                {date ? (
                  <span className="rounded-full bg-white px-2.5 py-1 text-[11px] font-medium text-[#764a55]">
                    {date}
                  </span>
                ) : null}
              </div>
              <h4 className="mt-2 text-sm font-semibold text-[#241d17]">{event.title}</h4>
              {event.partOf ? (
                <p className="mt-1 text-xs text-[#6f6458]">
                  Part of <span className="font-medium text-[#3e352c]">{event.partOf.title}</span>
                </p>
              ) : null}
              {duration ? (
                <p className="mt-2 text-xs text-[#6f6458]">
                  <span className="text-[#a09082]">Lasting:</span> {duration}
                </p>
              ) : null}
              {event.follows ? (
                <p className="mt-1 text-xs text-[#6f6458]">
                  <span className="text-[#a09082]">Follows:</span> {event.follows.title}
                </p>
              ) : null}
              {event.locations.length > 0 ? (
                <p className="mt-1 text-xs text-[#6f6458]">
                  <span className="text-[#a09082]">Where:</span>{" "}
                  {event.locations.map((place) => place.title).join(", ")}
                </p>
              ) : null}
            </ContextCard>
          </li>
        );
      })}
    </ol>
  );
}

export const EventsTab = memo(EventsTabComponent);
