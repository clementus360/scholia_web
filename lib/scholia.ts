import { apiFetch } from "@/lib/api";
import { stripHtml } from "@/lib/editor";
import {
  asString,
  compareTokens,
  isRecord,
  normalizeAnalysisToken,
  normalizeVerseContext,
} from "@/lib/context-normalize";
import type {
  ApiKey,
  AuthMeResponse,
  AuthScope,
  LocalNote,
  NormalizedAnalysisToken,
  NormalizedLexiconDetail,
  NormalizedVerseContext,
  Note,
  Principal,
} from "@/lib/types";

type NotesData = Note[];

type NotePayload = {
  title: string;
  main_reference: string;
  content: string;
  verse_ids: string[];
};

/**
 * Returns `null` when nobody is signed in. The endpoint answers 200 in that
 * case with `{ authenticated: false }`, so the status code alone says nothing
 * about whether there is a session.
 */
export async function fetchAuthMe(): Promise<Principal | null> {
  const response = await apiFetch<AuthMeResponse>("/auth/me", {}, "optional");
  const data = response.data;

  if (!data?.authenticated) {
    return null;
  }

  return data as Principal;
}

export async function fetchApiKeys(): Promise<ApiKey[]> {
  const response = await apiFetch<ApiKey[]>("/auth/api-keys");

  return response.data ?? [];
}

/**
 * The returned `token` is the only time the plaintext key exists client-side;
 * the list endpoint never sends it again.
 */
export async function createApiKey(label: string, scopes: AuthScope[]): Promise<ApiKey> {
  const response = await apiFetch<ApiKey>("/auth/api-keys", {
    method: "POST",
    body: JSON.stringify({ label, scopes }),
  });

  if (!response.data) {
    throw new Error("The API did not return the created key.");
  }

  return response.data;
}

export async function revokeApiKey(keyId: string): Promise<void> {
  await apiFetch<{ revoked: boolean }>(`/auth/api-keys/${encodeURIComponent(keyId)}`, {
    method: "DELETE",
  });
}

export async function fetchNotes(): Promise<LocalNote[]> {
  const response = await apiFetch<NotesData>("/notes?limit=100&offset=0");
  const notes = (response.data ?? []).map(mapNoteToLocal);

  return notes.sort((left, right) => {
    return new Date(right.updatedAt).getTime() - new Date(left.updatedAt).getTime();
  });
}

export async function createNote(): Promise<LocalNote> {
  const payload: NotePayload = {
    title: "Untitled Note",
    main_reference: "",
    content: "",
    verse_ids: [],
  };

  const response = await apiFetch<Note>("/notes", {
    method: "POST",
    body: JSON.stringify(payload),
  });

  if (!response.data) {
    throw new Error("The API did not return the created note.");
  }

  return mapNoteToLocal(response.data);
}

export async function updateNote(note: LocalNote): Promise<LocalNote> {
  const payload: NotePayload = {
    title: note.title.trim() || "Untitled Note",
    main_reference: note.referenceHint ?? note.verseIds[0] ?? "",
    content: note.content,
    verse_ids: note.verseIds,
  };

  const response = await apiFetch<Note>(`/notes/${note.id}`, {
    method: "PUT",
    body: JSON.stringify(payload),
  });

  if (!response.data) {
    throw new Error("The API did not return the updated note.");
  }

  return mapNoteToLocal(response.data);
}

export async function deleteNote(noteId: number): Promise<void> {
  await apiFetch<null>(`/notes/${noteId}`, {
    method: "DELETE",
  });
}

// The verse endpoints are public, but a signed-in caller also gets their own
// notes for the passage folded into the context payload.
export async function fetchVerseContext(osisId: string): Promise<NormalizedVerseContext> {
  const response = await apiFetch<unknown>(
    `/verse/${encodeURIComponent(osisId)}/context`,
    {},
    "optional",
  );

  if (!response.data) {
    throw new Error("The API did not return verse context.");
  }

  // `meta` carries the server-side totals, which the UI uses to tell a full
  // list apart from a truncated one.
  return normalizeVerseContext(response.data, osisId, response.meta);
}

export async function fetchLexiconDetail(strongsId: string): Promise<NormalizedLexiconDetail> {
  const response = await apiFetch<unknown>(
    `/lexicon/${encodeURIComponent(strongsId)}`,
    {},
    "optional",
  );

  if (!response.data) {
    throw new Error("The API did not return lexicon data.");
  }

  return normalizeLexiconDetail(response.data, strongsId);
}

function mapNoteToLocal(note: Note): LocalNote {
  const createdAt = note.created_at ?? new Date().toISOString();
  const updatedAt = note.updated_at ?? createdAt;

  return {
    id: note.id,
    title: note.title,
    createdAt,
    updatedAt,
    content: note.content,
    verseIds: note.verse_ids ?? [],
    excerpt: makeExcerpt(note.content),
    referenceHint: note.main_reference,
  };
}

function makeExcerpt(content: string): string {
  const compact = stripHtml(content).replace(/\s+/g, " ").trim();

  if (!compact) {
    return "Start writing your reading notes.";
  }

  return compact.length > 88 ? `${compact.slice(0, 88)}...` : compact;
}

/**
 * The lexicon endpoint has returned the entry both flat and wrapped in an
 * `entry` key, so both shapes are accepted. `strongsId` is threaded through
 * because occurrence rows do not repeat it.
 */
function normalizeLexiconDetail(value: unknown, strongsId: string): NormalizedLexiconDetail {
  const record = isRecord(value) ? value : {};
  const entry = isRecord(record.entry) ? record.entry : record;
  const rawOccurrences = record.occurrences ?? entry.occurrences;

  const occurrences: NormalizedAnalysisToken[] = (Array.isArray(rawOccurrences) ? rawOccurrences : [])
    .map((item) => normalizeAnalysisToken(item, ""))
    .filter((item): item is NormalizedAnalysisToken => item !== null)
    .map((item) => ({ ...item, strongsId: item.strongsId || strongsId }))
    .sort(compareTokens);

  return {
    strongsId: asString(entry.strongs_id) || strongsId,
    word: asString(entry.word),
    transliteration: asString(entry.transliteration),
    definition: asString(entry.definition),
    occurrences,
  };
}