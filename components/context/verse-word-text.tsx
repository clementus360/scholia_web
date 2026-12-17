"use client";

import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { segmentVerseByTags, segmentVerseByTokens } from "@/lib/gloss-alignment";
import { buildLexiconMeaning, collectUsageGlosses } from "@/lib/lexicon-meaning";
import type {
  LexiconDetailsState,
  NormalizedAnalysisToken,
  NormalizedLexiconEntry,
  NormalizedVerse,
} from "@/lib/types";
import { Skeleton } from "@/components/skeleton";
import { DEFAULT_TRANSLATION } from "@/lib/bible";

const CARD_WIDTH = 320;
const VIEWPORT_MARGIN = 12;
const OPEN_DELAY_MS = 120;
const CLOSE_DELAY_MS = 160;
const MAX_SENSES = 3;

type ActiveWord = {
  token: NormalizedAnalysisToken;
  anchor: HTMLElement;
  /** Opened by click or tap: stays until dismissed rather than on pointer leave. */
  pinned: boolean;
};

function tokenKey(token: NormalizedAnalysisToken): string {
  return `${token.verseId}-${token.wordOrder}`;
}

/**
 * The verse text in the context rail, with every word that maps to an original
 * Greek or Hebrew word made hoverable. Hovering (or focusing, or tapping) a word
 * opens a card with its lexicon meaning, so a reader does not have to hunt for
 * it in the Lexicon tab's list.
 */
function InteractiveVerseLinesComponent({
  verses,
  analysis,
  lexicon,
  lexiconDetails,
  onOpenEntry,
}: {
  verses: NormalizedVerse[];
  analysis: NormalizedAnalysisToken[];
  lexicon: NormalizedLexiconEntry[];
  lexiconDetails: LexiconDetailsState;
  onOpenEntry: (strongsId: string) => void;
}) {
  const [active, setActive] = useState<ActiveWord | null>(null);
  const openTimer = useRef<number | null>(null);
  const closeTimer = useRef<number | null>(null);

  const entriesById = useMemo(() => new Map(lexicon.map((entry) => [entry.strongsId, entry])), [lexicon]);

  const tokensByStrongsId = useMemo(() => {
    const grouped = new Map<string, NormalizedAnalysisToken[]>();

    for (const token of analysis) {
      if (!token.strongsId) continue;
      const existing = grouped.get(token.strongsId);
      if (existing) existing.push(token);
      else grouped.set(token.strongsId, [token]);
    }

    return grouped;
  }, [analysis]);

  const segmentsByVerse = useMemo(() => {
    const tokensByVerse = new Map<string, NormalizedAnalysisToken[]>();

    // Original-language order, which is what the alignment claims in.
    const ordered = analysis.slice().sort((left, right) => left.wordOrder - right.wordOrder);

    for (const token of ordered) {
      // Only words the lexicon can say something about are worth a hover.
      if (!token.strongsId || !entriesById.has(token.strongsId)) continue;
      const existing = tokensByVerse.get(token.verseId);
      if (existing) existing.push(token);
      else tokensByVerse.set(token.verseId, [token]);
    }

    // The analysis glosses are the BSB's English, so only BSB text can be
    // matched against them; other translations link through the tags the API
    // sends, and a verse without tags is plain text rather than a guess.
    return new Map(
      verses.map((verse) => {
        const tokens = tokensByVerse.get(verse.id) ?? [];
        const isBSB = !verse.translation || verse.translation === DEFAULT_TRANSLATION;
        return [
          verse.id,
          isBSB ? segmentVerseByTokens(verse.text, tokens) : segmentVerseByTags(verse.text, verse.tags ?? [], tokens),
        ];
      }),
    );
  }, [analysis, entriesById, verses]);

  const clearTimers = useCallback(() => {
    if (openTimer.current !== null) window.clearTimeout(openTimer.current);
    if (closeTimer.current !== null) window.clearTimeout(closeTimer.current);
    openTimer.current = null;
    closeTimer.current = null;
  }, []);

  useEffect(() => clearTimers, [clearTimers]);

  const scheduleClose = useCallback(() => {
    if (closeTimer.current !== null) window.clearTimeout(closeTimer.current);
    closeTimer.current = window.setTimeout(() => {
      setActive((current) => (current?.pinned ? current : null));
    }, CLOSE_DELAY_MS);
  }, []);

  const cancelClose = useCallback(() => {
    if (closeTimer.current !== null) window.clearTimeout(closeTimer.current);
    closeTimer.current = null;
  }, []);

  const handleEnter = (token: NormalizedAnalysisToken, anchor: HTMLElement) => {
    cancelClose();
    if (openTimer.current !== null) window.clearTimeout(openTimer.current);
    openTimer.current = window.setTimeout(() => {
      setActive((current) => (current?.pinned ? current : { token, anchor, pinned: false }));
    }, OPEN_DELAY_MS);
  };

  const handleLeave = () => {
    if (openTimer.current !== null) window.clearTimeout(openTimer.current);
    openTimer.current = null;
    scheduleClose();
  };

  const handleClick = (token: NormalizedAnalysisToken, anchor: HTMLElement) => {
    clearTimers();
    setActive((current) =>
      current?.pinned && tokenKey(current.token) === tokenKey(token) ? null : { token, anchor, pinned: true },
    );
  };

  const close = useCallback(() => {
    clearTimers();
    setActive(null);
  }, [clearTimers]);

  // The card is positioned against the viewport, so anything that moves the
  // word out from under it - scrolling the rail, resizing - dismisses it.
  useEffect(() => {
    if (!active) return;

    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") close();
    };
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Node;
      if (active.anchor.contains(target)) return;
      if ((target as Element).closest?.("[data-verse-word-card]")) return;
      close();
    };

    window.addEventListener("keydown", onKey);
    window.addEventListener("pointerdown", onPointerDown);
    window.addEventListener("scroll", close, true);
    window.addEventListener("resize", close);

    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("scroll", close, true);
      window.removeEventListener("resize", close);
    };
  }, [active, close]);

  const activeKey = active ? tokenKey(active.token) : null;

  return (
    <>
      <div className="space-y-3">
        {verses.map((verse) => (
          <p key={verse.id}>
            <span className="mr-2 align-top text-[0.72rem] font-semibold text-ink">{verse.verse}</span>
            {(segmentsByVerse.get(verse.id) ?? []).map((segment, index) => {
              const { token } = segment;

              if (!token) {
                return <span key={index}>{segment.text}</span>;
              }

              const isActive = activeKey === tokenKey(token);

              return (
                <button
                  key={index}
                  type="button"
                  aria-expanded={isActive}
                  aria-label={`${segment.text}: show meaning of ${entriesById.get(token.strongsId)?.word || token.surfaceWord}`}
                  onPointerEnter={(event) => {
                    if (event.pointerType === "mouse") handleEnter(token, event.currentTarget);
                  }}
                  onPointerLeave={(event) => {
                    if (event.pointerType === "mouse") handleLeave();
                  }}
                  onFocus={(event) => handleEnter(token, event.currentTarget)}
                  onBlur={handleLeave}
                  onClick={(event) => handleClick(token, event.currentTarget)}
                  className={`inline cursor-pointer rounded-md px-[1px] text-left underline decoration-dotted decoration-ink/45 underline-offset-[5px] transition-colors hover:bg-ink/12 hover:decoration-ink focus-visible:outline-2 focus-visible:outline-ink ${
                    isActive ? "bg-ink/15 decoration-ink" : ""
                  }`}
                >
                  {segment.text}
                </button>
              );
            })}
          </p>
        ))}
      </div>

      {active ? (
        <WordCard
          key={activeKey}
          anchor={active.anchor}
          token={active.token}
          entry={entriesById.get(active.token.strongsId) ?? null}
          passageTokens={tokensByStrongsId.get(active.token.strongsId) ?? []}
          detailState={lexiconDetails[active.token.strongsId]}
          onPointerEnter={cancelClose}
          onPointerLeave={() => {
            if (!active.pinned) scheduleClose();
          }}
          onOpenEntry={() => {
            const { strongsId } = active.token;
            close();
            onOpenEntry(strongsId);
          }}
        />
      ) : null}
    </>
  );
}

function WordCard({
  anchor,
  token,
  entry,
  passageTokens,
  detailState,
  onPointerEnter,
  onPointerLeave,
  onOpenEntry,
}: {
  anchor: HTMLElement;
  token: NormalizedAnalysisToken;
  entry: NormalizedLexiconEntry | null;
  passageTokens: NormalizedAnalysisToken[];
  detailState: LexiconDetailsState[string] | undefined;
  onPointerEnter: () => void;
  onPointerLeave: () => void;
  onOpenEntry: () => void;
}) {
  const cardRef = useRef<HTMLDivElement>(null);

  // Below the word by default, above it when the viewport runs out, and always
  // clamped inside the screen horizontally.
  useLayoutEffect(() => {
    const card = cardRef.current;
    if (!card) return;

    const rect = anchor.getBoundingClientRect();
    const height = card.offsetHeight;
    const width = Math.min(CARD_WIDTH, window.innerWidth - VIEWPORT_MARGIN * 2);
    const gap = 8;

    let top = rect.bottom + gap;
    if (top + height > window.innerHeight - VIEWPORT_MARGIN && rect.top - gap - height >= VIEWPORT_MARGIN) {
      top = rect.top - gap - height;
    }

    const left = Math.min(
      Math.max(rect.left + rect.width / 2 - width / 2, VIEWPORT_MARGIN),
      window.innerWidth - width - VIEWPORT_MARGIN,
    );

    // Written straight to the node: it is a measurement of the rendered card,
    // and going through state would render the card twice for nothing.
    card.style.top = `${top}px`;
    card.style.left = `${left}px`;
    card.style.visibility = "visible";
  }, [anchor, detailState?.loading]);

  const detail = detailState?.data;
  const definition = detail?.definition || entry?.definition || "";
  const briefGloss = detail?.gloss || entry?.gloss || "";

  const meaning = useMemo(() => {
    const usageGlosses = collectUsageGlosses([...passageTokens, ...(detail?.occurrences ?? [])]);
    return buildLexiconMeaning(definition, usageGlosses, briefGloss);
  }, [definition, briefGloss, detail?.occurrences, passageTokens]);

  const lemma = entry?.word || detail?.word || token.surfaceWord;
  const transliteration = entry?.transliteration || detail?.transliteration;
  const morphology = token.morphologyShortDef || token.morphCode;

  return createPortal(
    <div
      ref={cardRef}
      data-verse-word-card
      role="dialog"
      aria-label={`Meaning of ${lemma}`}
      onPointerEnter={onPointerEnter}
      onPointerLeave={onPointerLeave}
      style={{
        position: "fixed",
        top: -9999,
        left: -9999,
        width: `min(${CARD_WIDTH}px, calc(100vw - ${VIEWPORT_MARGIN * 2}px))`,
        visibility: "hidden",
      }}
      className="z-[60] rounded-2xl border border-line bg-paper p-4 text-left shadow-pop"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p dir="auto" className="text-xl font-semibold leading-tight text-ink">
            {lemma}
          </p>
          {transliteration ? <p className="mt-0.5 text-sm italic text-ink-2">{transliteration}</p> : null}
        </div>
        <span className="shrink-0 rounded-full bg-rubric-soft px-2 py-0.5 text-[11px] font-semibold tracking-wide text-ink">
          {token.strongsId}
        </span>
      </div>

      {token.englishGloss || morphology ? (
        <p className="mt-2 text-xs leading-5 text-ink-3">
          {token.surfaceWord ? (
            <span dir="auto" className="font-medium text-ink-2">
              {token.surfaceWord}
            </span>
          ) : null}
          {token.englishGloss ? ` — “${token.englishGloss}”` : ""}
          {morphology ? <span className="block text-ink-3">{morphology}</span> : null}
        </p>
      ) : null}

      <div className="mt-3 border-t border-line pt-3">
        <p className="text-xs font-semibold text-ink">{meaning.label}</p>
        {definition ? (
          <>
            <p className="mt-1 text-sm leading-6 text-ink">{meaning.headline}</p>
            {meaning.senses.length > 0 ? (
              <ul className="mt-2 space-y-1 text-[13px] leading-5 text-ink-2">
                {meaning.senses.slice(0, MAX_SENSES).map((sense) => (
                  <li key={sense} className="flex gap-2">
                    <span className="mt-[7px] h-1.5 w-1.5 shrink-0 rounded-full bg-ink" />
                    <span>{sense}</span>
                  </li>
                ))}
              </ul>
            ) : null}
          </>
        ) : detailState?.loading ? (
          <div className="mt-2 space-y-1.5">
            <Skeleton className="h-2.5 w-4/5" />
            <Skeleton className="h-2.5 w-3/5" />
          </div>
        ) : (
          <p className="mt-1 text-sm text-ink-3">No definition available.</p>
        )}
      </div>

      <button
        type="button"
        onClick={onOpenEntry}
        className="mt-3 text-xs font-semibold text-ink transition hover:text-ink"
      >
        Full entry in Lexicon →
      </button>
    </div>,
    document.body,
  );
}

export const InteractiveVerseLines = memo(InteractiveVerseLinesComponent);
