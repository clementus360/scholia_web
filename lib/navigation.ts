export const DEFAULT_SIGNED_IN_PATH = "/notes";

/**
 * Sanitizes a `?next=` value before it is handed to the router.
 *
 * The value comes from the URL, so anything that could leave the app - an
 * absolute URL, a protocol-relative `//host` path, or a `javascript:` URL - is
 * discarded in favour of the default landing route.
 */
export function safeNextPath(value: string | null | undefined): string {
  const candidate = value?.trim();

  if (!candidate) {
    return DEFAULT_SIGNED_IN_PATH;
  }

  if (!candidate.startsWith("/") || candidate.startsWith("//")) {
    return DEFAULT_SIGNED_IN_PATH;
  }

  return candidate;
}

/**
 * Supabase falls back to the project's Site URL when the redirect target it was
 * given is not in the allow list, so a confirmation, recovery or OAuth result
 * can land on any route instead of `/auth/callback`. When that happens the
 * parameters are still intact, so they are forwarded rather than dropped.
 *
 * Returns the callback URL to forward to, or null when this is an ordinary
 * navigation.
 */
export function strayAuthCallbackUrl(
  pathname: string,
  searchParams: URLSearchParams,
): string | null {
  if (pathname === "/auth/callback") {
    return null;
  }

  const forwarded = new URLSearchParams();

  for (const key of ["code", "error", "error_description", "error_code"]) {
    const value = searchParams.get(key);

    if (value) {
      forwarded.set(key, value);
    }
  }

  if (!forwarded.has("code") && !forwarded.has("error")) {
    return null;
  }

  forwarded.set("next", safeNextPath(searchParams.get("next") ?? pathname));

  return `/auth/callback?${forwarded.toString()}`;
}

/** Builds the sign-in URL that returns the user to where they were heading. */
export function signInPathFor(pathname: string, search?: string): string {
  const target = search ? `${pathname}?${search}` : pathname;

  if (target === DEFAULT_SIGNED_IN_PATH) {
    return "/sign-in";
  }

  return `/sign-in?next=${encodeURIComponent(target)}`;
}
