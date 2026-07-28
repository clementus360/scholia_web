import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { DEFAULT_SIGNED_IN_PATH } from "@/lib/navigation";

/**
 * The single Supabase client shared by the whole app.
 *
 * It is created lazily rather than at module load so a missing environment
 * variable surfaces as a readable message in the UI instead of breaking the
 * build, and so the client is only ever constructed in the browser where
 * `supabase-js` owns the stored session and its refresh timer.
 */
let client: SupabaseClient | null = null;

export function isSupabaseConfigured(): boolean {
  return Boolean(resolveSupabaseUrl() && resolveSupabasePublishableKey());
}

export function getSupabaseClient(): SupabaseClient {
  if (client) {
    return client;
  }

  const url = resolveSupabaseUrl();
  const publishableKey = resolveSupabasePublishableKey();

  if (!url || !publishableKey) {
    throw new Error(
      "Supabase is not configured. Set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY in .env.local.",
    );
  }

  client = createClient(url, publishableKey, {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      // `/auth/callback` exchanges the code itself. Leaving the automatic
      // detection on would race that explicit exchange and consume the code
      // first, which then fails with a mismatched PKCE verifier.
      detectSessionInUrl: false,
      flowType: "pkce",
    },
  });

  return client;
}

/** Absolute URL Supabase redirects back to after OAuth, signup and recovery. */
export function authCallbackUrl(next?: string): string {
  const callback = new URL("/auth/callback", window.location.origin);

  // `next` is only worth sending when it points somewhere other than the
  // default landing route. Supabase matches its redirect allow list against the
  // whole URL including the query string, so a bare callback URL is one less
  // thing for that list to have to cover.
  if (next && next !== DEFAULT_SIGNED_IN_PATH) {
    callback.searchParams.set("next", next);
  }

  return callback.toString();
}

/**
 * `error.message` from `supabase-js` is already user-facing, so it is passed
 * through. This only exists to give the unknown-error case one wording.
 */
export function authErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof Error && error.message.trim()) {
    return error.message;
  }

  return fallback;
}

/**
 * Supabase answers a failed SMTP handover with a bare 500 whose message is only
 * "Error sending confirmation email" - the provider's actual complaint is
 * dropped. Read literally it blames the address the user just typed, so the
 * real cause is spelled out instead.
 */
export function describeAuthError(error: { message: string }): string {
  if (/error sending\b.*\bemail/i.test(error.message)) {
    return `${error.message}. The address is fine - the project's mail delivery refused the message. Check the Supabase SMTP settings, and that the sender address is on a domain verified with the mail provider.`;
  }

  return error.message;
}

// `process.env.NEXT_PUBLIC_*` is inlined at build time, so these have to be
// written out literally rather than read through a computed key.
function resolveSupabaseUrl(): string {
  return process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() ?? "";
}

function resolveSupabasePublishableKey(): string {
  return process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim() ?? "";
}
