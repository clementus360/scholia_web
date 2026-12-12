/**
 * Scripture text in the translation the reader prefers.
 *
 * The study context (lexicon, people, places...) is keyed on the Berean
 * Standard Bible, so the context endpoint always answers in the BSB. Only the
 * words shown and quoted change with the translation, and those come from the
 * plain verse and chapter endpoints.
 */
import { apiFetch } from "@/lib/api";
import { asNumber, asString, isRecord, normalizeVerseTags } from "@/lib/context-normalize";
import { getBookName } from "@/lib/reference";
import type { ChapterText, NormalizedVerse, Passage, Translation } from "@/lib/types";

export const DEFAULT_TRANSLATION = "BSB";

/** Shown until the API answers, and if it never does. */
export const FALLBACK_TRANSLATIONS: Translation[] = [
  { id: "BSB", name: "Berean Standard Bible", language: "en", license: "Public domain" },
];

const TRANSLATION_KEY = "scholia:translation";

export function readPreferredTranslation(): string {
  if (typeof window === "undefined") return DEFAULT_TRANSLATION;
  try {
    return window.localStorage.getItem(TRANSLATION_KEY) || DEFAULT_TRANSLATION;
  } catch {
    return DEFAULT_TRANSLATION;
  }
}

export function writePreferredTranslation(id: string): void {
  try {
    window.localStorage.setItem(TRANSLATION_KEY, id);
  } catch {
    // Private mode or a full quota: the choice simply does not stick.
  }
}

let translationsPromise: Promise<Translation[]> | null = null;

/** Cached for the session: the list only changes when the corpus is rebuilt. */
export function fetchTranslations(): Promise<Translation[]> {
  if (!translationsPromise) {
    translationsPromise = apiFetch<unknown>("/translations", {}, "none")
      .then((response) => {
        const list = Array.isArray(response.data) ? response.data : [];
        const parsed = list
          .filter(isRecord)
          .map((item) => ({
            id: asString(item.id),
            name: asString(item.name),
            language: asString(item.language) || "en",
            license: asString(item.license),
          }))
          .filter((item) => item.id);
        return parsed.length > 0 ? parsed : FALLBACK_TRANSLATIONS;
      })
      .catch(() => {
        // An older API without the endpoint: offer the BSB alone, and let a
        // later call try again.
        translationsPromise = null;
        return FALLBACK_TRANSLATIONS;
      });
  }
  return translationsPromise;
}

function toVerse(value: unknown, translation: string): NormalizedVerse | null {
  if (!isRecord(value)) return null;
  const text = asString(value.text).trim();
  if (!text) return null;
  return {
    id: asString(value.id) || asString(value.osis_id),
    translation: asString(value.translation) || translation,
    book: asString(value.book),
    chapter: asNumber(value.chapter),
    verse: asNumber(value.verse),
    text,
    tags: normalizeVerseTags(value.tags, text),
  };
}

function versesFrom(data: unknown, translation: string): NormalizedVerse[] {
  if (Array.isArray(data)) {
    return data.map((item) => toVerse(item, translation)).filter((v): v is NormalizedVerse => v !== null);
  }
  if (isRecord(data) && Array.isArray(data.verses)) {
    return versesFrom(data.verses, translation);
  }
  const single = toVerse(data, translation);
  return single ? [single] : [];
}

const passageCache = new Map<string, Promise<Passage>>();

/** A verse or range (`JHN.3.16`, `JHN.3.16-18`) in one translation. */
export function fetchPassage(osisId: string, translation: string = DEFAULT_TRANSLATION): Promise<Passage> {
  const key = `${translation}:${osisId}`;
  const cached = passageCache.get(key);
  if (cached) return cached;

  const query = translation === DEFAULT_TRANSLATION ? "" : `?translation=${encodeURIComponent(translation)}`;
  const request = apiFetch<unknown>(`/verse/${encodeURIComponent(osisId)}${query}`, {}, "none").then((response) => {
    const verses = versesFrom(response.data, translation);
    if (verses.length === 0) {
      throw new Error(`${osisId} is not available in the ${translation}.`);
    }
    const reference = isRecord(response.data) ? asString(response.data.reference) : "";
    return { reference, translation, verses };
  });

  request.catch(() => passageCache.delete(key));
  passageCache.set(key, request);
  return request;
}

/** A whole chapter, for the reader. `book` is an OSIS code such as `JHN`. */
export async function fetchChapter(
  book: string,
  chapter: number,
  translation: string = DEFAULT_TRANSLATION,
): Promise<ChapterText> {
  const query = translation === DEFAULT_TRANSLATION ? "" : `?translation=${encodeURIComponent(translation)}`;
  const response = await apiFetch<unknown>(
    `/chapter/${encodeURIComponent(book)}/${chapter}${query}`,
    {},
    "none",
  );
  const data = response.data;
  const verses = versesFrom(data, translation);
  const meta = response.meta as Record<string, unknown> | undefined;
  const chapterCount = meta && typeof meta.chapter_count === "number" ? meta.chapter_count : null;

  return {
    reference: (isRecord(data) && asString(data.reference)) || `${getBookName(book) ?? book} ${chapter}`,
    translation,
    book,
    chapter,
    chapterCount,
    verses,
  };
}

/**
 * Chapters per book, for the reader's chapter picker. Protestant canon in
 * the BSB's versification, which is what the corpus carries.
 */
export const CHAPTER_COUNTS: Record<string, number> = {
  GEN: 50, EXO: 40, LEV: 27, NUM: 36, DEU: 34, JOS: 24, JDG: 21, RUT: 4, "1SA": 31, "2SA": 24,
  "1KI": 22, "2KI": 25, "1CH": 29, "2CH": 36, EZR: 10, NEH: 13, EST: 10, JOB: 42, PSA: 150,
  PRO: 31, ECC: 12, SNG: 8, ISA: 66, JER: 52, LAM: 5, EZK: 48, DAN: 12, HOS: 14, JOL: 3,
  AMO: 9, OBA: 1, JON: 4, MIC: 7, NAM: 3, HAB: 3, ZEP: 3, HAG: 2, ZEC: 14, MAL: 4,
  MAT: 28, MRK: 16, LUK: 24, JHN: 21, ACT: 28, ROM: 16, "1CO": 16, "2CO": 13, GAL: 6,
  EPH: 6, PHP: 4, COL: 4, "1TH": 5, "2TH": 3, "1TI": 6, "2TI": 4, TIT: 3, PHM: 1, HEB: 13,
  JAS: 5, "1PE": 5, "2PE": 3, "1JN": 5, "2JN": 1, "3JN": 1, JUD: 1, REV: 22,
};

export const BOOK_CODES = Object.keys(CHAPTER_COUNTS);

/** The label a quote carries: the reference, plus the translation unless it is the BSB. */
export function quoteLabel(reference: string, translation: string): string {
  return translation && translation !== DEFAULT_TRANSLATION ? `${reference} (${translation})` : reference;
}
