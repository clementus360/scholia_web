import { apiFetch } from "@/lib/api";
import { asString, isRecord, normalizePerson } from "@/lib/context-normalize";
import type { NormalizedPerson } from "@/lib/types";

/**
 * One person with their family ties, for walking a family tree beyond the
 * people the passage names. Cached for the session: the corpus is read-only.
 */
const personCache = new Map<string, Promise<NormalizedPerson | null>>();

export function fetchPerson(personId: string): Promise<NormalizedPerson | null> {
  let request = personCache.get(personId);
  if (!request) {
    request = apiFetch<unknown>(`/person/${encodeURIComponent(personId)}`, {}, "none")
      .then((response) => normalizePerson(response.data, 0))
      .catch((error: unknown) => {
        personCache.delete(personId);
        throw error;
      });
    personCache.set(personId, request);
  }
  return request;
}

/** A verse that names someone: its id and text, for a "where else" list. */
export type PersonAppearance = { id: string; text: string };

export async function fetchPersonVerses(personId: string, limit = 12): Promise<PersonAppearance[]> {
  const response = await apiFetch<unknown>(
    `/person/${encodeURIComponent(personId)}/verses?limit=${limit}&offset=0`,
    {},
    "none",
  );
  // `{ person_id, verses: [...] }`; a bare list is accepted too.
  const data = response.data;
  const list = Array.isArray(data) ? data : isRecord(data) && Array.isArray(data.verses) ? data.verses : [];
  return list
    .filter(isRecord)
    .map((item) => ({ id: asString(item.id), text: asString(item.text).trim() }))
    .filter((item) => item.id && item.text);
}
