export type ApiError = {
  message: string;
};

export type ApiMeta = {
  limit?: number;
  offset?: number;
  count?: number;
  verses_count?: number;
  entities_count?: number;
  notes_count?: number;
  cross_references_count?: number;
  people_count?: number;
  groups_count?: number;
};

export type ApiEnvelope<T> = {
  success: boolean;
  data?: T;
  error?: ApiError;
  meta?: ApiMeta;
};

export type AuthScope = "read" | "write";

/** Who the API believes is calling, from `GET /auth/me`. */
export type Principal = {
  type: "user" | "api-key";
  /** Supabase auth UUID. */
  user_id: string;
  subject: string;
  display_name?: string;
  email?: string;
  scopes: string[];
  authenticated: boolean;
  authentication: "supabase-jwt" | "api-key";
};

/**
 * `/auth/me` answers 200 either way: signed out it returns only
 * `authenticated: false`, so a successful response is not proof of a session.
 */
export type AuthMeResponse = Partial<Principal> & { authenticated: boolean };

export type ApiKey = {
  id: string;
  label: string;
  scopes: string[];
  active: boolean;
  /** RFC 3339. */
  last_used_at?: string;
  /** RFC 3339. */
  created_at: string;
  /** Returned only by the create call, and never retrievable afterwards. */
  token?: string;
};

// The note endpoints are the only place the raw API shape is still used
// directly. Verse context payloads are consumed as `unknown` and coerced by
// `lib/context-normalize.ts`, because the served fields do not reliably match
// any hand-written mirror of the schema.
export type Note = {
  id: number;
  title: string;
  main_reference: string;
  content: string;
  verse_ids?: string[];
  /** RFC 3339. */
  created_at?: string;
  /** RFC 3339. */
  updated_at?: string;
};

export type DetectedReference = {
  label: string;
  osisId: string;
  start: number;
  end: number;
};

// ---------------------------------------------------------------------------
// Normalized verse context
//
// The `Verse`, `Location`, `Person` ... types above mirror the raw API payload.
// The `Normalized*` types below are what the UI actually renders: camelCased,
// with absent values represented as `null` or `""` rather than trusted to be
// present, and with derived fields (validated coordinates, canonical sort
// order) resolved once in `lib/context-normalize.ts`.
// ---------------------------------------------------------------------------

export type ScriptLanguage = "greek" | "hebrew" | "unknown";

export type GeoPoint = {
  latitude: number;
  longitude: number;
};

export type NormalizedVerse = {
  id: string;
  translation: string;
  book: string;
  chapter: number;
  verse: number;
  text: string;
};

export type NormalizedLocation = {
  id: string;
  name: string;
  modernName: string;
  featureType: string;
  geometryType: string;
  /** Null when the dataset has no coordinates, or they failed validation. */
  point: GeoPoint | null;
  imageUrl: string;
  imageAuthor: string;
  creditUrl: string;
  sourceInfo: string;
};

/** A location proven to carry coordinates, so map code never re-checks. */
export type MappableLocation = NormalizedLocation & { point: GeoPoint };

export type NormalizedPerson = {
  id: string;
  name: string;
  lookupName: string;
  gender: string;
  /** Null rather than 0, which the upstream dataset uses as "unknown". */
  birthYear: number | null;
  deathYear: number | null;
  dictionaryText: string;
  slug: string;
};

export type NormalizedGroup = {
  id: string;
  name: string;
};

export type NormalizedEvent = {
  id: string;
  title: string;
  startDate: string;
  duration: string;
  sortKey: number | null;
};

export type NormalizedLexiconEntry = {
  strongsId: string;
  word: string;
  transliteration: string;
  definition: string;
  language: ScriptLanguage;
  /** Position in the server's list. Only used to break ties. */
  order: number;
  /**
   * Index of this word's first token in the passage analysis, which is what
   * the list is ordered by so it reads in step with the text. Null when the
   * word has no token in the analysis at all.
   */
  firstTokenIndex: number | null;
};

export type NormalizedCrossReference = {
  osisId: string;
  label: string;
  book: string;
  bookName: string;
  bookOrder: number;
  chapter: number;
  verse: number;
  /** False when the id did not parse; it is shown raw and sorted last. */
  isResolved: boolean;
};

export type NormalizedAnalysisToken = {
  verseId: string;
  wordOrder: number;
  surfaceWord: string;
  englishGloss: string;
  strongsId: string;
  morphCode: string;
  manuscriptType: string;
  morphologyShortDef: string;
  morphologyLongExp: string;
};

/** Totals reported by the API envelope's `meta`, when it sends them. */
export type ContextCounts = {
  verses: number | null;
  entities: number | null;
  notes: number | null;
  crossReferences: number | null;
  people: number | null;
  groups: number | null;
};

export type NormalizedVerseContext = {
  requestedOsisId: string;
  reference: string;
  verses: NormalizedVerse[];
  isRange: boolean;
  locations: NormalizedLocation[];
  mappableLocations: MappableLocation[];
  people: NormalizedPerson[];
  groups: NormalizedGroup[];
  events: NormalizedEvent[];
  lexicon: NormalizedLexiconEntry[];
  crossReferences: NormalizedCrossReference[];
  /** Token-level morphology for the passage, keyed by verse id. */
  analysisByVerse: Record<string, NormalizedAnalysisToken[]>;
  analysis: NormalizedAnalysisToken[];
  counts: ContextCounts;
};

export type NormalizedLexiconDetail = {
  strongsId: string;
  word: string;
  transliteration: string;
  definition: string;
  /** Occurrences share the token shape; they are the same rows, corpus-wide. */
  occurrences: NormalizedAnalysisToken[];
};

/** Per-Strong's-id request state for the lazily fetched lexicon details. */
export type LexiconDetailsState = Record<
  string,
  {
    loading: boolean;
    data: NormalizedLexiconDetail | null;
    error: string | null;
  }
>;

export type MeaningConfidenceStyle = {
  label: string;
  className: string;
};

export type ContextTabKey =
  | "lexicon"
  | "geography"
  | "history"
  | "people"
  | "events"
  | "crossReferences";

export type LocalNote = {
  id: number;
  title: string;
  createdAt: string;
  updatedAt: string;
  content: string;
  verseIds: string[];
  excerpt: string;
  pinned?: boolean;
  referenceHint?: string;
};