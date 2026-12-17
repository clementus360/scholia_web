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
  /** The caller's role on the note. */
  role?: NoteRole;
  /** Set only on notes shared with the caller. */
  owner_name?: string;
  /** A single folder (or sermon series) name; empty when unfiled. */
  folder?: string;
  /** Lower-case labels. */
  tags?: string[];
  /** True while the note has a public, read-only page. */
  published?: boolean;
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

/**
 * A word of a non-BSB translation linked to an original Greek or Hebrew word
 * of the verse. `start`/`end` index `text` (UTF-16, as JavaScript strings do).
 */
export type VerseWordTag = {
  start: number;
  end: number;
  strongsId: string;
};

export type NormalizedVerse = {
  id: string;
  translation: string;
  book: string;
  chapter: number;
  verse: number;
  text: string;
  /**
   * Only on non-BSB translations, from the API: which words link to the
   * original. BSB text is linked through the analysis glosses instead.
   */
  tags?: VerseWordTag[];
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

/**
 * A place named elsewhere in the passage's chapter, not in the passage itself.
 * `namedIn` is the verse that names it closest to the one being read.
 */
export type ChapterLocation = NormalizedLocation & { namedIn: string };

export type NormalizedPerson = {
  id: string;
  name: string;
  lookupName: string;
  gender: string;
  /**
   * Explicit dates only, and only for a few dozen people. Null otherwise: the
   * API no longer passes off first and last mentions as a lifespan.
   */
  birthYear: number | null;
  deathYear: number | null;
  /** One line saying who this is ("A Tishbite who was an inhabitant of Gilead"). Often empty. */
  summary: string;
  /** Verses that name this person. */
  verseCount: number;
  dictionaryText: string;
  slug: string;
  /** Alternate names, as the dataset stores them: comma separated. */
  alsoCalled: string;
  birthPlace: string;
  deathPlace: string;
  relations: NormalizedPersonRelation[];
};

export type PersonRelationKind = "father" | "mother" | "child" | "sibling" | "partner";

export type NormalizedPersonRelation = {
  relation: PersonRelationKind;
  id: string;
  name: string;
};

export type NormalizedGroup = {
  id: string;
  name: string;
};

/** A neighbouring event, named but not expanded. */
export type NormalizedEventRef = {
  id: string;
  title: string;
};

export type NormalizedEvent = {
  id: string;
  title: string;
  startDate: string;
  duration: string;
  sortKey: number | null;
  notes: string;
  /** The larger episode this belongs to, e.g. "United Kingdom". */
  partOf: NormalizedEventRef | null;
  /** The event immediately before it in the dataset's chain. */
  follows: NormalizedEventRef | null;
  /** The event immediately after it. */
  followedBy: NormalizedEventRef | null;
  locations: NormalizedEventRef[];
};

/** One band of the traditional chronology a verse falls into. */
export type NormalizedEra = {
  id: string;
  name: string;
  startYear: number;
  endYear: number;
  summary: string;
};

export type NormalizedBookSetting = {
  name: string;
  division: string;
  testament: string;
  yearWritten: string;
  placeWritten: string;
  writers: string[];
};

/** When and where the passage sits. Every part is optional. */
export type NormalizedSetting = {
  yearNum: number | null;
  era: NormalizedEra | null;
  book: NormalizedBookSetting | null;
  /**
   * "verse" when dated directly, "event" when the year is that of the event
   * the verse belongs to, "book" when only the era is known, from its book.
   */
  eraSource: "verse" | "event" | "book" | "";
};

/** A foreign ruler in office during the passage's era. */
export type NormalizedWorldRuler = {
  id: string;
  name: string;
  title: string;
  region: string;
  startYear: number | null;
  endYear: number | null;
  note: string;
  /** The passage's year falls inside this reign. Only ever set for the NT. */
  current: boolean;
};

/** Something happening elsewhere in the same era. */
export type NormalizedWorldEvent = {
  id: string;
  title: string;
  region: string;
  year: number | null;
  summary: string;
  nearby: boolean;
};

/** A short written background piece on one region during one era. */
export type NormalizedEraBackground = {
  id: string;
  region: string;
  title: string;
  body: string;
};

/**
 * The world outside the passage. Joined by era rather than by year, because the
 * corpus dates the Old Testament on a traditional chronology while this data
 * uses the conventional one; `yearAligned` says whether the two can be compared
 * directly, which they can only for the New Testament.
 */
export type NormalizedWorld = {
  eraId: string;
  eraName: string;
  yearAligned: boolean;
  /**
   * Set when the era is long and the passage dated: the rulers and events are
   * only those within this many years of it. 0 otherwise.
   */
  windowYears: number;
  rulers: NormalizedWorldRuler[];
  events: NormalizedWorldEvent[];
  backgrounds: NormalizedEraBackground[];
};

/** A public-domain reference article on a term the passage uses. */
export type NormalizedArticle = {
  id: string;
  term: string;
  body: string;
  source: string;
};

/**
 * An encyclopedia article on the world a passage sits in, quoted from its
 * source rather than summarised.
 *
 * `extract` is the article's own opening text; nothing in Scholia rewrites it.
 * `revision` and `retrieved` pin the quotation to the version it was taken
 * from, which is what keeps the citation checkable once the live page moves on.
 * `relevance` is the one clause saying why it was attached here - the only
 * field that came out of the compilation step rather than the source, which is
 * why the card labels it rather than presenting it as the article's own words.
 */
export type NormalizedExternalArticle = {
  id: string;
  wikidataId: string;
  title: string;
  /** One-line gloss, e.g. "King of Assyria". Often empty. */
  description: string;
  extract: string;
  url: string;
  /** 0 when the source did not report one. */
  revision: number;
  /** ISO timestamp of the quoted revision, or "" when unknown. */
  retrieved: string;
  license: string;
  relevance: string;
  /**
   * "event" when tied to the episode this verse belongs to, "book" when it is
   * background for the book as a whole.
   */
  scope: "event" | "book";
  /**
   * "history" for the world around the passage; "parallel" for another ancient
   * text that resembles it. The two are rendered apart because they are
   * different kinds of claim - see the History tab.
   */
  kind: "history" | "parallel";
};

/**
 * One article reached through something a verse names.
 *
 * `relation` is the field that carries the claim. "primary" means the article
 * is about the entity — the person, the place itself. "nearby" means only that
 * it sits on the same ground: within a couple of kilometres of an ancient site
 * there is usually a modern village, and calling that the place would be false.
 * The UI quotes a primary and reduces everything else to a chip, so the
 * difference stays visible without anyone having to read `method`.
 */
export type NormalizedEntityArticle = {
  id: string;
  wikidataId: string;
  title: string;
  description: string;
  extract: string;
  url: string;
  revision: number;
  retrieved: string;
  relation: "primary" | "nearby";
  /** How the match was made: coordinate+name, coordinate, genealogy, class, name. */
  method: string;
  /** One reader-facing sentence on why this link exists. */
  note: string;
};

/** One hop out of a primary article. Carries no extract; the browser fetches
 * that from Wikipedia when a reader actually opens it. */
export type NormalizedEntityNeighbour = {
  targetId: string;
  label: string;
  relation: string;
};

/**
 * Outside reading for one thing the verse names, which is also how it renders.
 *
 * Grouping by entity states why each suggestion is present, and costs nothing
 * when there is nothing to group: half of covered verses name a single entity,
 * and for those this is one card with no visible structure at all.
 */
export type NormalizedEntitySuggestion = {
  kind: "person" | "place" | "event" | "group";
  entityId: string;
  name: string;
  /** Primary first, when there is one. A place with no name match has none. */
  articles: NormalizedEntityArticle[];
  neighbours: NormalizedEntityNeighbour[];
};

export type NormalizedLexiconEntry = {
  strongsId: string;
  word: string;
  transliteration: string;
  definition: string;
  /** STEPBible's brief translator gloss, e.g. "we", "and I". Empty on an older API. */
  gloss: string;
  language: ScriptLanguage;
  /** Position in the server's list. Only used to break ties. */
  order: number;
  /**
   * Where this word first appears in the English reading order of the passage,
   * which is what the list is ordered by so it runs in step with the text on
   * screen. Null when the word has no token in the analysis at all.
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
  /**
   * Position of this token in the English reading order of the passage, worked
   * out by matching its gloss against the translation on screen. `null` outside
   * a passage - corpus-wide occurrences have no translation to align to.
   */
  translationOrder: number | null;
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
  /** Places named elsewhere in the chapter, nearest first. */
  chapterLocations: ChapterLocation[];
  people: NormalizedPerson[];
  groups: NormalizedGroup[];
  events: NormalizedEvent[];
  /** Null when the corpus knows neither a date nor a book for the passage. */
  setting: NormalizedSetting | null;
  /** Null when the passage has no date, and so no era to hang a world on. */
  world: NormalizedWorld | null;
  articles: NormalizedArticle[];
  /** Sourced background on the world around the passage. Often empty. */
  external: NormalizedExternalArticle[];
  /** Outside reading for the people, places and events this verse names. */
  suggestions: NormalizedEntitySuggestion[];
  lexicon: NormalizedLexiconEntry[];
  crossReferences: NormalizedCrossReference[];
  /**
   * Token-level morphology for the passage, keyed by verse id. Both views are
   * ordered to match the English translation on screen rather than the original
   * language; each token's `wordOrder` still carries the Hebrew or Greek order.
   */
  analysisByVerse: Record<string, NormalizedAnalysisToken[]>;
  analysis: NormalizedAnalysisToken[];
  counts: ContextCounts;
};

export type NormalizedLexiconDetail = {
  strongsId: string;
  word: string;
  transliteration: string;
  definition: string;
  gloss: string;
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
  /** The signed-in user's role on this note. */
  role: NoteRole;
  /** Display name of the owner; empty for the user's own notes. */
  ownerName: string;
  title: string;
  createdAt: string;
  updatedAt: string;
  content: string;
  verseIds: string[];
  excerpt: string;
  /** Folder or sermon series; empty when unfiled. */
  folder: string;
  tags: string[];
  /** True while the note has a public, read-only page. */
  published: boolean;
  pinned?: boolean;
  referenceHint?: string;
};
/* -------------------------------------------------------------------------- */
/* Sharing, comments and collaboration                                        */
/* -------------------------------------------------------------------------- */

/** Weakest first. The owner is never a member; the rest can be shared. */
export type NoteRole = "viewer" | "commenter" | "editor" | "owner";
export type ShareableRole = Exclude<NoteRole, "owner">;

export type NoteMember = {
  user_id: string;
  display_name: string;
  email: string;
  role: ShareableRole;
  created_at: string;
};

/** An invitation to an email with no confirmed account yet. */
export type NoteInvite = {
  id: number;
  email: string;
  role: ShareableRole;
  created_at: string;
};

export type ShareLink = {
  token: string;
  role: ShareableRole;
  created_at: string;
};

export type SharingState = {
  members: NoteMember[];
  invites: NoteInvite[];
  link: ShareLink | null;
  /** The note's public page, when it has one. */
  publication?: Publication | null;
};

export type Publication = {
  token: string;
  /** RFC 3339. */
  published_at: string;
};

/** A published note as anyone with its link sees it, from `GET /public/notes/{token}`. */
export type PublicNote = {
  title: string;
  /** Editor HTML. Sanitize before rendering. */
  content: string;
  owner_name: string;
  verse_ids: string[];
  /** RFC 3339. */
  published_at: string;
  /** RFC 3339. */
  updated_at: string;
};

/* -------------------------------------------------------------------------- */
/* Translations and reading                                                   */
/* -------------------------------------------------------------------------- */

export type Translation = {
  id: string;
  name: string;
  /** BCP 47 language code, e.g. "en" or "fr". */
  language: string;
  license: string;
};

/** A passage's text in one translation. */
export type Passage = {
  reference: string;
  translation: string;
  verses: NormalizedVerse[];
};

/** A whole chapter, for the reader. */
export type ChapterText = Passage & {
  book: string;
  chapter: number;
  /** Chapters in the book, when the API says. */
  chapterCount: number | null;
};

export type NoteComment = {
  id: number;
  note_id: number;
  block_id: string;
  /** Null on a thread's first comment. */
  parent_id: number | null;
  author_user_id: string;
  author_name: string;
  body: string;
  /** The block's text when the thread was started. */
  quote: string;
  resolved_at: string | null;
  created_at: string;
  updated_at: string;
};

/** One stored Yjs update; `data` is base64. */
export type DocUpdate = {
  id: number;
  data: string;
};
