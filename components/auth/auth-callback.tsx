"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { AuthError as AuthErrorText, AuthLink, AuthShell, AuthSplash } from "@/components/auth/auth-ui";
import { authErrorMessage, getSupabaseClient } from "@/lib/supabase";
import { safeNextPath } from "@/lib/navigation";

/**
 * Where Supabase sends the browser back after Google sign-in, an email
 * confirmation, or a password reset. The code is exchanged for a session here
 * explicitly - the client has `detectSessionInUrl` turned off so that nothing
 * races this - and the user is then forwarded to wherever they were heading.
 */
export function AuthCallback() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const next = safeNextPath(searchParams.get("next"));

  // Supabase reports a refused or misconfigured provider on the query string,
  // so that case is derived straight from the URL rather than stored.
  const providerError = searchParams.get("error_description") ?? searchParams.get("error") ?? null;
  const [exchangeError, setExchangeError] = useState<string | null>(null);
  const error = providerError ?? exchangeError;

  // A code can only be redeemed once, so the exchange must not run twice - as
  // it otherwise would under React's development double-invoke.
  const hasStartedRef = useRef(false);

  useEffect(() => {
    if (providerError || hasStartedRef.current) {
      return;
    }

    hasStartedRef.current = true;

    const completeSignIn = async () => {
      const supabase = getSupabaseClient();
      const code = searchParams.get("code");
      const hashParams = readHashParams();
      const hashError = hashParams.get("error_description") ?? hashParams.get("error");

      if (hashError) {
        throw new Error(hashError);
      }

      if (code) {
        const { error: exchangeError } = await supabase.auth.exchangeCodeForSession(code);

        if (exchangeError) {
          throw exchangeError;
        }
      } else {
        // Older links deliver the tokens in the URL fragment instead of a code.
        const accessToken = hashParams.get("access_token");
        const refreshToken = hashParams.get("refresh_token");

        if (!accessToken || !refreshToken) {
          throw new Error("This sign-in link is missing its authorization code.");
        }

        const { error: setSessionError } = await supabase.auth.setSession({
          access_token: accessToken,
          refresh_token: refreshToken,
        });

        if (setSessionError) {
          throw setSessionError;
        }
      }

      // Clears the code or tokens out of the address bar on the way through.
      router.replace(next);
    };

    completeSignIn().catch((caught: unknown) => {
      setExchangeError(authErrorMessage(caught, "Could not complete sign-in."));
    });
  }, [next, providerError, router, searchParams]);

  if (error) {
    return (
      <AuthShell
        eyebrow="Scholia Access"
        title="Sign-in could not be completed"
        description={error}
        footer={
          <p>
            <AuthLink href="/sign-in">Back to sign in</AuthLink>
          </p>
        }
      >
        <AuthErrorText message="Sign-in links can only be used once, and only in the browser that started the flow." />
      </AuthShell>
    );
  }

  return <AuthSplash label="Completing sign-in..." />;
}

function readHashParams(): URLSearchParams {
  if (typeof window === "undefined") {
    return new URLSearchParams();
  }

  return new URLSearchParams(window.location.hash.replace(/^#/, ""));
}
