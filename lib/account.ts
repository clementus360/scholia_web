import type { User } from "@supabase/supabase-js";

/** What a sign-in provider (Google) told us about the person. */
export type ProviderProfile = {
  /** The person's name at the provider, if it gave one. */
  name: string;
  /** Their profile picture, https only. */
  avatarUrl: string | null;
};

function text(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

/**
 * Reads the name and picture Google (or another OAuth provider) put on the
 * Supabase user. Email sign-ups have neither, and get empty values.
 */
export function providerProfile(user: User | null | undefined): ProviderProfile {
  const meta = (user?.user_metadata ?? {}) as Record<string, unknown>;
  const name = text(meta.full_name) || text(meta.name);
  const picture = text(meta.avatar_url) || text(meta.picture);
  let avatarUrl: string | null = null;
  try {
    avatarUrl = picture && new URL(picture).protocol === "https:" ? picture : null;
  } catch {
    avatarUrl = null;
  }
  return { name, avatarUrl };
}
