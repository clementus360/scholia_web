"use client";

import { memo, useMemo } from "react";
import { parseOsisReference } from "@/lib/reference";
import { buildLexiconMeaning, collectUsageGlosses } from "@/lib/lexicon-meaning";
import type {
  LexiconDetailsState,
  MeaningConfidenceStyle,
  NormalizedAnalysisToken,
  NormalizedLexiconEntry,
  NormalizedVerse,
  ScriptLanguage,
} from "@/lib/types";
import { ContextCard, EmptyContextCard, Panel } from "@/components/context/context-primitives";
import { LoadingRegion, Skeleton } from "@/components/skeleton";

const MAX_SHOWN_OCCURRENCES = 5;

const LANGUAGE_LABELS: Record<ScriptLanguage, string> = {
  greek: "Greek",
  hebrew: "Hebrew",
  unknown: "Unknown script",
};

/**
 * The badge reports where the meaning came from rather than a bare score:
 * "matches usage" means the lexicon sense agrees with how the word is glossed
 * in this passage, which is the only signal that is actually verifiable.
 */
const CONFIDENCE_STYLES: Record<string, MeaningConfidenceStyle> = {
  high: { label: "matches usage", className: "bg-[#e6f0e2] text-[#4a6b3d]" },
  medium: { label: "from lexicon", className: "bg-[#f6eadb] text-[#8f6d49]" },
  low: { label: "unparsed", className: "bg-[#f3e5e0] text-[#96543c]" },
};

/**
 * Verses of the open passage come first when ordering occurrences, so the
 * reader sees the word in the text they are studying before anything else.
 */
function buildVerseOrderIndex(verses: NormalizedVerse[]): Map<string, number> {
  return new Map(verses.map((verse, order) => [verse.id, order]));
}

function compareOccurrences(
  left: NormalizedAnalysisToken,
  right: NormalizedAnalysisToken,
  verseOrder: Map<string, number>,
): number {
  const leftRank = verseOrder.get(left.verseId);
  const rightRank = verseOrder.get(right.verseId);

  if (leftRank !== undefined && rightRank !== undefined && leftRank !== rightRank) {
    return leftRank - rightRank;
  }

  if (leftRank !== undefined && rightRank === undefined) {
    return -1;
  }

  if (leftRank === undefined && rightRank !== undefined) {
    return 1;
  }

  const leftRef = parseOsisReference(left.verseId);
  const rightRef = parseOsisReference(right.verseId);

  if (leftRef && rightRef) {
    if (leftRef.bookOrder !== rightRef.bookOrder) {
      return leftRef.bookOrder - rightRef.bookOrder;
    }

    if (leftRef.chapter !== rightRef.chapter) {
      return leftRef.chapter - rightRef.chapter;
    }

    if (leftRef.verse !== rightRef.verse) {
      return leftRef.verse - rightRef.verse;
    }
  }

  if (left.verseId !== right.verseId) {
    return left.verseId.localeCompare(right.verseId);
  }

  return left.wordOrder - right.wordOrder;
}

function OccurrenceRow({ occurrence }: { occurrence: NormalizedAnalysisToken }) {
  const label = parseOsisReference(occurrence.verseId)?.label ?? occurrence.verseId;
  const morphology = occurrence.morphologyShortDef || occurrence.morphCode;

  return (
    <li className="rounded-[10px] bg-[#fffaf4] px-2.5 py-2 text-xs text-[#5d5044]">
      <p className="font-semibold text-[#7b6045]">{label}</p>
      <p className="mt-0.5">
        {occurrence.surfaceWord}
        {occurrence.englishGloss ? ` — ${occurrence.englishGloss}` : ""}
      </p>
      {morphology ? (
        <p className="mt-0.5 text-[#8f8171]" title={occurrence.morphologyLongExp || undefined}>
          {morphology}
          {occurrence.manuscriptType ? ` · ${occurrence.manuscriptType}` : ""}
        </p>
      ) : null}
    </li>
  );
}

function LexiconEntryCard({
  entry,
  passageTokens,
  detailState,
  verseOrder,
  showFirstOccurrence,
}: {
  entry: NormalizedLexiconEntry;
  passageTokens: NormalizedAnalysisToken[];
  detailState: LexiconDetailsState[string] | undefined;
  verseOrder: Map<string, number>;
  /** Only meaningful across a range, where the order alone hides the verse. */
  showFirstOccurrence: boolean;
}) {
  const detail = detailState?.data;

  // `passageTokens` is already in the reading order of the translation, so the
  // first one is where this word enters the passage.
  const firstOccurrenceLabel =
    showFirstOccurrence && passageTokens[0]
      ? (parseOsisReference(passageTokens[0].verseId)?.label ?? null)
      : null;

  const occurrences = useMemo(() => {
    return (detail?.occurrences ?? []).slice().sort((left, right) => {
      return compareOccurrences(left, right, verseOrder);
    });
  }, [detail?.occurrences, verseOrder]);

  const meaning = useMemo(() => {
    // In-passage tokens are available immediately from the context payload,
    // so the card shows a corroborated meaning before the detail request
    // resolves, then sharpens once corpus-wide occurrences arrive.
    const usageGlosses = collectUsageGlosses([...passageTokens, ...occurrences]);

    return buildLexiconMeaning(detail?.definition || entry.definition, usageGlosses);
  }, [detail?.definition, entry.definition, occurrences, passageTokens]);

  const confidence = CONFIDENCE_STYLES[meaning.confidence] ?? CONFIDENCE_STYLES.low;
  const definitionSource = detail?.definition || entry.definition;

  return (
    <ContextCard className="p-4">
      <div className="flex items-center justify-between gap-3">
        <div>
          <p className="text-[11px] uppercase tracking-[0.2em] text-[#a58d73]">
            {entry.strongsId}
            {firstOccurrenceLabel ? (
              <span className="ml-2 tracking-normal text-[#b06b36]">{firstOccurrenceLabel}</span>
            ) : null}
          </p>
          <h4 className="mt-2 text-sm font-semibold text-[#241d17]">{entry.word || detail?.word}</h4>
        </div>
        <div className="flex flex-col items-end gap-1">
          {entry.transliteration ? (
            <span className="rounded-full bg-white px-2.5 py-1 text-xs font-medium text-[#6a5a4a]">
              {entry.transliteration}
            </span>
          ) : null}
          <span className="text-[11px] font-medium uppercase tracking-[0.12em] text-[#b06b36]">
            {LANGUAGE_LABELS[entry.language]}
          </span>
        </div>
      </div>

      <div className="mt-3 rounded-[16px] bg-white/80 px-3 py-3">
        <div className="flex items-center justify-between gap-2">
          <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#b06b36]">{meaning.label}</p>
          <span
            className={`rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.14em] ${confidence.className}`}
            title="Whether this lexicon sense agrees with how the word is glossed in this passage"
          >
            {confidence.label}
          </span>
        </div>
        <p className="mt-1 text-sm leading-6 text-[#3e352c]">{meaning.headline}</p>
      </div>

      {meaning.senses.length > 0 ? (
        <ul className="mt-3 space-y-1.5 rounded-[14px] bg-white/80 px-3 py-3 text-sm leading-6 text-[#4a3d30]">
          {meaning.senses.map((sense) => (
            <li key={`${entry.strongsId}-${sense}`} className="flex gap-2">
              <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-[#db6700]" />
              <span>{sense}</span>
            </li>
          ))}
        </ul>
      ) : null}

      {meaning.notes.length > 0 ? (
        <details className="mt-3 rounded-[14px] border border-black/8 bg-white/70 px-3 py-2">
          <summary className="cursor-pointer text-[11px] font-semibold uppercase tracking-[0.16em] text-[#7b6d5c]">
            Notes ({meaning.notes.length})
          </summary>
          <ul className="mt-2 space-y-2 text-sm leading-6 text-[#4a3d30]">
            {meaning.notes.map((note) => (
              <li key={`${entry.strongsId}-note-${note}`}>{note}</li>
            ))}
          </ul>
        </details>
      ) : null}

      {passageTokens.length > 0 ? (
        <Panel title="In this passage">
          <ul className="mt-2 space-y-2">
            {passageTokens.map((token) => (
              <OccurrenceRow key={`${token.verseId}-${token.wordOrder}`} occurrence={token} />
            ))}
          </ul>
        </Panel>
      ) : null}

      <Panel title="Elsewhere in the corpus">
        {detailState?.loading ? (
          <LoadingRegion label={`Loading corpus occurrences of ${entry.word || entry.strongsId}`}>
            <div className="mt-2 space-y-2">
              {Array.from({ length: 3 }, (_, index) => (
                <div key={index} className="rounded-[10px] bg-[#fffaf4] px-2.5 py-2">
                  <Skeleton className="h-2.5 w-20" />
                  <Skeleton className="mt-1.5 h-2.5 w-4/5" />
                </div>
              ))}
            </div>
          </LoadingRegion>
        ) : detailState?.error ? (
          <p className="mt-2 text-xs text-[#a53e1f]">{detailState.error}</p>
        ) : occurrences.length > 0 ? (
          <>
            <ul className="mt-2 space-y-2">
              {occurrences.slice(0, MAX_SHOWN_OCCURRENCES).map((occurrence) => (
                <OccurrenceRow
                  key={`${occurrence.verseId}-${occurrence.wordOrder}`}
                  occurrence={occurrence}
                />
              ))}
            </ul>
            {occurrences.length > MAX_SHOWN_OCCURRENCES ? (
              <p className="mt-2 text-[11px] text-[#8f8171]">
                Showing {MAX_SHOWN_OCCURRENCES} of {occurrences.length} occurrences.
              </p>
            ) : null}
          </>
        ) : (
          <p className="mt-2 text-xs text-[#7f7367]">No occurrence examples available yet.</p>
        )}
      </Panel>

      {definitionSource ? (
        <details className="mt-3 rounded-[14px] border border-black/8 bg-white/60 px-3 py-2 text-xs text-[#6f6458]">
          <summary className="cursor-pointer font-medium text-[#7a6d5f]">Show raw lexical entry</summary>
          <p className="mt-2 whitespace-pre-wrap leading-5 text-[#5f554b]">{definitionSource}</p>
        </details>
      ) : null}
    </ContextCard>
  );
}

function LexiconTabComponent({
  entries,
  analysis,
  verses,
  lexiconDetails,
}: {
  entries: NormalizedLexiconEntry[];
  analysis: NormalizedAnalysisToken[];
  verses: NormalizedVerse[];
  lexiconDetails: LexiconDetailsState;
}) {
  const verseOrder = useMemo(() => buildVerseOrderIndex(verses), [verses]);

  // One pass over the passage tokens instead of a scan per entry.
  const tokensByStrongsId = useMemo(() => {
    const grouped = new Map<string, NormalizedAnalysisToken[]>();

    for (const token of analysis) {
      if (!token.strongsId) {
        continue;
      }

      const existing = grouped.get(token.strongsId);

      if (existing) {
        existing.push(token);
        continue;
      }

      grouped.set(token.strongsId, [token]);
    }

    return grouped;
  }, [analysis]);

  if (entries.length === 0) {
    return (
      <EmptyContextCard
        title="No lexicon entries"
        description="This verse does not currently have linked original-language words in the dataset."
      />
    );
  }

  return (
    <div className="space-y-3">
      {entries.map((entry) => (
        <LexiconEntryCard
          key={entry.strongsId}
          entry={entry}
          passageTokens={tokensByStrongsId.get(entry.strongsId) ?? []}
          detailState={lexiconDetails[entry.strongsId]}
          verseOrder={verseOrder}
          showFirstOccurrence={verses.length > 1}
        />
      ))}
    </div>
  );
}

export const LexiconTab = memo(LexiconTabComponent);
