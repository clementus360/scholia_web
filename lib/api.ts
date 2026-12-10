import { getSupabaseClient } from "@/lib/supabase";
import type { ApiEnvelope } from "@/lib/types";

const API_BASE = resolveApiBaseUrl();

/**
 * How a request should authenticate:
 *
 * - `required` - the caller must be signed in; fails fast when they are not.
 * - `optional` - public endpoint, but a token is attached when one exists.
 *   `/verse/{id}/context` returns the caller's own notes in that case.
 * - `none` - never attach a token.
 */
export type AuthMode = "required" | "optional" | "none";

/** Carries the HTTP status so callers can tell 400 validation from 401/403/404. */
export class ApiError extends Error {
  readonly status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

function resolveApiBaseUrl(): string {
  const fromEnv = process.env.NEXT_PUBLIC_SCHOLIA_API_URL?.trim();

  if (fromEnv) {
    return fromEnv.replace(/\/$/, "");
  }

  return "http://localhost:8080/api/v1";
}

/** Absolute URL of an API path, for requests that cannot use `apiFetch`. */
export function apiUrl(path: string): string {
  return `${API_BASE}${path}`;
}

export async function apiFetch<T>(
  path: string,
  init: RequestInit = {},
  auth: AuthMode = "required",
): Promise<ApiEnvelope<T>> {
  const hasEnvBaseUrl = Boolean(process.env.NEXT_PUBLIC_SCHOLIA_API_URL?.trim());

  if (process.env.NODE_ENV === "production" && !hasEnvBaseUrl) {
    throw new Error("Missing NEXT_PUBLIC_SCHOLIA_API_URL in production environment.");
  }

  // Read at request time rather than from cached state: access tokens expire
  // after an hour and `supabase-js` may have rotated this one since the last
  // request.
  const token = auth === "none" ? null : await readAccessToken();

  if (auth === "required" && !token) {
    throw new ApiError("You are signed out. Please sign in again.", 401);
  }

  let response = await send(path, init, token);

  if (response.status === 401 && token) {
    // The token was rejected. Refresh once and retry.
    const refreshedToken = await refreshAccessToken();

    if (!refreshedToken) {
      // Supabase could not issue a new token either, so the session really is
      // over. This is the only case that warrants signing the user out.
      await signOutQuietly();

      throw new ApiError("Your session has expired. Please sign in again.", 401);
    }

    response = await send(path, init, refreshedToken);

    if (response.status === 401) {
      // Supabase handed us a freshly minted token and the API still refused
      // it. The credentials are live, so the mismatch is on the server's side
      // of the trust relationship - signing the user out would only produce a
      // loop of successful sign-ins followed by immediate rejection.
      const message = await readEnvelopeMessage(response);

      throw new ApiError(
        message
          ? `${message} - the Scholia API rejected a valid Supabase session. Check that the API trusts this Supabase project's JWT signing keys.`
          : "The Scholia API rejected a valid Supabase session.",
        401,
      );
    }
  }

  const payload = await readEnvelope<T>(response);

  if (!response.ok || !payload.success) {
    throw new ApiError(
      payload.error?.message ?? `Request failed (${response.status})`,
      response.status,
    );
  }

  return payload;
}

function send(path: string, init: RequestInit, token: string | null): Promise<Response> {
  const headers = new Headers(init.headers || {});
  headers.set("Content-Type", "application/json");

  if (token) {
    headers.set("Authorization", `Bearer ${token}`);
  }

  return fetch(`${API_BASE}${path}`, {
    ...init,
    headers,
  });
}

async function readAccessToken(): Promise<string | null> {
  try {
    const { data } = await getSupabaseClient().auth.getSession();

    return data.session?.access_token ?? null;
  } catch {
    // Supabase is unconfigured. Public endpoints still work unauthenticated,
    // and `required` requests fail on the missing token just above.
    return null;
  }
}

async function refreshAccessToken(): Promise<string | null> {
  try {
    const { data, error } = await getSupabaseClient().auth.refreshSession();

    if (error) {
      return null;
    }

    return data.session?.access_token ?? null;
  } catch {
    return null;
  }
}

async function signOutQuietly(): Promise<void> {
  try {
    // `AuthProvider` listens for the resulting SIGNED_OUT event and the route
    // guards send the user to `/sign-in` from there.
    await getSupabaseClient().auth.signOut();
  } catch {
    // Nothing useful to do; the thrown ApiError already reports the failure.
  }
}

/**
 * Every documented response uses the envelope, but proxies and gateways can
 * still answer with an empty body or HTML, so parsing is defensive.
 */
async function readEnvelope<T>(response: Response): Promise<ApiEnvelope<T>> {
  const text = await response.text();

  if (!text) {
    return { success: response.ok };
  }

  try {
    return JSON.parse(text) as ApiEnvelope<T>;
  } catch {
    return {
      success: false,
      error: { message: `Request failed (${response.status})` },
    };
  }
}

async function readEnvelopeMessage(response: Response): Promise<string | null> {
  const payload = await readEnvelope<unknown>(response);

  return payload.error?.message?.trim() || null;
}
