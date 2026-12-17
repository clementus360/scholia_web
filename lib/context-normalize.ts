import { alignTokensToTranslation } from "@/lib/gloss-alignment";
import { parseOsisReference } from "@/lib/reference";
import type {
  ChapterLocation,
  ApiMeta,
  ContextCounts,
  GeoPoint,
  MappableLocation,
  NormalizedAnalysisToken,
  NormalizedArticle,
  NormalizedBookSetting,
  NormalizedCrossReference,
  NormalizedEra,
  NormalizedEraBackground,
  NormalizedEvent,
  NormalizedEventRef,
  NormalizedEntityArticle,
  NormalizedEntityNeighbour,
  NormalizedEntitySuggestion,
  NormalizedExternalArticle,
  NormalizedGroup,
  NormalizedLexiconEntry,
  NormalizedLocation,
  NormalizedPerson,
  NormalizedPersonRelation,
  NormalizedSetting,
  NormalizedVerse,
  NormalizedVerseContext,
  VerseWordTag,
  NormalizedWorld,
  NormalizedWorldEvent,
  NormalizedWorldRuler,
  PersonRelationKind,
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

export function normalizeLocation(value: unknown, index: number): NormalizedLocation | null {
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

export function normalizePerson(value: unknown, index: number): NormalizedPerson | null {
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
    // 0 is the old corpus's "unknown"; there is no year 0.
    birthYear: asOptionalNumber(pick(value, "birth_year", "birthYear")) || null,
    deathYear: asOptionalNumber(pick(value, "death_year", "deathYear")) || null,
    summary: asString(value.summary),
    verseCount: asNumber(pick(value, "verse_count", "verseCount")),
    dictionaryText: asString(pick(value, "dictionary_text", "dictionaryText")),
    slug: asString(value.slug),
    alsoCalled: asString(pick(value, "also_called", "alsoCalled")),
    birthPlace: asString(pick(value, "birth_place", "birthPlace")),
    deathPlace: asString(pick(value, "death_place", "deathPlace")),
    relations: normalizePersonRelations(value.relations),
  };
}

const PERSON_RELATION_KINDS: PersonRelationKind[] = [
  "father",
  "mother",
  "child",
  "sibling",
  "partner",
];

function normalizePersonRelations(value: unknown): NormalizedPersonRelation[] {
  return asArray(value)
    .map((item): NormalizedPersonRelation | null => {
      if (!isRecord(item)) {
        return null;
      }

      const relation = asString(item.relation) as PersonRelationKind;
      const name = asString(item.name);

      // An unknown relation word would render as a heading nobody wrote, so
      // anything outside the five the seeder emits is dropped.
      if (!name || !PERSON_RELATION_KINDS.includes(relation)) {
        return null;
      }

      return { relation, id: asString(item.id), name };
    })
    .filter((item): item is NormalizedPersonRelation => item !== null);
}

function mergePerson(existing: NormalizedPerson, duplicate: NormalizedPerson): NormalizedPerson {
  return {
    ...existing,
    lookupName: preferFilled(existing.lookupName, duplicate.lookupName),
    gender: preferFilled(existing.gender, duplicate.gender),
    birthYear: existing.birthYear ?? duplicate.birthYear,
    deathYear: existing.deathYear ?? duplicate.deathYear,
    summary: preferFilled(existing.summary, duplicate.summary),
    verseCount: Math.max(existing.verseCount, duplicate.verseCount),
    dictionaryText: preferFilled(existing.dictionaryText, duplicate.dictionaryText),
    slug: preferFilled(existing.slug, duplicate.slug),
    alsoCalled: preferFilled(existing.alsoCalled, duplicate.alsoCalled),
    birthPlace: preferFilled(existing.birthPlace, duplicate.birthPlace),
    deathPlace: preferFilled(existing.deathPlace, duplicate.deathPlace),
    relations: existing.relations.length > 0 ? existing.relations : duplicate.relations,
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
    notes: asString(value.notes),
    partOf: normalizeEventRef(pick(value, "part_of", "partOf"), "title"),
    follows: normalizeEventRef(value.follows, "title"),
    followedBy: normalizeEventRef(pick(value, "followed_by", "followedBy"), "title"),
    locations: asArray(value.locations)
      .map((item) => normalizeEventRef(item, "name"))
      .filter((item): item is NormalizedEventRef => item !== null),
  };
}

/**
 * Events point at neighbours by title and at places by name, so the label key
 * differs while the shape does not.
 */
function normalizeEventRef(value: unknown, labelKey: "title" | "name"): NormalizedEventRef | null {
  if (!isRecord(value)) {
    return null;
  }

  const title = asString(value[labelKey]);

  if (!title) {
    return null;
  }

  return { id: asString(value.id), title };
}

function normalizeEra(value: unknown): NormalizedEra | null {
  if (!isRecord(value)) {
    return null;
  }

  const name = asString(value.name);

  if (!name) {
    return null;
  }

  return {
    id: asString(value.id),
    name,
    startYear: asOptionalNumber(pick(value, "start_year", "startYear")) ?? 0,
    endYear: asOptionalNumber(pick(value, "end_year", "endYear")) ?? 0,
    summary: asString(value.summary),
  };
}

function normalizeBookSetting(value: unknown): NormalizedBookSetting | null {
  if (!isRecord(value)) {
    return null;
  }

  const name = asString(value.name);

  if (!name) {
    return null;
  }

  return {
    name,
    division: asString(value.division),
    testament: asString(value.testament),
    yearWritten: asString(pick(value, "year_written", "yearWritten")),
    placeWritten: asString(pick(value, "place_written", "placeWritten")),
    writers: asArray(value.writers)
      .map((writer) => asString(writer))
      .filter((writer) => writer !== ""),
  };
}

function normalizeSetting(value: unknown): NormalizedSetting | null {
  if (!isRecord(value)) {
    return null;
  }

  const rawEraSource = asString(pick(value, "era_source", "eraSource"));

  const setting: NormalizedSetting = {
    yearNum: asOptionalNumber(pick(value, "year_num", "yearNum")),
    era: normalizeEra(value.era),
    book: normalizeBookSetting(value.book),
    eraSource:
      rawEraSource === "verse" || rawEraSource === "event" || rawEraSource === "book" ? rawEraSource : "",
  };

  if (setting.yearNum === null && !setting.era && !setting.book) {
    return null;
  }

  return setting;
}

function normalizeWorldRuler(value: unknown, index: number): NormalizedWorldRuler | null {
  if (!isRecord(value)) {
    return null;
  }

  const name = asString(value.name);

  if (!name) {
    return null;
  }

  return {
    id: asString(value.id) || `ruler-${index}`,
    name,
    title: asString(value.title),
    region: asString(value.region),
    startYear: asOptionalNumber(pick(value, "start_year", "startYear")),
    endYear: asOptionalNumber(pick(value, "end_year", "endYear")),
    note: asString(value.note),
    current: value.current === true,
  };
}

function normalizeWorldEvent(value: unknown, index: number): NormalizedWorldEvent | null {
  if (!isRecord(value)) {
    return null;
  }

  const title = asString(value.title);

  if (!title) {
    return null;
  }

  return {
    id: asString(value.id) || `world-event-${index}`,
    title,
    region: asString(value.region),
    year: asOptionalNumber(value.year),
    summary: asString(value.summary),
    nearby: value.nearby === true,
  };
}

function normalizeEraBackground(value: unknown, index: number): NormalizedEraBackground | null {
  if (!isRecord(value)) {
    return null;
  }

  const body = asString(value.body);

  if (!body) {
    return null;
  }

  return {
    id: asString(value.id) || `background-${index}`,
    region: asString(value.region),
    title: asString(value.title),
    body,
  };
}

function normalizeWorld(value: unknown): NormalizedWorld | null {
  if (!isRecord(value)) {
    return null;
  }

  const world: NormalizedWorld = {
    eraId: asString(pick(value, "era_id", "eraId")),
    eraName: asString(pick(value, "era_name", "eraName")),
    yearAligned: pick(value, "year_aligned", "yearAligned") === true,
    windowYears: asNumber(pick(value, "window_years", "windowYears")),
    rulers: asArray(value.rulers)
      .map((item, index) => normalizeWorldRuler(item, index))
      .filter((item): item is NormalizedWorldRuler => item !== null),
    events: asArray(value.events)
      .map((item, index) => normalizeWorldEvent(item, index))
      .filter((item): item is NormalizedWorldEvent => item !== null),
    backgrounds: asArray(value.backgrounds)
      .map((item, index) => normalizeEraBackground(item, index))
      .filter((item): item is NormalizedEraBackground => item !== null),
  };

  if (world.rulers.length === 0 && world.events.length === 0 && world.backgrounds.length === 0) {
    return null;
  }

  return world;
}

function normalizeArticle(value: unknown, index: number): NormalizedArticle | null {
  if (!isRecord(value)) {
    return null;
  }

  const term = asString(value.term);
  const body = asString(value.body);

  if (!term || !body) {
    return null;
  }

  return {
    id: asString(value.id) || `article-${index}`,
    term,
    body,
    source: asString(value.source),
  };
}

/**
 * A quoted article is only worth showing if it still carries the two things
 * that make it a citation rather than an assertion: the text itself and a link
 * back to where it came from. Either missing and the row is dropped.
 */
function normalizeExternalArticle(
  value: unknown,
  index: number,
): NormalizedExternalArticle | null {
  if (!isRecord(value)) {
    return null;
  }

  const title = asString(value.title);
  const extract = asString(value.extract);
  const url = asString(value.url);

  if (!title || !extract || !url) {
    return null;
  }

  const scope = asString(value.scope) === "event" ? "event" : "book";
  // Anything not explicitly marked as history is treated as a parallel, which
  // is the cautious default: it is shown with a disclaimer, so a mislabelled
  // row understates its standing rather than overstating it.
  const kind = asString(value.kind) === "history" ? "history" : "parallel";
  const revision = Number(value.revision);

  return {
    id: asString(value.id) || `external-${index}`,
    wikidataId: asString(value.wikidata_id),
    title,
    description: asString(value.description),
    extract,
    url,
    revision: Number.isFinite(revision) ? revision : 0,
    retrieved: asString(value.retrieved),
    license: asString(value.license),
    relevance: asString(value.relevance),
    scope,
    kind,
  };
}

/**
 * A suggestion is only worth showing if it still names the thing it is about
 * and carries at least one article. An entity the resolver could not match
 * arrives with an empty list, and is dropped here rather than rendering as a
 * heading with nothing under it.
 */
function normalizeEntitySuggestion(value: unknown): NormalizedEntitySuggestion | null {
  if (!isRecord(value)) {
    return null;
  }

  const name = asString(value.name);
  const entityId = asString(value.entity_id);

  if (!name || !entityId) {
    return null;
  }

  const kind = asString(value.kind);
  const articles = asArray(value.articles)
    .map((item) => normalizeEntityArticle(item))
    .filter((item): item is NormalizedEntityArticle => item !== null);

  if (articles.length === 0) {
    return null;
  }

  return {
    kind: kind === "person" || kind === "place" || kind === "event" || kind === "group" ? kind : "person",
    entityId,
    name,
    // The API orders primaries first, but a client that trusted that and was
    // wrong would quote a village as though it were the city, so it is sorted
    // here rather than assumed.
    articles: articles.sort((a, b) => (a.relation === b.relation ? 0 : a.relation === "primary" ? -1 : 1)),
    neighbours: asArray(value.neighbours)
      .map((item) => normalizeEntityNeighbour(item))
      .filter((item): item is NormalizedEntityNeighbour => item !== null),
  };
}

function normalizeEntityArticle(value: unknown): NormalizedEntityArticle | null {
  if (!isRecord(value)) {
    return null;
  }

  const title = asString(value.title);
  const url = asString(value.url);

  if (!title || !url) {
    return null;
  }

  const revision = Number(value.revision);

  return {
    id: asString(value.id),
    wikidataId: asString(value.wikidata_id),
    title,
    description: asString(value.description),
    extract: asString(value.extract),
    url,
    revision: Number.isFinite(revision) ? revision : 0,
    retrieved: asString(value.retrieved),
    // Anything not explicitly primary is treated as nearby, which is the
    // cautious default: a mislabelled row understates its claim rather than
    // asserting that a neighbouring village is the place itself.
    relation: asString(value.relation) === "primary" ? "primary" : "nearby",
    method: asString(value.method),
    note: asString(value.note),
  };
}

function normalizeEntityNeighbour(value: unknown): NormalizedEntityNeighbour | null {
  if (!isRecord(value)) {
    return null;
  }

  const label = asString(value.label);
  const targetId = asString(value.target_id);

  if (!label || !targetId) {
    return null;
  }

  return { targetId, label, relation: asString(value.relation) };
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
    gloss: asString(value.gloss),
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
    gloss: preferFilled(existing.gloss, duplicate.gloss),
  };
}

// ---------------------------------------------------------------------------
// Token analysis
// ---------------------------------------------------------------------------

export function normalizeAnalysisToken(
  value: unknown,
  fallbackVerseId: string,
  /**
   * Used when the token carries no `word_order`. Without it every token in the
   * verse would sort as 0 and the reading order would collapse to whatever
   * order the API's array happened to be in.
   */
  fallbackWordOrder = 0,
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
    wordOrder: asOptionalNumber(pick(value, "word_order", "wordOrder")) ?? fallbackWordOrder,
    // Filled in by `alignTokensToTranslation` once the verse text is known.
    translationOrder: null,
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
 * `analysis` must already be aligned to the translation by
 * `alignTokensToTranslation` - ordering by the raw analysis instead sorts the
 * list by Hebrew or Greek word order, which is correct for the original and out
 * of step with the English printed above it. Words with no token in the
 * analysis cannot be placed against the text at all, so they keep their
 * original relative order and follow everything that can.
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
    tags: normalizeVerseTags(value.tags, text),
  };
}

/**
 * A non-BSB verse's word tags, checked against its text: a tag that does not
 * fall inside the text, or overlaps the one before it, is dropped rather than
 * trusted to render.
 */
export function normalizeVerseTags(value: unknown, text: string): VerseWordTag[] | undefined {
  if (!Array.isArray(value)) return undefined;
  const tags: VerseWordTag[] = [];
  let lastEnd = 0;
  for (const item of value) {
    if (!isRecord(item)) continue;
    const start = asNumber(item.start);
    const end = asNumber(item.end);
    const strongsId = asString(pick(item, "strongs", "strongs_id", "strongsId"));
    if (!strongsId || !Number.isInteger(start) || !Number.isInteger(end)) continue;
    if (start < lastEnd || end <= start || end > text.length) continue;
    tags.push({ start, end, strongsId });
    lastEnd = end;
  }
  return tags;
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

  // Never repeats a place the passage names itself; the server already leaves
  // those out, and this keeps an older API's payload honest too.
  const ownPlaceIds = new Set(locations.map((location) => location.id));
  const chapterLocations = dedupeBy(
    asArray(pick(record, "chapter_locations", "chapterLocations"))
      .map((item, index): ChapterLocation | null => {
        const location = normalizeLocation(item, index);
        const namedIn = isRecord(item) ? asString(pick(item, "named_in", "namedIn")) : "";
        return location && namedIn ? { ...location, namedIn } : null;
      })
      .filter((item): item is ChapterLocation => item !== null && !ownPlaceIds.has(item.id)),
    (location) => location.id,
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

  const setting = normalizeSetting(record.setting);
  const world = normalizeWorld(record.world);

  const articles = dedupeBy(
    asArray(record.articles)
      .map((item, index) => normalizeArticle(item, index))
      .filter((item): item is NormalizedArticle => item !== null),
    (article) => article.term.toLowerCase(),
  );

  // Deduped on the Wikidata id rather than the title: the server already orders
  // history before parallels and specific before general, so the first copy of
  // an article is the one worth keeping.
  const external = dedupeBy(
    asArray(record.external)
      .map((item, index) => normalizeExternalArticle(item, index))
      .filter((item): item is NormalizedExternalArticle => item !== null),
    (article) => article.id,
  );

  const suggestions = dedupeBy(
    asArray(record.suggestions)
      .map((item) => normalizeEntitySuggestion(item))
      .filter((item): item is NormalizedEntitySuggestion => item !== null),
    (suggestion) => `${suggestion.kind}/${suggestion.entityId}`,
  );

  const lexiconEntries = dedupeBy(
    asArray(record.lexicon)
      .map((item, index) => normalizeLexiconEntry(item, index))
      .filter((item): item is NormalizedLexiconEntry => item !== null),
    (entry) => entry.strongsId,
    mergeLexiconEntry,
  );

  // `analysis_by_verse` and the flat `analysis` list are two views of the same
  // data, and either can arrive short of the other, so both are parsed and the
  // fuller one is used.
  const rawByVerse = isRecord(pick(record, "analysis_by_verse", "analysisByVerse"))
    ? (pick(record, "analysis_by_verse", "analysisByVerse") as Record<string, unknown>)
    : {};

  const groupedByVerse: Record<string, NormalizedAnalysisToken[]> = {};

  for (const [verseId, tokens] of Object.entries(rawByVerse)) {
    const normalizedTokens = asArray(tokens)
      .map((token, index) => normalizeAnalysisToken(token, verseId, index))
      .filter((token): token is NormalizedAnalysisToken => token !== null)
      .sort(compareTokens);

    if (normalizedTokens.length > 0) {
      groupedByVerse[verseId] = normalizedTokens;
    }
  }

  const flatAnalysis = asArray(record.analysis)
    .map((token, index) => normalizeAnalysisToken(token, verses[0]?.id ?? requestedOsisId, index))
    .filter((token): token is NormalizedAnalysisToken => token !== null)
    .sort(compareTokens);

  // Whichever source covers more of the passage wins. Over a range the flat
  // list has come back holding only the first verse, and preferring it whenever
  // it was non-empty left every later verse's word unplaceable against the
  // text - so it is not enough for the flat list to merely exist.
  const groupedAnalysis = Object.values(groupedByVerse).flat().sort(compareTokens);
  const analysis =
    groupedAnalysis.length >= flatAnalysis.length ? groupedAnalysis : flatAnalysis;

  // Done here rather than in the tab so every consumer of a context payload
  // sees the same reading order: the order of the English on screen, not of
  // the Hebrew or Greek behind it. `wordOrder` still carries the original.
  const alignedAnalysis = alignTokensToTranslation(analysis, verses);
  const lexicon = orderLexiconByText(lexiconEntries, alignedAnalysis);

  // Rebuilt from the aligned list so the two views never disagree about either
  // the tokens a verse has or the order they read in.
  const analysisByVerse: Record<string, NormalizedAnalysisToken[]> = {};

  for (const token of alignedAnalysis) {
    (analysisByVerse[token.verseId] ??= []).push(token);
  }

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
    chapterLocations,
    people,
    groups,
    events,
    setting,
    world,
    articles,
    external,
    suggestions,
    lexicon,
    crossReferences,
    analysis: alignedAnalysis,
    analysisByVerse,
    counts: normalizeCounts(meta),
  };
}
