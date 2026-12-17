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
  DocUpdate,
  Note,
  NoteComment,
  NoteRole,
  Principal,
  Publication,
  ShareableRole,
  SharingState,
} from "@/lib/types";

type NotesData = Note[];

type NotePayload = {
  title: string;
  main_reference: string;
  content: string;
  verse_ids: string[];
  folder?: string;
  tags?: string[];
};

/** What a new note starts with; a blank note when omitted. */
export type NewNoteSeed = {
  title?: string;
  content?: string;
  folder?: string;
  tags?: string[];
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
  const response = await apiFetch<NotesData>("/notes?limit=500&offset=0");
  const notes = (response.data ?? []).map(mapNoteToLocal);

  return notes.sort((left, right) => {
    return new Date(right.updatedAt).getTime() - new Date(left.updatedAt).getTime();
  });
}

function newNotePayload(seed: NewNoteSeed): NotePayload {
  return {
    title: seed.title?.trim() || "Untitled Note",
    main_reference: "",
    content: seed.content ?? "",
    verse_ids: [],
    folder: seed.folder ?? "",
    tags: seed.tags ?? [],
  };
}

/**
 * Creates the note a new account opens on, but only if the account has no
 * notes. Returns null when it already has some: the server decides, under a
 * lock, so this is safe to call twice.
 */
export async function createStarterNote(seed: NewNoteSeed): Promise<LocalNote | null> {
  const response = await apiFetch<{ created: boolean; note: Note | null }>("/notes/starter", {
    method: "POST",
    body: JSON.stringify(newNotePayload(seed)),
  });
  return response.data?.created && response.data.note ? mapNoteToLocal(response.data.note) : null;
}

export type Profile = { displayName: string; email: string; createdAt: string };

export async function fetchProfile(): Promise<Profile> {
  const response = await apiFetch<{ display_name: string; email: string; created_at: string }>("/auth/profile");
  return {
    displayName: response.data?.display_name ?? "",
    email: response.data?.email ?? "",
    createdAt: response.data?.created_at ?? "",
  };
}

export async function updateDisplayName(displayName: string): Promise<string> {
  const response = await apiFetch<{ display_name: string }>("/auth/profile", {
    method: "PUT",
    body: JSON.stringify({ display_name: displayName }),
  });
  return response.data?.display_name ?? displayName;
}

/** Deletes the account and everything it owns. `confirm` repeats its email. */
export async function deleteAccount(confirm: string): Promise<void> {
  await apiFetch<{ deleted: boolean }>("/auth/account", {
    method: "DELETE",
    body: JSON.stringify({ confirm }),
  });
}

export async function createNote(seed: NewNoteSeed = {}): Promise<LocalNote> {
  const payload = newNotePayload(seed);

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
    folder: note.folder,
    tags: note.tags,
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

/**
 * Puts notes in a folder ("" for none). Only the folder changes, so this is
 * safe on notes open elsewhere, unlike a full update. Returns how many moved:
 * notes the caller does not own are skipped.
 */
export async function moveNotes(noteIds: number[], folder: string): Promise<number> {
  if (noteIds.length === 0) return 0;
  const response = await apiFetch<{ folder: string; moved: number }>("/notes/move", {
    method: "POST",
    body: JSON.stringify({ note_ids: noteIds, folder }),
  });
  return response.data?.moved ?? 0;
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

export function roleAtLeast(role: NoteRole, min: NoteRole): boolean {
  const rank: Record<NoteRole, number> = { viewer: 1, commenter: 2, editor: 3, owner: 4 };
  return rank[role] >= rank[min];
}

/* -------------------------------------------------------------------------- */
/* Sharing                                                                    */
/* -------------------------------------------------------------------------- */

export async function fetchSharing(noteId: number): Promise<SharingState> {
  return requireData(await apiFetch<SharingState>(`/notes/${noteId}/sharing`));
}

/** Shares with an account, or invites the address if it has none yet. */
export async function shareNoteByEmail(noteId: number, email: string, role: ShareableRole): Promise<SharingState> {
  return requireData(
    await apiFetch<SharingState>(`/notes/${noteId}/members`, {
      method: "POST",
      body: JSON.stringify({ email, role }),
    }),
  );
}

export async function updateMemberRole(noteId: number, userId: string, role: ShareableRole): Promise<SharingState> {
  return requireData(
    await apiFetch<SharingState>(`/notes/${noteId}/members/${encodeURIComponent(userId)}`, {
      method: "PATCH",
      body: JSON.stringify({ role }),
    }),
  );
}

export async function removeMember(noteId: number, userId: string): Promise<SharingState> {
  return requireData(
    await apiFetch<SharingState>(`/notes/${noteId}/members/${encodeURIComponent(userId)}`, {
      method: "DELETE",
    }),
  );
}

/** Removes the signed-in user from a note shared with them. */
export async function leaveNote(noteId: number): Promise<void> {
  await apiFetch<unknown>(`/notes/${noteId}/members/me`, { method: "DELETE" });
}

export async function deleteInvite(noteId: number, inviteId: number): Promise<SharingState> {
  return requireData(
    await apiFetch<SharingState>(`/notes/${noteId}/invites/${inviteId}`, { method: "DELETE" }),
  );
}

export async function setShareLink(noteId: number, role: ShareableRole, regenerate = false): Promise<SharingState> {
  return requireData(
    await apiFetch<SharingState>(`/notes/${noteId}/link`, {
      method: "PUT",
      body: JSON.stringify({ role, regenerate }),
    }),
  );
}

export async function deleteShareLink(noteId: number): Promise<SharingState> {
  return requireData(await apiFetch<SharingState>(`/notes/${noteId}/link`, { method: "DELETE" }));
}

/** Joins the note behind a share link and returns it. */
export async function joinShareLink(token: string): Promise<LocalNote> {
  const response = await apiFetch<Note>(`/shared/${encodeURIComponent(token)}/join`, { method: "POST" });
  return mapNoteToLocal(requireData(response));
}

/** Gives the note a public, read-only page, or returns the one it has. */
export async function publishNote(noteId: number): Promise<Publication> {
  return requireData(await apiFetch<Publication>(`/notes/${noteId}/publication`, { method: "PUT" }));
}

export async function unpublishNote(noteId: number): Promise<void> {
  await apiFetch<unknown>(`/notes/${noteId}/publication`, { method: "DELETE" });
}

export function publicNoteUrl(token: string): string {
  return new URL(`/p/${encodeURIComponent(token)}`, window.location.origin).toString();
}

export function shareLinkUrl(token: string): string {
  return new URL(`/shared/${encodeURIComponent(token)}`, window.location.origin).toString();
}

/* -------------------------------------------------------------------------- */
/* Comments                                                                   */
/* -------------------------------------------------------------------------- */

export async function fetchComments(noteId: number): Promise<NoteComment[]> {
  return (await apiFetch<NoteComment[]>(`/notes/${noteId}/comments`)).data ?? [];
}

export async function createComment(
  noteId: number,
  input: { blockId: string; quote: string; body: string } | { parentId: number; body: string },
): Promise<NoteComment> {
  const payload =
    "parentId" in input
      ? { parent_id: input.parentId, body: input.body }
      : { block_id: input.blockId, quote: input.quote, body: input.body };

  return requireData(
    await apiFetch<NoteComment>(`/notes/${noteId}/comments`, {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  );
}

export async function updateComment(
  noteId: number,
  commentId: number,
  patch: { body?: string; resolved?: boolean },
): Promise<NoteComment> {
  return requireData(
    await apiFetch<NoteComment>(`/notes/${noteId}/comments/${commentId}`, {
      method: "PATCH",
      body: JSON.stringify(patch),
    }),
  );
}

export async function deleteComment(noteId: number, commentId: number): Promise<void> {
  await apiFetch<unknown>(`/notes/${noteId}/comments/${commentId}`, { method: "DELETE" });
}

/* -------------------------------------------------------------------------- */
/* Collaborative document                                                     */
/* -------------------------------------------------------------------------- */

export async function fetchNoteDoc(noteId: number): Promise<DocUpdate[]> {
  return requireData(await apiFetch<{ updates: DocUpdate[] }>(`/notes/${noteId}/doc`)).updates;
}

export async function appendNoteDocUpdate(noteId: number, data: string): Promise<number> {
  const response = await apiFetch<{ id: number }>(`/notes/${noteId}/doc/updates`, {
    method: "POST",
    body: JSON.stringify({ data }),
  });
  return requireData(response).id;
}

/**
 * Stores `data` as the document's first update unless someone else already
 * did, and returns the log as stored either way.
 */
export async function seedNoteDoc(noteId: number, data: string): Promise<{ seeded: boolean; updates: DocUpdate[] }> {
  return requireData(
    await apiFetch<{ seeded: boolean; updates: DocUpdate[] }>(`/notes/${noteId}/doc/seed`, {
      method: "POST",
      body: JSON.stringify({ data }),
    }),
  );
}

export async function compactNoteDoc(noteId: number, data: string, mergedIds: number[]): Promise<void> {
  await apiFetch<unknown>(`/notes/${noteId}/doc/compact`, {
    method: "POST",
    body: JSON.stringify({ data, merged_ids: mergedIds }),
  });
}

function requireData<T>(response: { data?: T }): T {
  if (response.data === undefined || response.data === null) {
    throw new Error("The API returned an empty response.");
  }
  return response.data;
}

function mapNoteToLocal(note: Note): LocalNote {
  const createdAt = note.created_at ?? new Date().toISOString();
  const updatedAt = note.updated_at ?? createdAt;

  return {
    id: note.id,
    role: note.role ?? "owner",
    ownerName: note.owner_name ?? "",
    title: note.title,
    createdAt,
    updatedAt,
    content: note.content,
    verseIds: note.verse_ids ?? [],
    excerpt: makeExcerpt(note.content),
    folder: note.folder ?? "",
    tags: note.tags ?? [],
    published: Boolean(note.published),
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
    gloss: asString(entry.gloss),
    occurrences,
  };
}