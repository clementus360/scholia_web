import { parseOsisReference } from "@/lib/reference";
import type {
  ApiMeta,
  ContextCounts,
  GeoPoint,
  MappableLocation,
  NormalizedAnalysisToken,
  NormalizedCrossReference,
  NormalizedEvent,
  NormalizedGroup,
  NormalizedLexiconEntry,
  NormalizedLocation,
  NormalizedPerson,
  NormalizedVerse,
  NormalizedVerseContext,
  ScriptLanguage,
} from "@/lib/types";

/**
 * The verse context payload is assembled server side by joining several
 * datasets, so any individual field can arrive missing, null, or with a
 * different key than the schema promises. Everything below treats the payload
 * as `unknown` and coerces it into shapes the UI can render without guarding
 * at every use site.
 */

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function asString(value: unknown): string {
  if (typeof value === "string") {
    return value.trim();
  }

  if (typeof value === "number" && Number.isFinite(value)) {
    return String(value);
  }

  return "";
}

export function asNumber(value: unknown): number {
  if (typeof value === "number" && Number.isFinite(value)) {
    return value;
  }

  if (typeof value === "string" && value.trim()) {
    const parsed = Number(value);

    return Number.isFinite(parsed) ? parsed : 0;
  }

  return 0;
}

/**
 * Like `asNumber` but preserves the difference between "absent" and "zero".
 * Birth years, death years and event sort keys all use 0 as a null sentinel
 * upstream, which would otherwise render as a real value.
 */
export function asOptionalNumber(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) {
    return value;
  }

  if (typeof value === "string" && value.trim()) {
    const parsed = Number(value);

    return Number.isFinite(parsed) ? parsed : null;
  }

  return null;
}

function asArray(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

/**
 * Reads the first key that carries a usable value. The API has already shipped
 * at least one field under two spellings (`english_gloss` / `english_glossary`),
 * so aliasing is treated as expected rather than exceptional.
 */
function pick(record: Record<string, unknown>, ...keys: string[]): unknown {
  for (const key of keys) {
    const value = record[key];

    if (value !== undefined && value !== null && value !== "") {
      return value;
    }
  }

  return undefined;
}

/**
 * Keeps the first occurrence of each key and folds later duplicates into it.
 * Range contexts repeat entities once per verse they are linked from, and the
 * repeats are not always equally populated - one copy may carry an image while
 * another carries only a name.
 */
function dedupeBy<T>(
  items: T[],
  keyOf: (item: T) => string,
  merge?: (existing: T, duplicate: T) => T,
): T[] {
  const order: string[] = [];
  const byKey = new Map<string, T>();

  for (const item of items) {
    const key = keyOf(item);
    const existing = byKey.get(key);

    if (!existing) {
      order.push(key);
      byKey.set(key, item);
      continue;
    }

    if (merge) {
      byKey.set(key, merge(existing, item));
    }
  }

  return order.map((key) => byKey.get(key) as T);
}

/** Prefers whichever side actually has content, without clobbering with "". */
function preferFilled(existing: string, duplicate: string): string {
  return existing || duplicate;
}

// ---------------------------------------------------------------------------
// Geography
// ---------------------------------------------------------------------------

const MAX_LATITUDE = 90;
const MAX_LONGITUDE = 180;

/**
 * Validates a coordinate pair before it is handed to a map. Out-of-range
 * values and the (0, 0) "null island" sentinel are both treated as missing:
 * no biblical site sits in the Atlantic off the coast of Ghana, so a 0/0 pair
 * is a placeholder rather than data.
 */
export function toGeoPoint(latitude: unknown, longitude: unknown): GeoPoint | null {
  const lat = asOptionalNumber(latitude);
  const lng = asOptionalNumber(longitude);

  if (lat === null || lng === null) {
    return null;
  }

  if (Math.abs(lat) > MAX_LATITUDE || Math.abs(lng) > MAX_LONGITUDE) {
    return null;
  }

  if (lat === 0 && lng === 0) {
    return null;
  }

  return { latitude: lat, longitude: lng };
}

function normalizeLocation(value: unknown, index: number): NormalizedLocation | null {
  if (!isRecord(value)) {
    return null;
  }

  const name = asString(pick(value, "name", "location_name"));
  const id = asString(pick(value, "id", "location_id")) || `location-${index}`;

  if (!name) {
    return null;
  }

  return {
    id,
    name,
    modernName: asString(pick(value, "modern_name", "modernName")),
    featureType: asString(pick(value, "feature_type", "featureType")),
    geometryType: asString(pick(value, "geometry_type", "geometryType")),
    point: toGeoPoint(pick(value, "latitude", "lat"), pick(value, "longitude", "lon", "lng")),
    imageUrl: asString(pick(value, "image_url", "imageUrl")),
    imageAuthor: asString(pick(value, "image_author", "imageAuthor")),
    creditUrl: asString(pick(value, "credit_url", "creditUrl")),
    sourceInfo: asString(pick(value, "source_info", "sourceInfo")),
  };
}

function mergeLocation(existing: NormalizedLocation, duplicate: NormalizedLocation): NormalizedLocation {
  return {
    ...existing,
    modernName: preferFilled(existing.modernName, duplicate.modernName),
    featureType: preferFilled(existing.featureType, duplicate.featureType),
    geometryType: preferFilled(existing.geometryType, duplicate.geometryType),
    point: existing.point ?? duplicate.point,
    imageUrl: preferFilled(existing.imageUrl, duplicate.imageUrl),
    imageAuthor: preferFilled(existing.imageAuthor, duplicate.imageAuthor),
    creditUrl: preferFilled(existing.creditUrl, duplicate.creditUrl),
    sourceInfo: preferFilled(existing.sourceInfo, duplicate.sourceInfo),
  };
}

// ---------------------------------------------------------------------------
// People, groups, events
// ---------------------------------------------------------------------------

function normalizePerson(value: unknown, index: number): NormalizedPerson | null {
  if (!isRecord(value)) {
    return null;
  }

  const name = asString(pick(value, "name", "person_name"));
  const id = asString(pick(value, "id", "person_id")) || `person-${index}`;

  if (!name) {
    return null;
  }

  return {
    id,
    name,
    lookupName: asString(pick(value, "lookup_name", "lookupName")),
    gender: asString(value.gender),
    birthYear: asOptionalNumber(pick(value, "birth_year", "birthYear")),
    deathYear: asOptionalNumber(pick(value, "death_year", "deathYear")),
    dictionaryText: asString(pick(value, "dictionary_text", "dictionaryText")),
    slug: asString(value.slug),
  };
}

function mergePerson(existing: NormalizedPerson, duplicate: NormalizedPerson): NormalizedPerson {
  return {
    ...existing,
    lookupName: preferFilled(existing.lookupName, duplicate.lookupName),
    gender: preferFilled(existing.gender, duplicate.gender),
    birthYear: existing.birthYear ?? duplicate.birthYear,
    deathYear: existing.deathYear ?? duplicate.deathYear,
    dictionaryText: preferFilled(existing.dictionaryText, duplicate.dictionaryText),
    slug: preferFilled(existing.slug, duplicate.slug),
  };
}

function normalizeGroup(value: unknown, index: number): NormalizedGroup | null {
  if (!isRecord(value)) {
    return null;
  }

  const name = asString(pick(value, "name", "group_name"));

  if (!name) {
    return null;
  }

  return {
    id: asString(pick(value, "id", "group_id")) || `group-${index}`,
    name,
  };
}

function normalizeEvent(value: unknown, index: number): NormalizedEvent | null {
  if (!isRecord(value)) {
    return null;
  }

  const title = asString(pick(value, "title", "name", "event_title"));

  if (!title) {
    return null;
  }

  return {
    id: asString(pick(value, "id", "event_id")) || `event-${index}`,
    title,
    startDate: asString(pick(value, "start_date", "startDate")),
    duration: asString(value.duration),
    sortKey: asOptionalNumber(pick(value, "sort_key", "sortKey")),
  };
}

/**
 * `sort_key` is the dataset's own chronological ordering, so it wins whenever
 * it is present. Events without one fall to the end in title order rather than
 * being interleaved on a key they do not have.
 */
function compareEvents(left: NormalizedEvent, right: NormalizedEvent): number {
  if (left.sortKey !== null && right.sortKey !== null && left.sortKey !== right.sortKey) {
    return left.sortKey - right.sortKey;
  }

  if (left.sortKey !== null && right.sortKey === null) {
    return -1;
  }

  if (left.sortKey === null && right.sortKey !== null) {
    return 1;
  }

  return left.title.localeCompare(right.title);
}

// ---------------------------------------------------------------------------
// Lexicon
// ---------------------------------------------------------------------------

function resolveScriptLanguage(strongsId: string): ScriptLanguage {
  const initial = strongsId.trim().charAt(0).toUpperCase();

  if (initial === "G") {
    return "greek";
  }

  if (initial === "H") {
    return "hebrew";
  }

  return "unknown";
}

function normalizeLexiconEntry(value: unknown, index: number): NormalizedLexiconEntry | null {
  if (!isRecord(value)) {
    return null;
  }

  const strongsId = asString(pick(value, "strongs_id", "strongsId", "strongs"));

  if (!strongsId) {
    return null;
  }

  return {
    strongsId,
    word: asString(value.word),
    transliteration: asString(value.transliteration),
    definition: asString(value.definition),
    language: resolveScriptLanguage(strongsId),
    order: index,
    // Resolved by `orderLexiconByText` once the analysis tokens are known.
    firstTokenIndex: null,
  };
}

function mergeLexiconEntry(
  existing: NormalizedLexiconEntry,
  duplicate: NormalizedLexiconEntry,
): NormalizedLexiconEntry {
  return {
    ...existing,
    word: preferFilled(existing.word, duplicate.word),
    transliteration: preferFilled(existing.transliteration, duplicate.transliteration),
    definition: preferFilled(existing.definition, duplicate.definition),
  };
}

// ---------------------------------------------------------------------------
// Token analysis
// ---------------------------------------------------------------------------

export function normalizeAnalysisToken(
  value: unknown,
  fallbackVerseId: string,
): NormalizedAnalysisToken | null {
  if (!isRecord(value)) {
    return null;
  }

  const surfaceWord = asString(pick(value, "surface_word", "surfaceWord"));

  if (!surfaceWord) {
    return null;
  }

  const morphology = isRecord(value.morphology) ? value.morphology : {};

  return {
    verseId: asString(pick(value, "verse_id", "verseId")) || fallbackVerseId,
    wordOrder: asNumber(pick(value, "word_order", "wordOrder")),
    surfaceWord,
    // The API has shipped this field under two spellings.
    englishGloss: asString(pick(value, "english_gloss", "english_glossary", "englishGloss")),
    strongsId: asString(pick(value, "strongs_id", "strongsId")),
    morphCode: asString(pick(value, "morph_code", "morphCode")),
    manuscriptType: asString(pick(value, "manuscript_type", "manuscriptType")),
    morphologyShortDef: asString(pick(morphology, "short_def", "shortDef")),
    morphologyLongExp: asString(pick(morphology, "long_exp", "longExp")),
  };
}

/**
 * Canonical order for two OSIS verse ids.
 *
 * A plain string compare is wrong here: "JHN.3.10" sorts before "JHN.3.9"
 * because it compares "1" against "9" character by character. Ids are parsed
 * into book, chapter and verse numbers instead, and a string compare is only
 * the last resort for ids that do not parse.
 */
export function compareVerseIds(left: string, right: string): number {
  if (left === right) {
    return 0;
  }

  const leftRef = parseOsisReference(left);
  const rightRef = parseOsisReference(right);

  if (leftRef && rightRef) {
    if (leftRef.bookOrder !== rightRef.bookOrder) {
      return leftRef.bookOrder - rightRef.bookOrder;
    }

    if (leftRef.chapter !== rightRef.chapter) {
      return leftRef.chapter - rightRef.chapter;
    }

    return leftRef.verse - rightRef.verse;
  }

  // Ids that parse are sortable, so they lead; the rest keep a stable order.
  if (leftRef) {
    return -1;
  }

  if (rightRef) {
    return 1;
  }

  return left.localeCompare(right);
}

export function compareTokens(left: NormalizedAnalysisToken, right: NormalizedAnalysisToken): number {
  const byVerse = compareVerseIds(left.verseId, right.verseId);

  if (byVerse !== 0) {
    return byVerse;
  }

  return left.wordOrder - right.wordOrder;
}

/**
 * Orders lexicon entries by where each word first appears in the passage, so
 * the list can be read alongside the text instead of in whatever order the API
 * happened to return them.
 *
 * `analysis` must already be sorted into reading order. Words with no token in
 * the analysis cannot be placed against the text, so they keep their original
 * relative order and follow everything that can.
 */
function orderLexiconByText(
  entries: NormalizedLexiconEntry[],
  analysis: NormalizedAnalysisToken[],
): NormalizedLexiconEntry[] {
  const firstAppearance = new Map<string, number>();

  analysis.forEach((token, index) => {
    if (token.strongsId && !firstAppearance.has(token.strongsId)) {
      firstAppearance.set(token.strongsId, index);
    }
  });

  return entries
    .map((entry) => ({
      ...entry,
      firstTokenIndex: firstAppearance.get(entry.strongsId) ?? null,
    }))
    .sort((left, right) => {
      if (left.firstTokenIndex === null || right.firstTokenIndex === null) {
        if (left.firstTokenIndex === right.firstTokenIndex) {
          return left.order - right.order;
        }

        return left.firstTokenIndex === null ? 1 : -1;
      }

      if (left.firstTokenIndex !== right.firstTokenIndex) {
        return left.firstTokenIndex - right.firstTokenIndex;
      }

      return left.order - right.order;
    });
}

// ---------------------------------------------------------------------------
// Cross references
// ---------------------------------------------------------------------------

function normalizeCrossReference(value: unknown): NormalizedCrossReference | null {
  const raw = asString(isRecord(value) ? pick(value, "osis_id", "osisId", "reference", "ref") : value);

  if (!raw) {
    return null;
  }

  const parsed = parseOsisReference(raw);

  if (!parsed) {
    // Keep unparseable references visible rather than silently dropping data
    // the dataset does have; they simply sort last.
    return {
      osisId: raw,
      label: raw,
      book: "",
      bookName: "",
      bookOrder: Number.MAX_SAFE_INTEGER,
      chapter: Number.MAX_SAFE_INTEGER,
      verse: Number.MAX_SAFE_INTEGER,
      isResolved: false,
    };
  }

  return {
    osisId: parsed.osisId,
    label: parsed.label,
    book: parsed.book,
    bookName: parsed.bookName,
    bookOrder: parsed.bookOrder,
    chapter: parsed.chapter,
    verse: parsed.verse,
    isResolved: true,
  };
}

function compareCrossReferences(
  left: NormalizedCrossReference,
  right: NormalizedCrossReference,
): number {
  if (left.bookOrder !== right.bookOrder) {
    return left.bookOrder - right.bookOrder;
  }

  if (left.chapter !== right.chapter) {
    return left.chapter - right.chapter;
  }

  if (left.verse !== right.verse) {
    return left.verse - right.verse;
  }

  return left.osisId.localeCompare(right.osisId);
}

// ---------------------------------------------------------------------------
// Verses
// ---------------------------------------------------------------------------

function normalizeVerse(value: unknown, index: number): NormalizedVerse | null {
  if (!isRecord(value)) {
    return null;
  }

  const text = asString(value.text);
  const id = asString(pick(value, "id", "verse_id", "osis_id")) || `verse-${index}`;

  if (!text) {
    return null;
  }

  return {
    id,
    translation: asString(value.translation),
    book: asString(value.book),
    chapter: asNumber(value.chapter),
    verse: asNumber(value.verse),
    text,
  };
}

// ---------------------------------------------------------------------------
// Entry point
// ---------------------------------------------------------------------------

function normalizeCounts(meta: ApiMeta | undefined): ContextCounts {
  return {
    verses: asOptionalNumber(meta?.verses_count),
    entities: asOptionalNumber(meta?.entities_count),
    notes: asOptionalNumber(meta?.notes_count),
    crossReferences: asOptionalNumber(meta?.cross_references_count),
    people: asOptionalNumber(meta?.people_count),
    groups: asOptionalNumber(meta?.groups_count),
  };
}

/**
 * Turns a raw `/verse/{id}/context` payload into the single shape the UI
 * renders. Single-verse and range responses differ only in whether they carry
 * `verse` or `verses`, so both collapse onto a verse list here and the rest of
 * the app stops having to branch on it.
 */
export function normalizeVerseContext(
  value: unknown,
  requestedOsisId: string,
  meta?: ApiMeta,
): NormalizedVerseContext {
  const record = isRecord(value) ? value : {};

  const listedVerses = asArray(record.verses)
    .map((verse, index) => normalizeVerse(verse, index))
    .filter((verse): verse is NormalizedVerse => verse !== null);

  const singleVerse = normalizeVerse(record.verse, 0);
  const verses = listedVerses.length > 0 ? listedVerses : singleVerse ? [singleVerse] : [];

  const reference =
    asString(record.reference) ||
    parseOsisReference(requestedOsisId)?.label ||
    requestedOsisId;

  const locations = dedupeBy(
    asArray(record.locations)
      .map((item, index) => normalizeLocation(item, index))
      .filter((item): item is NormalizedLocation => item !== null),
    (location) => location.id,
    mergeLocation,
  );

  const people = dedupeBy(
    asArray(record.people)
      .map((item, index) => normalizePerson(item, index))
      .filter((item): item is NormalizedPerson => item !== null),
    (person) => person.id,
    mergePerson,
  );

  const groups = dedupeBy(
    asArray(record.groups)
      .map((item, index) => normalizeGroup(item, index))
      .filter((item): item is NormalizedGroup => item !== null),
    (group) => group.id,
  );

  const events = dedupeBy(
    asArray(record.events)
      .map((item, index) => normalizeEvent(item, index))
      .filter((item): item is NormalizedEvent => item !== null),
    (event) => event.id,
  ).sort(compareEvents);

  const lexiconEntries = dedupeBy(
    asArray(record.lexicon)
      .map((item, index) => normalizeLexiconEntry(item, index))
      .filter((item): item is NormalizedLexiconEntry => item !== null),
    (entry) => entry.strongsId,
    mergeLexiconEntry,
  );

  // `analysis_by_verse` is authoritative when present; the flat `analysis`
  // list is the single-verse form of the same data.
  const rawByVerse = isRecord(pick(record, "analysis_by_verse", "analysisByVerse"))
    ? (pick(record, "analysis_by_verse", "analysisByVerse") as Record<string, unknown>)
    : {};

  const analysisByVerse: Record<string, NormalizedAnalysisToken[]> = {};

  for (const [verseId, tokens] of Object.entries(rawByVerse)) {
    const normalizedTokens = asArray(tokens)
      .map((token) => normalizeAnalysisToken(token, verseId))
      .filter((token): token is NormalizedAnalysisToken => token !== null)
      .sort(compareTokens);

    if (normalizedTokens.length > 0) {
      analysisByVerse[verseId] = normalizedTokens;
    }
  }

  const flatAnalysis = asArray(record.analysis)
    .map((token) => normalizeAnalysisToken(token, verses[0]?.id ?? requestedOsisId))
    .filter((token): token is NormalizedAnalysisToken => token !== null)
    .sort(compareTokens);

  if (Object.keys(analysisByVerse).length === 0) {
    for (const token of flatAnalysis) {
      (analysisByVerse[token.verseId] ??= []).push(token);
    }
  }

  const analysis =
    flatAnalysis.length > 0
      ? flatAnalysis
      : Object.values(analysisByVerse).flat().sort(compareTokens);

  // Done here rather than in the tab so every consumer of a context payload
  // sees the same reading order.
  const lexicon = orderLexiconByText(lexiconEntries, analysis);

  const crossReferences = dedupeBy(
    asArray(pick(record, "cross_references", "crossReferences"))
      .map((item) => normalizeCrossReference(item))
      .filter((item): item is NormalizedCrossReference => item !== null),
    (reference) => reference.osisId,
  ).sort(compareCrossReferences);

  return {
    requestedOsisId,
    reference,
    verses,
    isRange: listedVerses.length > 1,
    locations,
    // Only places that survived coordinate validation can be mapped.
    mappableLocations: locations.filter((location): location is MappableLocation => location.point !== null),
    people,
    groups,
    events,
    lexicon,
    crossReferences,
    analysis,
    analysisByVerse,
    counts: normalizeCounts(meta),
  };
}
