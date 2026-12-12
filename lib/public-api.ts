/**
 * Server-side reads of public data. Kept apart from `lib/api.ts`, which
 * attaches the browser's Supabase session and cannot run on the server.
 */
import type { PublicNote } from "@/lib/types";

function apiBase(): string {
  return (process.env.NEXT_PUBLIC_SCHOLIA_API_URL?.trim() || "http://localhost:8080/api/v1").replace(/\/$/, "");
}

/** The published note behind a token, or null when there is none. */
export async function fetchPublicNote(token: string): Promise<PublicNote | null> {
  const response = await fetch(`${apiBase()}/public/notes/${encodeURIComponent(token)}`, {
    // The API caches for a minute; matching it keeps edits showing up quickly.
    next: { revalidate: 60 },
  });

  if (response.status === 404) return null;
  if (!response.ok) throw new Error(`The note could not be loaded (${response.status}).`);

  const body = (await response.json()) as { data?: PublicNote };
  return body.data ?? null;
}
