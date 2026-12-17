"use client";

import { useEffect, useRef, useState } from "react";
import { BOOK_CODES, CHAPTER_COUNTS, fetchChapter } from "@/lib/bible";
import { getBookName } from "@/lib/reference";
import type { ChapterText } from "@/lib/types";

/**
 * Read a whole chapter, then pick a verse to study or quote. Opened from the
 * study panel, starting at the chapter of the verse that is open there.
 */
export function ChapterReader({
  initialBook,
  initialChapter,
  highlightVerseId,
  translation,
  translationName,
  onSelectVerse,
  onClose,
}: {
  initialBook: string;
  initialChapter: number;
  highlightVerseId: string | null;
  translation: string;
  translationName: string;
  /** A verse (or range of verses) to open in the study panel. */
  onSelectVerse: (osisId: string) => void;
  onClose: () => void;
}) {
  const [book, setBook] = useState(initialBook);
  const [chapter, setChapter] = useState(initialChapter);
  // Keyed by what was asked for, so a stale answer never shows under a new heading.
  const [answer, setAnswer] = useState<{ key: string; data: ChapterText | null; error: string | null } | null>(null);
  // A click-and-shift-click range, as "first verse".
  const [rangeStart, setRangeStart] = useState<number | null>(null);
  const scrollerRef = useRef<HTMLDivElement>(null);

  const requestKey = `${translation}:${book}.${chapter}`;
  const result =
    answer?.key === requestKey
      ? { data: answer.data, error: answer.error, loading: false }
      : { data: null, error: null, loading: true };

  const chapterCount = CHAPTER_COUNTS[book] ?? result.data?.chapterCount ?? 1;
  const bookName = getBookName(book) ?? book;

  useEffect(() => {
    let active = true;
    const key = `${translation}:${book}.${chapter}`;
    fetchChapter(book, chapter, translation)
      .then((data) => active && setAnswer({ key, data, error: null }))
      .catch((error: unknown) =>
        active &&
        setAnswer({
          key,
          data: null,
          error: error instanceof Error ? error.message : "This chapter could not be loaded.",
        }),
      );
    return () => {
      active = false;
    };
  }, [book, chapter, translation]);

  const moveTo = (nextBook: string, nextChapter: number) => {
    setRangeStart(null);
    setBook(nextBook);
    setChapter(nextChapter);
  };

  // Bring the verse that was open into view once the chapter is on screen.
  useEffect(() => {
    if (!result.data || !highlightVerseId) return;
    const target = scrollerRef.current?.querySelector<HTMLElement>(`[data-verse="${CSS.escape(highlightVerseId)}"]`);
    target?.scrollIntoView({ block: "center" });
  }, [result.data, highlightVerseId]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => event.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const go = (delta: number) => {
    const next = chapter + delta;
    if (next >= 1 && next <= chapterCount) {
      moveTo(book, next);
      return;
    }
    const index = BOOK_CODES.indexOf(book);
    const neighbour = BOOK_CODES[index + delta];
    if (!neighbour) return;
    moveTo(neighbour, delta > 0 ? 1 : CHAPTER_COUNTS[neighbour]);
  };

  const pickVerse = (verse: number, extend: boolean) => {
    if (extend && rangeStart !== null && rangeStart !== verse) {
      const [from, to] = rangeStart < verse ? [rangeStart, verse] : [verse, rangeStart];
      onSelectVerse(`${book}.${chapter}.${from}-${to}`);
      return;
    }
    setRangeStart(verse);
    onSelectVerse(`${book}.${chapter}.${verse}`);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-stretch justify-center bg-black/30-[2px] sm:items-center sm:px-4 sm:py-6"
      onMouseDown={(event) => event.target === event.currentTarget && onClose()}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={`${bookName} ${chapter}`}
        className="flex h-full w-full max-w-2xl flex-col overflow-hidden bg-surface shadow-pop sm:h-[85vh] sm:rounded-3xl sm:border sm:border-line"
      >
        <div className="flex flex-wrap items-center gap-2 border-b border-line px-4 py-3">
          <select
            value={book}
            onChange={(event) => moveTo(event.target.value, 1)}
            aria-label="Book"
            className="rounded-lg border border-line-strong bg-surface px-2 py-1.5 text-sm outline-none focus:border-ink"
          >
            {BOOK_CODES.map((code) => (
              <option key={code} value={code}>
                {getBookName(code) ?? code}
              </option>
            ))}
          </select>
          <select
            value={chapter}
            onChange={(event) => moveTo(book, Number(event.target.value))}
            aria-label="Chapter"
            className="rounded-lg border border-line-strong bg-surface px-2 py-1.5 text-sm outline-none focus:border-ink"
          >
            {Array.from({ length: chapterCount }, (_, index) => (
              <option key={index + 1} value={index + 1}>
                {index + 1}
              </option>
            ))}
          </select>
          <span className="text-xs text-ink-3" title={translationName}>
            {translation}
          </span>
          <div className="ml-auto flex items-center gap-1">
            <button
              type="button"
              onClick={() => go(-1)}
              aria-label="Previous chapter"
              className="h-8 w-8 rounded-full border border-line bg-surface text-ink-3 hover:bg-sunken"
            >
              ‹
            </button>
            <button
              type="button"
              onClick={() => go(1)}
              aria-label="Next chapter"
              className="h-8 w-8 rounded-full border border-line bg-surface text-ink-3 hover:bg-sunken"
            >
              ›
            </button>
            <button
              type="button"
              onClick={onClose}
              className="ml-1 rounded-full bg-rubric px-3.5 py-1.5 text-xs font-medium text-on-fill hover:bg-rubric-2"
            >
              Done
            </button>
          </div>
        </div>

        <div ref={scrollerRef} className="min-h-0 flex-1 overflow-y-auto px-5 py-6 sm:px-8">
          <h2 className="text-2xl font-semibold tracking-tight text-ink">
            {bookName} {chapter}
          </h2>
          <p className="mt-1 text-xs text-ink-3">
            Tap a verse to study it. Shift-click a second verse to select a range.
          </p>

          {result.loading ? (
            <p className="mt-6 text-sm text-ink-3">Loading…</p>
          ) : result.error ? (
            <p className="mt-6 text-sm text-danger">{result.error}</p>
          ) : (
            <p className="mt-5 font-serif text-[1.08rem] leading-8 text-ink">
              {result.data?.verses.map((verse) => {
                const id = `${book}.${chapter}.${verse.verse}`;
                const active = id === highlightVerseId;
                return (
                  <button
                    key={verse.id || id}
                    type="button"
                    data-verse={id}
                    onClick={(event) => pickVerse(verse.verse, event.shiftKey)}
                    className={`inline rounded px-0.5 text-left transition hover:bg-paper ${active ? "bg-rubric-soft" : ""}`}
                  >
                    <sup className="mr-0.5 font-sans text-[10px] font-semibold text-ink">{verse.verse}</sup>
                    {verse.text}{" "}
                  </button>
                );
              })}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
