"use client";

import { memo } from "react";
import { extractLinkedReferences, formatLifespan } from "@/lib/text-format";
import type { ContextCounts, NormalizedPerson } from "@/lib/types";
import {
  ContextCard,
  EmptyContextCard,
  Panel,
  ReferenceChips,
  StructuredProse,
  TruncationNotice,
} from "@/components/context/context-primitives";

function PersonCard({ person }: { person: NormalizedPerson }) {
  const dictionaryReferences = extractLinkedReferences(person.dictionaryText).slice(0, 20);
  const lifespan = formatLifespan(person.birthYear, person.deathYear);

  return (
    <ContextCard className="p-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-xs font-medium text-ink-3">Person</p>
          {/* `lookupName` and `slug` are dataset keys ("jonah_1689"), not names,
              so they are deliberately not shown. */}
          <h4 className="mt-2 text-sm font-semibold text-ink">{person.name}</h4>
          {person.alsoCalled ? (
            <p className="mt-1 text-xs text-ink-3">
              Also called{" "}
              {person.alsoCalled
                .split(",")
                .map((name) => name.trim())
                .filter(Boolean)
                .join(", ")}
            </p>
          ) : null}
        </div>
        {person.gender ? (
          <span className="shrink-0 rounded-full bg-surface px-2.5 py-1 text-xs font-medium text-ink-2">
            {person.gender}
          </span>
        ) : null}
      </div>

      {lifespan ? (
        <div className="mt-3 rounded-xl bg-surface px-3 py-2 text-xs text-ink-2">
          <p className="text-ink-3">Lifespan</p>
          <p className="mt-1 font-medium text-ink">{lifespan}</p>
        </div>
      ) : null}

      <ReferenceChips references={dictionaryReferences} idPrefix={person.id} />

      <Panel title="Dictionary entry">
        <StructuredProse text={person.dictionaryText} emptyLabel="No dictionary entry available." />
      </Panel>
    </ContextCard>
  );
}

function PeopleTabComponent({ people, counts }: { people: NormalizedPerson[]; counts: ContextCounts }) {
  if (people.length === 0) {
    return (
      <EmptyContextCard
        title="No people context"
        description="This verse does not currently have linked people entries."
      />
    );
  }

  return (
    <div className="space-y-3">
      <TruncationNotice shown={people.length} total={counts.people} noun="people" />
      {people.map((person) => (
        <PersonCard key={person.id} person={person} />
      ))}
    </div>
  );
}

export const PeopleTab = memo(PeopleTabComponent);
