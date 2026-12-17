"use client";

import { useEffect, useRef, useState } from "react";
import { detectReference } from "@/lib/reference";
import { fetchPassage, fetchTranslations, FALLBACK_TRANSLATIONS, quoteLabel } from "@/lib/bible";
import type { NormalizedVerse, Translation } from "@/lib/types";

export type QuoteSource = {
  /** What the quote is labelled with, e.g. "John 3:16 (KJV)". */
  label: string;
  osisId: string;
  verses: NormalizedVerse[];
};

/**
 * Look a passage up by reference and drop it into the note, without having to
 * write the reference into the text first. Opened from the "/" menu.
 */
export function PassageDialog({
  initialTranslation,
  onTranslationChange,
  onInsert,
  onClose,
}: {
  initialTranslation: string;
  onTranslationChange: (id: string) => void;
  onInsert: (source: QuoteSource) => void;
  onClose: () => void;
}) {
  const [query, setQuery] = useState("");
  const [translation, setTranslation] = useState(initialTranslation);
  const [translations, setTranslations] = useState<Translation[]>(FALLBACK_TRANSLATIONS);
  const [preview, setPreview] = useState<QuoteSource | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const reference = detectReference(query);

  useEffect(() => {
    inputRef.current?.focus();
    void fetchTranslations().then(setTranslations);
  }, []);

  useEffect(() => {
    if (!reference) {
      setPreview(null);
      setError(null);
      return;
    }

    let active = true;
    setLoading(true);
    setError(null);
    const timer = window.setTimeout(() => {
      fetchPassage(reference.osisId, translation)
        .then((passage) => {
          if (!active) return;
          setPreview({
            label: quoteLabel(reference.label, translation),
            osisId: reference.osisId,
            verses: passage.verses,
          });
        })
        .catch((caught: unknown) => {
          if (!active) return;
          setPreview(null);
          setError(caught instanceof Error ? caught.message : "That passage could not be found.");
        })
        .finally(() => active && setLoading(false));
    }, 250);

    return () => {
      active = false;
      window.clearTimeout(timer);
    };
    // The reference's id is what matters, not the parse object's identity.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reference?.osisId, translation]);

  const submit = () => {
    if (preview) onInsert(preview);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/30 px-4 pt-[12vh]-[2px]"
      onMouseDown={(event) => event.target === event.currentTarget && onClose()}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Insert a Scripture passage"
        className="w-full max-w-lg rounded-3xl border border-line bg-surface p-5 shadow-pop"
      >
        <p className="text-xs font-medium text-ink-3">Scripture passage</p>
        <form
          className="mt-3 flex flex-col gap-3 sm:flex-row"
          onSubmit={(event) => {
            event.preventDefault();
            submit();
          }}
        >
          <input
            ref={inputRef}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={(event) => event.key === "Escape" && onClose()}
            placeholder="e.g. Romans 8:28-30"
            aria-label="Reference"
            className="min-w-0 flex-1 rounded-xl border border-line-strong px-3 py-2.5 text-sm outline-none focus:border-ink"
          />
          <select
            value={translation}
            onChange={(event) => {
              setTranslation(event.target.value);
              onTranslationChange(event.target.value);
            }}
            aria-label="Translation"
            className="rounded-xl border border-line-strong bg-surface px-3 py-2.5 text-sm outline-none focus:border-ink"
          >
            {translations.map((item) => (
              <option key={item.id} value={item.id}>
                {item.id} · {item.name}
              </option>
            ))}
          </select>
        </form>

        <div className="mt-4 min-h-24 rounded-2xl bg-rubric-soft px-4 py-3 text-[15px] leading-7 text-ink">
          {!query.trim() ? (
            <p className="text-sm text-ink-3">Type a reference: a verse (John 3:16) or a range (Psalm 23:1-6).</p>
          ) : !reference ? (
            <p className="text-sm text-ink-3">Keep typing - book, chapter and verse, such as Mark 1:15.</p>
          ) : loading && !preview ? (
            <p className="text-sm text-ink-3">Looking up {reference.label}…</p>
          ) : error ? (
            <p className="text-sm text-danger">{error}</p>
          ) : preview ? (
            <>
              <p className="mb-1 text-xs font-semibold text-ink">{preview.label}</p>
              <p className="max-h-60 overflow-y-auto">
                {preview.verses.map((verse) => (
                  <span key={verse.id}>
                    {preview.verses.length > 1 ? <sup className="mr-0.5 text-[10px] text-ink">{verse.verse}</sup> : null}
                    {verse.text}{" "}
                  </span>
                ))}
              </p>
            </>
          ) : null}
        </div>

        <div className="mt-4 flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded-full border border-line bg-surface px-4 py-2 text-sm font-medium text-ink-2 hover:bg-sunken"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={submit}
            disabled={!preview}
            className="rounded-full bg-rubric px-4 py-2 text-sm font-medium text-on-fill hover:bg-rubric-2 disabled:cursor-not-allowed disabled:bg-rubric/40"
          >
            Insert quote
          </button>
        </div>
      </div>
    </div>
  );
}
