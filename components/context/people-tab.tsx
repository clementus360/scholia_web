"use client";

import { memo, useState } from "react";
import { fetchPerson, fetchPersonVerses, type PersonAppearance } from "@/lib/entities";
import { formatLifespan } from "@/lib/text-format";
import { formatReferenceLabel } from "@/lib/reference";
import type { ContextCounts, NormalizedPerson, NormalizedPersonRelation, PersonRelationKind } from "@/lib/types";
import { ContextCard, EmptyContextCard, StructuredProse, TruncationNotice } from "@/components/context/context-primitives";

/**
 * People named in the passage. Each card answers, in this order: who is this,
 * how do they fit into their family, and where else do they appear. The old
 * dictionary entry comes last and folded, as background rather than the lead.
 *
 * Someone named in thousands of verses (God, in 8,587) gets a short card: a
 * family tree or a verse list says nothing useful there.
 */
const WIDELY_NAMED = 3000;

function PeopleTabComponent({
  people,
  counts,
  onSelectVerse,
}: {
  people: NormalizedPerson[];
  counts: ContextCounts;
  onSelectVerse: (verseId: string) => void;
}) {
  if (people.length === 0) {
    return (
      <EmptyContextCard
        title="No one named here"
        description="This verse names no person the corpus records. Try the verses around it, or the Events tab for the episode it belongs to."
      />
    );
  }

  return (
    <div className="space-y-3">
      <TruncationNotice shown={people.length} total={counts.people} noun="people" />
      {people.map((person) => (
        <PersonCard key={person.id} person={person} onSelectVerse={onSelectVerse} />
      ))}
    </div>
  );
}

export const PeopleTab = memo(PeopleTabComponent);

/**
 * One person, and the relatives reached from them. Opening a relative swaps
 * the card's contents and keeps a trail back, so a reader can walk Abraham →
 * Isaac → Jacob without leaving the passage.
 */
function PersonCard({
  person,
  onSelectVerse,
}: {
  person: NormalizedPerson;
  onSelectVerse: (verseId: string) => void;
}) {
  const [trail, setTrail] = useState<NormalizedPerson[]>([]);
  const [loadingId, setLoadingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const shown = trail.at(-1) ?? person;
  const previous = trail.length > 0 ? (trail.at(-2) ?? person) : null;

  const openRelative = async (relative: NormalizedPersonRelation) => {
    setLoadingId(relative.id);
    setError(null);
    try {
      const loaded = await fetchPerson(relative.id);
      if (loaded) setTrail((current) => [...current, loaded]);
      else setError(`Nothing more is recorded about ${relative.name}.`);
    } catch {
      setError(`Could not open ${relative.name}.`);
    } finally {
      setLoadingId(null);
    }
  };

  const isWidelyNamed = shown.verseCount > WIDELY_NAMED;
  const lifespan = formatLifespan(shown.birthYear, shown.deathYear);
  const otherNames = shown.alsoCalled
    .split(",")
    .map((name) => name.trim())
    .filter((name) => name && name.toLowerCase() !== shown.name.toLowerCase());

  return (
    <ContextCard className="p-4">
      {previous ? (
        <button
          type="button"
          onClick={() => setTrail((current) => current.slice(0, -1))}
          className="-ml-1 mb-2 rounded-md px-1 py-0.5 text-xs font-medium text-ink-3 transition hover:bg-sunken hover:text-ink"
        >
          ← Back to {previous.name}
        </button>
      ) : null}

      <h4 className="text-base font-semibold tracking-tight text-ink">{shown.name}</h4>
      {shown.summary ? <p className="mt-0.5 text-sm leading-6 text-ink-2">{shown.summary}</p> : null}
      {otherNames.length > 0 && !isWidelyNamed ? (
        <p className="mt-0.5 text-xs text-ink-3">Also called {otherNames.join(", ")}</p>
      ) : null}

      <p className="mt-2 text-xs leading-5 text-ink-3">
        {[
          shown.verseCount > 0
            ? `Named in ${shown.verseCount.toLocaleString("en")} ${shown.verseCount === 1 ? "verse" : "verses"}`
            : "",
          lifespan ? `${lifespan}, traditional dating` : "",
          shown.birthPlace ? `born in ${shown.birthPlace}` : "",
        ]
          .filter(Boolean)
          .join(" · ")}
      </p>

      {!isWidelyNamed && shown.relations.length > 0 ? (
        <FamilyTree person={shown} loadingId={loadingId} onOpen={(relative) => void openRelative(relative)} />
      ) : null}
      {error ? <p className="mt-2 text-xs text-danger">{error}</p> : null}

      {!isWidelyNamed && shown.verseCount > 1 ? (
        <Appearances key={shown.id} person={shown} onSelectVerse={onSelectVerse} />
      ) : null}

      {shown.dictionaryText ? (
        <details className="group mt-3 border-t border-line pt-3">
          <summary className="flex cursor-pointer list-none items-center justify-between gap-2 text-xs font-medium text-ink-2 hover:text-ink">
            Easton&rsquo;s Bible Dictionary (1897)
            <Chevron />
          </summary>
          <StructuredProse text={shown.dictionaryText} emptyLabel="" />
        </details>
      ) : null}
    </ContextCard>
  );
}

const MAX_CHILDREN = 8;

/**
 * Three generations around one person: parents above, the person with their
 * partners in the middle, children below, siblings beside. Every relative is
 * a button that opens their own card.
 *
 * Kept to what fits the study rail. A full genealogy chart would need a page
 * of its own, and most people in Scripture have two or three recorded ties.
 */
function FamilyTree({
  person,
  loadingId,
  onOpen,
}: {
  person: NormalizedPerson;
  loadingId: string | null;
  onOpen: (relative: NormalizedPersonRelation) => void;
}) {
  const [showAllChildren, setShowAllChildren] = useState(false);
  const by = (kind: PersonRelationKind) => person.relations.filter((relation) => relation.relation === kind);

  const parents = [...by("father"), ...by("mother")];
  const partners = by("partner");
  const siblings = by("sibling");
  const children = by("child");
  const visibleChildren = showAllChildren ? children : children.slice(0, MAX_CHILDREN);

  const chip = (relative: NormalizedPersonRelation) => (
    <button
      key={`${relative.relation}-${relative.id}`}
      type="button"
      onClick={() => onOpen(relative)}
      disabled={loadingId !== null}
      aria-label={`${relative.name}, ${relationLabel(relative.relation)}. Open`}
      className="rounded-full border border-line bg-surface px-2.5 py-1 text-xs font-medium text-ink transition hover:border-line-strong hover:bg-sunken disabled:cursor-wait"
    >
      {loadingId === relative.id ? "Opening..." : relative.name}
    </button>
  );

  return (
    <div className="mt-3 rounded-xl border border-line bg-surface px-3 py-3" aria-label={`${person.name}'s family`}>
      <p className="text-xs font-semibold text-ink-3">Family</p>

      <div className="mt-2 flex flex-col items-start">
        {parents.length > 0 ? (
          <>
            <Generation label={parents.length === 1 ? relationLabel(parents[0].relation) : "Parents"}>
              {parents.map(chip)}
            </Generation>
            <Connector />
          </>
        ) : null}

        <Generation label={partners.length > 0 ? (partners.length === 1 ? "Married to" : "Partners") : ""}>
          <span className="rounded-full bg-ink px-2.5 py-1 text-xs font-semibold text-paper">{person.name}</span>
          {partners.length > 0 ? <span aria-hidden="true" className="text-xs text-ink-3">＝</span> : null}
          {partners.map(chip)}
        </Generation>

        {children.length > 0 ? (
          <>
            <Connector />
            <Generation label={children.length === 1 ? "Child" : `Children (${children.length})`}>
              {visibleChildren.map(chip)}
              {children.length > MAX_CHILDREN ? (
                <button
                  type="button"
                  onClick={() => setShowAllChildren((value) => !value)}
                  className="rounded-full px-2 py-1 text-xs font-medium text-rubric hover:text-rubric-2"
                >
                  {showAllChildren ? "Fewer" : `+${children.length - MAX_CHILDREN} more`}
                </button>
              ) : null}
            </Generation>
          </>
        ) : null}
      </div>

      {siblings.length > 0 ? (
        <div className="mt-3 border-t border-line pt-2.5">
          <Generation label={siblings.length === 1 ? "Sibling" : "Siblings"}>{siblings.map(chip)}</Generation>
        </div>
      ) : null}
    </div>
  );
}

function Generation({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="w-full">
      {label ? <p className="mb-1 text-[11px] text-ink-3">{label}</p> : null}
      <div className="flex flex-wrap items-center gap-1.5">{children}</div>
    </div>
  );
}

function Connector() {
  return <span aria-hidden="true" className="my-1 ml-4 h-3 w-px bg-line-strong" />;
}

function relationLabel(kind: PersonRelationKind): string {
  switch (kind) {
    case "father":
      return "Father";
    case "mother":
      return "Mother";
    case "partner":
      return "Partner";
    case "sibling":
      return "Sibling";
    case "child":
      return "Child";
  }
}

const APPEARANCES_SHOWN = 12;

/** The first passages that name someone, fetched when asked for. */
function Appearances({
  person,
  onSelectVerse,
}: {
  person: NormalizedPerson;
  onSelectVerse: (verseId: string) => void;
}) {
  const [state, setState] = useState<
    { kind: "idle" } | { kind: "loading" } | { kind: "loaded"; verses: PersonAppearance[] } | { kind: "error" }
  >({ kind: "idle" });

  const load = async () => {
    setState({ kind: "loading" });
    try {
      setState({ kind: "loaded", verses: await fetchPersonVerses(person.id, APPEARANCES_SHOWN) });
    } catch {
      setState({ kind: "error" });
    }
  };

  if (state.kind === "idle" || state.kind === "loading" || state.kind === "error") {
    return (
      <div className="mt-3">
        <button
          type="button"
          onClick={() => void load()}
          disabled={state.kind === "loading"}
          className="rounded-full border border-line bg-surface px-3 py-1.5 text-xs font-medium text-ink-2 transition hover:bg-sunken disabled:cursor-wait"
        >
          {state.kind === "loading" ? "Finding passages..." : `Where ${person.name} appears`}
        </button>
        {state.kind === "error" ? <p className="mt-1.5 text-xs text-danger">Could not load the passages.</p> : null}
      </div>
    );
  }

  return (
    <div className="mt-3">
      <p className="text-xs font-semibold text-ink-3">
        {person.verseCount > state.verses.length
          ? `First ${state.verses.length} of ${person.verseCount.toLocaleString("en")} verses`
          : "Where they appear"}
      </p>
      <ol className="mt-1.5 space-y-1">
        {state.verses.map((verse) => (
          <li key={verse.id}>
            <button
              type="button"
              onClick={() => onSelectVerse(verse.id)}
              className="group w-full rounded-lg px-2 py-1.5 text-left transition hover:bg-surface"
            >
              <span className="block text-xs font-semibold text-ink group-hover:text-rubric">
                {formatReferenceLabel(verse.id)}
              </span>
              <span className="line-clamp-2 block text-xs leading-5 text-ink-2">{verse.text}</span>
            </button>
          </li>
        ))}
      </ol>
    </div>
  );
}

function Chevron() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      className="h-3.5 w-3.5 shrink-0 text-ink-3 transition-transform group-open:rotate-180"
    >
      <path strokeLinecap="round" strokeLinejoin="round" d="m4 6 4 4 4-4" />
    </svg>
  );
}
