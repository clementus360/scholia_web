"use client";

import { memo } from "react";
import type { ContextCounts, NormalizedGroup, NormalizedPerson } from "@/lib/types";
import { formatHistoricalYear } from "@/lib/text-format";
import { ContextCard, EmptyContextCard, TruncationNotice } from "@/components/context/context-primitives";

/**
 * The groups dataset carries only an id and a name, so on its own the tab has
 * very little to show. The historical span of the people linked to the passage
 * is derived here to give the setting some shape.
 */
function derivePeriod(people: NormalizedPerson[]): string | null {
  const years = people
    .flatMap((person) => [person.birthYear, person.deathYear])
    .filter((year): year is number => year !== null && year !== 0);

  if (years.length === 0) {
    return null;
  }

  const earliest = Math.min(...years);
  const latest = Math.max(...years);

  if (earliest === latest) {
    return formatHistoricalYear(earliest);
  }

  return `${formatHistoricalYear(earliest)} – ${formatHistoricalYear(latest)}`;
}

function HistoryTabComponent({
  groups,
  people,
  counts,
}: {
  groups: NormalizedGroup[];
  people: NormalizedPerson[];
  counts: ContextCounts;
}) {
  const period = derivePeriod(people);

  if (groups.length === 0 && !period) {
    return (
      <EmptyContextCard
        title="No historical setting"
        description="This verse has no linked groups, and none of its people carry dates in the current dataset."
      />
    );
  }

  return (
    <div className="space-y-3">
      {period ? (
        <ContextCard className="p-4">
          <p className="text-[11px] uppercase tracking-[0.2em] text-[#a58d73]">Period</p>
          <h4 className="mt-2 text-sm font-semibold text-[#241d17]">{period}</h4>
          <p className="mt-2 text-xs leading-5 text-[#6f6458]">
            Spanning the recorded dates of the {people.length} {people.length === 1 ? "person" : "people"} linked to this
            passage.
          </p>
        </ContextCard>
      ) : null}

      {groups.length > 0 ? (
        <ContextCard className="p-4">
          <p className="text-[11px] uppercase tracking-[0.2em] text-[#a58d73]">
            {groups.length === 1 ? "Group" : "Groups"}
          </p>
          <ul className="mt-2 flex flex-wrap gap-1.5">
            {groups.map((group) => (
              <li
                key={group.id}
                className="rounded-full bg-white px-2.5 py-1 text-xs font-medium text-[#7b6045]"
              >
                {group.name}
              </li>
            ))}
          </ul>
        </ContextCard>
      ) : null}

      <TruncationNotice shown={groups.length} total={counts.groups} noun="groups" />
    </div>
  );
}

export const HistoryTab = memo(HistoryTabComponent);
