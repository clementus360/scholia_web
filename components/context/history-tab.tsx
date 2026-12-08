"use client";

import { memo, useRef, useState } from "react";
import type {
  ContextCounts,
  NormalizedArticle,
  NormalizedEraBackground,
  NormalizedEvent,
  NormalizedEntitySuggestion,
  NormalizedExternalArticle,
  NormalizedGroup,
  NormalizedPerson,
  NormalizedPersonRelation,
  NormalizedSetting,
  NormalizedWorld,
  NormalizedWorldRuler,
  PersonRelationKind,
} from "@/lib/types";
import { cleanDictionaryText, formatHistoricalYear } from "@/lib/text-format";
import { ContextCard, EmptyContextCard, Pill, TruncationNotice } from "@/components/context/context-primitives";
import { FurtherReading } from "@/components/context/further-reading";

/**
 * The historical setting of a passage: when it happened, who wrote the book it
 * sits in, what episode it belongs to, how the people in it are related, and
 * the reference articles for the terms it uses.
 *
 * Everything here is optional in the data — the corpus dates about 90% of
 * verses and names a writing place for only eleven books — so each block
 * renders only when it has something to say.
 */
/**
 * The two halves of this tab make different kinds of claim, which is why they
 * are separated rather than interleaved. "In the corpus" is what Scholia's own
 * database asserts about a passage. "Further reading" is material Scholia
 * points at but does not vouch for, quoted from its source and linked back.
 *
 * Keeping that line visible is the whole reason for the switcher. A reader
 * should never have to work out which of the two they are looking at.
 */
const HISTORY_VIEWS = [
  { key: "corpus", label: "In the corpus" },
  { key: "reading", label: "Further reading" },
] as const;

type HistoryView = (typeof HISTORY_VIEWS)[number]["key"];

function HistoryTabComponent({
  setting,
  world,
  events,
  articles,
  external,
  suggestions,
  groups,
  people,
  counts,
}: {
  setting: NormalizedSetting | null;
  world: NormalizedWorld | null;
  events: NormalizedEvent[];
  articles: NormalizedArticle[];
  external: NormalizedExternalArticle[];
  suggestions: NormalizedEntitySuggestion[];
  groups: NormalizedGroup[];
  people: NormalizedPerson[];
  counts: ContextCounts;
}) {
  const [view, setView] = useState<HistoryView>("corpus");

  const peopleWithFamily = people.filter((person) => person.relations.length > 0);
  const leadEvent = events[0] ?? null;

  // Two different kinds of claim, so they never share a list. See SourcedCard.
  const sourcedHistory = external.filter((item) => item.kind === "history");
  const parallels = external.filter((item) => item.kind === "parallel");

  const hasCorpus =
    setting !== null ||
    world !== null ||
    leadEvent !== null ||
    articles.length > 0 ||
    groups.length > 0 ||
    peopleWithFamily.length > 0;
  const hasReading = external.length > 0 || suggestions.length > 0;

  // What the badge counts is what a reader will find: one entry per thing the
  // verse names, plus the passage-scoped articles. Counting every article would
  // promise thirty items and deliver five cards.
  const readingCount = suggestions.length + external.length;

  if (!hasCorpus && !hasReading) {
    return (
      <EmptyContextCard
        title="No historical setting"
        description="The corpus has no date, event or reference article for this verse, and nothing is cited from outside it either. Narrative passages usually carry more than poetry and proverbs do."
      />
    );
  }

  return (
    <div className="space-y-3">
      <HistoryViewSwitcher view={view} onSelect={setView} readingCount={readingCount} />

      <div
        role="tabpanel"
        id={`history-panel-${view}`}
        aria-labelledby={`history-view-${view}`}
        tabIndex={0}
        className="space-y-3 rounded-[18px] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#8f1b38]"
      >
        {view === "corpus" ? (
          hasCorpus ? (
            <CorpusView
              setting={setting}
              world={world}
              leadEvent={leadEvent}
              articles={articles}
              groups={groups}
              peopleWithFamily={peopleWithFamily}
              counts={counts}
            />
          ) : (
            <EmptyContextCard
              title="Nothing in the corpus"
              description="Scholia has no date, event, family or reference article for this verse — but there is material cited from outside it."
              action={
                <CrossViewButton onClick={() => setView("reading")}>
                  Read what is cited →
                </CrossViewButton>
              }
            />
          )
        ) : hasReading ? (
          <ReadingView history={sourcedHistory} parallels={parallels} suggestions={suggestions} />
        ) : (
          <EmptyContextCard
            title="Nothing cited from outside"
            description="No encyclopedia article has been attached to this passage. Coverage is strongest where a passage names a place, a ruler or an empire that leaves a record of its own."
            action={
              <CrossViewButton onClick={() => setView("corpus")}>
                ← Back to the corpus
              </CrossViewButton>
            }
          />
        )}
      </div>
    </div>
  );
}

/**
 * A two-way segmented control, deliberately quieter than the tab bar above it:
 * this switches between two readings of one tab, not between tabs.
 *
 * Selection and focus move together, which is what an automatically-activated
 * tablist does — with only two panels there is nothing to be gained by making
 * the reader arrow across and then confirm.
 */
function HistoryViewSwitcher({
  view,
  onSelect,
  readingCount,
}: {
  view: HistoryView;
  onSelect: (view: HistoryView) => void;
  readingCount: number;
}) {
  const tabRefs = useRef<Partial<Record<HistoryView, HTMLButtonElement | null>>>({});

  function handleKeyDown(event: React.KeyboardEvent<HTMLButtonElement>) {
    if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") {
      return;
    }

    const next = HISTORY_VIEWS.find((item) => item.key !== view);

    if (!next) {
      return;
    }

    event.preventDefault();
    onSelect(next.key);
    tabRefs.current[next.key]?.focus();
  }

  return (
    <div
      role="tablist"
      aria-label="Historical context"
      className="flex items-center gap-1 rounded-full border border-black/6 bg-[#f2eaec] p-1"
    >
      {HISTORY_VIEWS.map((item) => {
        const selected = item.key === view;

        return (
          <button
            key={item.key}
            ref={(node) => {
              tabRefs.current[item.key] = node;
            }}
            type="button"
            role="tab"
            id={`history-view-${item.key}`}
            aria-selected={selected}
            aria-controls={`history-panel-${item.key}`}
            tabIndex={selected ? 0 : -1}
            onClick={() => onSelect(item.key)}
            onKeyDown={handleKeyDown}
            className={`flex flex-1 items-center justify-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold transition ${
              selected ? "bg-white text-[#241d17] shadow-sm" : "text-[#8a7f74] hover:text-[#5e5142]"
            }`}
          >
            {item.label}
            {item.key === "reading" && readingCount > 0 ? (
              <span
                className={`rounded-full px-1.5 py-0.5 text-[10px] font-semibold tabular-nums ${
                  selected ? "bg-[#f1d7dd] text-[#681429]" : "bg-black/5 text-[#8a7f74]"
                }`}
              >
                {readingCount}
              </span>
            ) : null}
          </button>
        );
      })}
    </div>
  );
}

/** Sends the reader to the other view from an empty one. */
function CrossViewButton({ onClick, children }: { onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#892a42] transition hover:text-[#8f1b38]"
    >
      {children}
    </button>
  );
}

/** What Scholia's own database holds about the passage. */
function CorpusView({
  setting,
  world,
  leadEvent,
  articles,
  groups,
  peopleWithFamily,
  counts,
}: {
  setting: NormalizedSetting | null;
  world: NormalizedWorld | null;
  leadEvent: NormalizedEvent | null;
  articles: NormalizedArticle[];
  groups: NormalizedGroup[];
  peopleWithFamily: NormalizedPerson[];
  counts: ContextCounts;
}) {
  return (
    <>
      {setting ? <SettingCard setting={setting} /> : null}
      {leadEvent ? <EventChainCard event={leadEvent} /> : null}

      {world?.backgrounds.map((background) => (
        <BackgroundCard key={background.id} background={background} />
      ))}

      {world && world.rulers.length > 0 ? <RulersCard world={world} /> : null}
      {world && world.events.length > 0 ? <WorldEventsCard world={world} /> : null}

      {peopleWithFamily.length > 0 ? <FamilyCard people={peopleWithFamily} /> : null}

      {groups.length > 0 ? (
        <ContextCard className="p-4">
          <CardLabel>{groups.length === 1 ? "Group" : "Groups"}</CardLabel>
          <ul className="mt-2 flex flex-wrap gap-1.5">
            {groups.map((group) => (
              <li key={group.id}>
                <Pill>{group.name}</Pill>
              </li>
            ))}
          </ul>
        </ContextCard>
      ) : null}

      {articles.map((article) => (
        <ArticleCard key={article.id} article={article} />
      ))}

      <TruncationNotice shown={groups.length} total={counts.groups} noun="groups" />
    </>
  );
}

/**
 * What Scholia cites but does not assert. The attribution sits once at the foot
 * of the whole view rather than under each section: both sections are quoted
 * from the same place under the same licence, and repeating the line twice made
 * it read as boilerplate rather than as a statement about the text above it.
 */
function ReadingView({
  history,
  parallels,
  suggestions,
}: {
  history: NormalizedExternalArticle[];
  parallels: NormalizedExternalArticle[];
  suggestions: NormalizedEntitySuggestion[];
}) {
  return (
    <>
      {/* Entity suggestions lead: they are about what this verse actually
          names, while the sections below are background for the episode or the
          book, and so are a step further out. */}
      <FurtherReading suggestions={suggestions} />

      {history.length > 0 ? <SourcedSection label="Outside the text" articles={history} /> : null}

      {parallels.length > 0 ? (
        <SourcedSection
          label="Texts from the same world"
          articles={parallels}
          note="Ancient writings that share motifs with this passage, shown for comparison. Scholia takes no view on how they relate to it."
        />
      ) : null}

      {history.length > 0 || parallels.length > 0 ? (
        <p className="px-1 text-[11px] leading-4 text-[#a09488]">
          Quoted from Wikipedia, CC BY-SA 4.0. Which articles appear here was decided automatically;
          the wording is the source&rsquo;s own.
        </p>
      ) : null}
    </>
  );
}

function CardLabel({ children }: { children: React.ReactNode }) {
  return <p className="text-[11px] uppercase tracking-[0.2em] text-[#a58d73]">{children}</p>;
}

/** When the passage sits, and whose book it is. */
function SettingCard({ setting }: { setting: NormalizedSetting }) {
  const { era, book, yearNum } = setting;
  const headline = era?.name ?? book?.name ?? "Setting";

  return (
    <ContextCard className="p-4">
      <CardLabel>Setting</CardLabel>
      <h4 className="mt-2 text-sm font-semibold text-[#241d17]">{headline}</h4>

      {yearNum !== null ? (
        <p className="mt-1 text-xs font-medium text-[#892a42]">
          {formatHistoricalYear(yearNum)}
          {era ? (
            <span className="font-normal text-[#8a7f74]">
              {" "}
              · {formatHistoricalYear(era.startYear)} to {formatHistoricalYear(era.endYear)}
            </span>
          ) : null}
        </p>
      ) : null}

      {era?.summary ? <p className="mt-2 text-xs leading-5 text-[#6f6458]">{era.summary}</p> : null}

      {book ? (
        <div className="mt-3 border-t border-black/6 pt-3">
          <p className="text-xs leading-5 text-[#6f6458]">
            <span className="font-semibold text-[#3e352c]">{book.name}</span>
            {book.division ? ` · ${book.division}` : ""}
            {book.testament ? ` · ${book.testament}` : ""}
          </p>
          {book.writers.length > 0 || book.yearWritten || book.placeWritten ? (
            <p className="mt-1 text-xs leading-5 text-[#6f6458]">
              {book.writers.length > 0 ? (
                <>
                  Traditionally credited to{" "}
                  <span className="font-medium text-[#3e352c]">{formatList(book.writers)}</span>
                </>
              ) : null}
              {book.yearWritten ? `${book.writers.length > 0 ? ", written" : "Written"} c. ${formatWrittenYear(book.yearWritten)}` : ""}
              {book.placeWritten ? ` from ${book.placeWritten}` : ""}
              {book.writers.length > 0 || book.yearWritten || book.placeWritten ? "." : ""}
            </p>
          ) : null}
        </div>
      ) : null}

      {yearNum !== null ? (
        <p className="mt-3 text-[11px] leading-4 text-[#a09488]">
          Dates follow the traditional chronology used by the source dataset, not a critical one.
        </p>
      ) : setting.eraSource === "book" ? (
        <p className="mt-3 text-[11px] leading-4 text-[#a09488]">
          This verse carries no date of its own; the period is taken from the rest of the book.
        </p>
      ) : null}
    </ContextCard>
  );
}

/** Where this moment falls in the sequence of events around it. */
function EventChainCard({ event }: { event: NormalizedEvent }) {
  return (
    <ContextCard className="p-4">
      <CardLabel>What is happening</CardLabel>
      <h4 className="mt-2 text-sm font-semibold text-[#241d17]">{event.title}</h4>

      {event.partOf ? (
        <p className="mt-1 text-xs text-[#6f6458]">
          Part of <span className="font-medium text-[#3e352c]">{event.partOf.title}</span>
        </p>
      ) : null}

      {event.follows ? (
        <p className="mt-2 flex items-start gap-1.5 text-xs leading-5 text-[#6f6458]">
          <span aria-hidden="true" className="text-[#b7959e]">
            ↑
          </span>
          <span>
            Follows <span className="font-medium text-[#3e352c]">{event.follows.title}</span>
          </span>
        </p>
      ) : null}

      {event.locations.length > 0 ? (
        <ul className="mt-3 flex flex-wrap gap-1.5">
          {event.locations.map((place) => (
            <li key={place.id || place.title}>
              <Pill>{place.title}</Pill>
            </li>
          ))}
        </ul>
      ) : null}

      {event.notes ? <p className="mt-3 text-xs leading-5 text-[#6f6458]">{event.notes}</p> : null}
    </ContextCard>
  );
}

/**
 * A run of quoted encyclopedia articles under one heading.
 *
 * The heading and the optional note carry the whole editorial position of this
 * feature, so they are worth reading carefully. "Outside the text" is history
 * of the world the passage sits in — attested rulers, archaeology, empires —
 * and stands beside the corpus material without apology. "Texts from the same
 * world" is a comparison between writings, which is a contested business, and
 * carries a note saying the app is not making the argument.
 */
function SourcedSection({
  label,
  articles,
  note,
}: {
  label: string;
  articles: NormalizedExternalArticle[];
  note?: string;
}) {
  return (
    <ContextCard className="p-4">
      <CardLabel>{label}</CardLabel>

      {note ? <p className="mt-2 text-[11px] leading-4 text-[#a09488]">{note}</p> : null}

      <div className="mt-3 space-y-3">
        {articles.map((article) => (
          <SourcedCard key={article.id} article={article} />
        ))}
      </div>
    </ContextCard>
  );
}

/**
 * One quoted article.
 *
 * The visual separation between the quotation and the relevance line is the
 * point of this card: the extract is the source's own words and the line above
 * it is Scholia's reason for showing it here. Blurring the two would be the one
 * way this feature could mislead, so the extract is set as a blockquote against
 * a rule and the relevance sits outside it.
 */
function SourcedCard({ article }: { article: NormalizedExternalArticle }) {
  const [isExpanded, setIsExpanded] = useState(false);
  const isLong = article.extract.length > 240;
  const shown = isExpanded || !isLong ? article.extract : `${article.extract.slice(0, 240).trimEnd()}…`;

  return (
    <div>
      <h4 className="text-sm font-semibold text-[#241d17]">
        {article.title}
        {article.description ? (
          <span className="ml-1.5 text-xs font-normal text-[#8a7f74]">{article.description}</span>
        ) : null}
      </h4>

      {article.relevance ? (
        <p className="mt-1 flex items-start gap-1.5 text-[11px] leading-4 text-[#a58d73]">
          <span aria-hidden="true">·</span>
          <span>{article.relevance}</span>
        </p>
      ) : null}

      <blockquote className="mt-2 border-l-2 border-[#e2d8ca] pl-2.5">
        <p className="text-xs leading-5 text-[#6f6458]">{shown}</p>
      </blockquote>

      <p className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1">
        {isLong ? (
          <button
            type="button"
            onClick={() => setIsExpanded((current) => !current)}
            className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#892a42] transition hover:text-[#8f1b38]"
          >
            {isExpanded ? "Show less" : "Read more"}
          </button>
        ) : null}

        <a
          href={article.url}
          target="_blank"
          rel="noreferrer"
          className="text-[11px] font-medium text-[#892a42] underline decoration-[#e2d8ca] underline-offset-2 transition hover:text-[#8f1b38]"
        >
          Wikipedia
        </a>

        {article.retrieved ? (
          <span className="text-[11px] text-[#a09488]">as of {formatRetrieved(article.retrieved)}</span>
        ) : null}
      </p>
    </div>
  );
}

/**
 * The revision timestamp, as a date. The article a reader follows the link to
 * may well have changed since, which is exactly why the date is shown.
 */
function formatRetrieved(timestamp: string): string {
  const parsed = new Date(timestamp);

  if (Number.isNaN(parsed.getTime())) {
    return timestamp;
  }

  return parsed.toLocaleDateString("en-GB", { year: "numeric", month: "short", day: "numeric" });
}

/** A written background piece on the era, collapsed to its opening by default. */
function BackgroundCard({ background }: { background: NormalizedEraBackground }) {
  const [isExpanded, setIsExpanded] = useState(false);
  const isLong = background.body.length > 300;
  const shown = isExpanded || !isLong ? background.body : `${background.body.slice(0, 300).trimEnd()}…`;

  return (
    <ContextCard className="p-4">
      <CardLabel>{background.region ? `Background · ${background.region}` : "Background"}</CardLabel>
      <h4 className="mt-2 text-sm font-semibold text-[#241d17]">{background.title}</h4>
      <p className="mt-2 text-xs leading-5 text-[#6f6458]">{shown}</p>

      {isLong ? (
        <button
          type="button"
          onClick={() => setIsExpanded((current) => !current)}
          className="mt-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-[#892a42] transition hover:text-[#8f1b38]"
        >
          {isExpanded ? "Show less" : "Read more"}
        </button>
      ) : null}
    </ContextCard>
  );
}

/** Who was ruling the surrounding powers, grouped by region. */
function RulersCard({ world }: { world: NormalizedWorld }) {
  const byRegion = new Map<string, NormalizedWorldRuler[]>();

  for (const ruler of world.rulers) {
    const region = ruler.region || "Elsewhere";
    byRegion.set(region, [...(byRegion.get(region) ?? []), ruler]);
  }

  return (
    <ContextCard className="p-4">
      <CardLabel>The wider world</CardLabel>
      <h4 className="mt-2 text-sm font-semibold text-[#241d17]">
        Who was ruling{world.eraName ? ` during ${lowerFirst(world.eraName)}` : ""}
      </h4>

      <div className="mt-3 space-y-3">
        {[...byRegion.entries()].map(([region, rulers]) => (
          <div key={region}>
            <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#a58d73]">{region}</p>
            <ul className="mt-1 space-y-1.5">
              {rulers.map((ruler) => (
                <li key={ruler.id} className="text-xs leading-5">
                  <span className={ruler.current ? "font-semibold text-[#681429]" : "font-medium text-[#3e352c]"}>
                    {ruler.name}
                  </span>
                  {ruler.current ? (
                    <span className="ml-1.5 rounded-full bg-[#f1d7dd] px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-[0.1em] text-[#681429]">
                      now
                    </span>
                  ) : null}
                  <span className="text-[#8a7f74]">
                    {ruler.title ? ` · ${ruler.title}` : ""}
                    {formatReign(ruler)}
                  </span>
                  {ruler.note ? <p className="mt-0.5 text-[#6f6458]">{ruler.note}</p> : null}
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>

      <ChronologyNote world={world} />
    </ContextCard>
  );
}

/** What was happening elsewhere during the same era. */
function WorldEventsCard({ world }: { world: NormalizedWorld }) {
  return (
    <ContextCard className="p-4">
      <CardLabel>Elsewhere in this period</CardLabel>
      <ol className="mt-2 space-y-2.5">
        {world.events.map((event) => (
          <li key={event.id} className="text-xs leading-5">
            <p>
              <span className={event.nearby ? "font-semibold text-[#681429]" : "font-medium text-[#3e352c]"}>
                {event.title}
              </span>
              {event.year !== null ? (
                <span className="text-[#8a7f74]"> · {formatHistoricalYear(event.year)}</span>
              ) : null}
              {event.region ? <span className="text-[#a09488]"> · {event.region}</span> : null}
            </p>
            {event.summary ? <p className="mt-0.5 text-[#6f6458]">{event.summary}</p> : null}
          </li>
        ))}
      </ol>

      <ChronologyNote world={world} />
    </ContextCard>
  );
}

/**
 * Says plainly which chronology the reader is looking at. For the Old Testament
 * the corpus dates and these dates come from different systems, so nothing is
 * highlighted as "now" and the note explains why.
 */
function ChronologyNote({ world }: { world: NormalizedWorld }) {
  return (
    <p className="mt-3 text-[11px] leading-4 text-[#a09488]">
      {world.yearAligned
        ? "Conventional dates. “Now” marks whoever held office at this passage's date."
        : "Conventional dates, which differ from the traditional chronology this passage is dated by — so these are shown for the era as a whole rather than pinned to the verse."}
    </p>
  );
}

function formatReign(ruler: NormalizedWorldRuler): string {
  if (ruler.startYear === null && ruler.endYear === null) {
    return "";
  }
  if (ruler.startYear !== null && ruler.endYear !== null) {
    return ` · ${formatHistoricalYear(ruler.startYear)}–${formatHistoricalYear(ruler.endYear)}`;
  }
  return ` · ${formatHistoricalYear(ruler.startYear ?? ruler.endYear)}`;
}

function lowerFirst(value: string): string {
  return value.charAt(0).toLowerCase() + value.slice(1);
}

const RELATION_ORDER: PersonRelationKind[] = ["father", "mother", "partner", "sibling", "child"];

const RELATION_LABELS: Record<PersonRelationKind, { one: string; many: string }> = {
  father: { one: "Father", many: "Father" },
  mother: { one: "Mother", many: "Mother" },
  partner: { one: "Partner", many: "Partners" },
  sibling: { one: "Sibling", many: "Siblings" },
  child: { one: "Child", many: "Children" },
};

/** Family ties for the people the passage names. */
function FamilyCard({ people }: { people: NormalizedPerson[] }) {
  return (
    <ContextCard className="p-4">
      <CardLabel>Family</CardLabel>
      <div className="mt-2 space-y-3">
        {people.map((person) => (
          <PersonFamily key={person.id} person={person} />
        ))}
      </div>
    </ContextCard>
  );
}

function PersonFamily({ person }: { person: NormalizedPerson }) {
  const byRelation = groupRelations(person.relations);
  const origin = [person.birthPlace ? `born ${person.birthPlace}` : "", person.deathPlace ? `died ${person.deathPlace}` : ""]
    .filter(Boolean)
    .join(", ");

  return (
    <div>
      <p className="text-sm font-semibold text-[#241d17]">
        {person.name}
        {person.alsoCalled ? (
          <span className="ml-1.5 text-xs font-normal text-[#8a7f74]">
            also called {person.alsoCalled.split(",").map((name) => name.trim()).filter(Boolean).join(", ")}
          </span>
        ) : null}
      </p>

      {origin ? <p className="mt-0.5 text-[11px] text-[#8a7f74]">{origin}</p> : null}

      <dl className="mt-1.5 space-y-1">
        {RELATION_ORDER.filter((relation) => byRelation[relation]?.length).map((relation) => {
          const names = byRelation[relation] ?? [];
          const label = names.length === 1 ? RELATION_LABELS[relation].one : RELATION_LABELS[relation].many;

          return (
            <div key={relation} className="flex gap-2 text-xs leading-5">
              <dt className="w-16 shrink-0 text-[#a58d73]">{label}</dt>
              <dd className="min-w-0 text-[#3e352c]">{formatList(names.map((item) => item.name), 6)}</dd>
            </div>
          );
        })}
      </dl>
    </div>
  );
}

function groupRelations(
  relations: NormalizedPersonRelation[],
): Partial<Record<PersonRelationKind, NormalizedPersonRelation[]>> {
  const grouped: Partial<Record<PersonRelationKind, NormalizedPersonRelation[]>> = {};

  for (const relation of relations) {
    (grouped[relation.relation] ??= []).push(relation);
  }

  return grouped;
}

/**
 * A dictionary article on a term the passage uses. Bodies run to several
 * paragraphs, so it opens collapsed with the first sentences showing.
 */
function ArticleCard({ article }: { article: NormalizedArticle }) {
  const [isExpanded, setIsExpanded] = useState(false);
  const body = cleanDictionaryText(article.body);
  const isLong = body.length > 260;
  const shown = isExpanded || !isLong ? body : `${body.slice(0, 260).trimEnd()}…`;

  return (
    <ContextCard className="p-4">
      <CardLabel>Reference</CardLabel>
      <h4 className="mt-2 text-sm font-semibold text-[#241d17]">{article.term}</h4>
      <p className="mt-2 whitespace-pre-line text-xs leading-5 text-[#6f6458]">{shown}</p>

      {isLong ? (
        <button
          type="button"
          onClick={() => setIsExpanded((current) => !current)}
          className="mt-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-[#892a42] transition hover:text-[#8f1b38]"
        >
          {isExpanded ? "Show less" : "Read more"}
        </button>
      ) : null}

      {article.source ? (
        <p className="mt-2 text-[11px] text-[#a09488]">{article.source}</p>
      ) : null}
    </ContextCard>
  );
}

/** "Aaron, Moses and Miriam", with an overflow count past `max`. */
function formatList(values: string[], max = 4): string {
  if (values.length === 0) {
    return "";
  }

  const shown = values.slice(0, max);
  const remaining = values.length - shown.length;

  const joined =
    shown.length === 1
      ? shown[0]
      : `${shown.slice(0, -1).join(", ")} and ${shown[shown.length - 1]}`;

  return remaining > 0 ? `${joined} +${remaining} more` : joined;
}

/** The dataset stores writing years as bare signed numbers, e.g. "-1451". */
function formatWrittenYear(value: string): string {
  const parsed = Number.parseInt(value, 10);

  return Number.isFinite(parsed) ? formatHistoricalYear(parsed) : value;
}

export const HistoryTab = memo(HistoryTabComponent);
