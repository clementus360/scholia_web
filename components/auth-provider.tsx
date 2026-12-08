"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import type { Session } from "@supabase/supabase-js";
import { getSupabaseClient } from "@/lib/supabase";
import { fetchAuthMe } from "@/lib/scholia";
import type { Principal } from "@/lib/types";

export type AuthStatus = "loading" | "signed-in" | "signed-out";

type AuthContextValue = {
  status: AuthStatus;
  session: Session | null;
  /** The API's view of the caller, from `/auth/me`. Null while signed out. */
  principal: Principal | null;
  /** Set when `/auth/me` could not be reached; the session is still valid. */
  principalError: string | null;
  /** Set when the Supabase environment variables are missing. */
  configError: string | null;
  signOut: () => Promise<void>;
};

const AuthContext = createContext<AuthContextValue | null>(null);

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);

  if (!context) {
    throw new Error("useAuth must be used within an AuthProvider.");
  }

  return context;
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [hasResolvedSession, setHasResolvedSession] = useState(false);
  const [principal, setPrincipal] = useState<Principal | null>(null);
  const [principalError, setPrincipalError] = useState<string | null>(null);
  const [configError, setConfigError] = useState<string | null>(null);

  // The access token is deliberately never copied into state or storage of our
  // own: `supabase-js` owns it and rotates it, and request code reads it back
  // out at send time. Only the session object is mirrored here so the UI can
  // react to signing in and out.
  useEffect(() => {
    let supabase;

    try {
      supabase = getSupabaseClient();
    } catch (error) {
      setConfigError(error instanceof Error ? error.message : "Supabase is not configured.");
      setHasResolvedSession(true);
      return;
    }

    // `onAuthStateChange` emits INITIAL_SESSION as soon as the stored session
    // has been read, which covers the app-load case as well as later changes.
    const { data } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession);
      setHasResolvedSession(true);
    });

    return () => {
      data.subscription.unsubscribe();
    };
  }, []);

  const userId = session?.user.id ?? null;

  // Bootstrap against the API once the session is known, and again whenever the
  // signed-in user changes. Runs while signed out too, which is the documented
  // bootstrap call and confirms the API is reachable.
  useEffect(() => {
    if (!hasResolvedSession) {
      return;
    }

    let isActive = true;

    setPrincipalError(null);

    fetchAuthMe()
      .then((nextPrincipal) => {
        if (isActive) {
          setPrincipal(nextPrincipal);
        }
      })
      .catch((error: unknown) => {
        if (!isActive) {
          return;
        }

        setPrincipal(null);
        setPrincipalError(
          error instanceof Error ? error.message : "Could not reach the Scholia API.",
        );
      });

    return () => {
      isActive = false;
    };
  }, [hasResolvedSession, userId]);

  const signOut = useCallback(async () => {
    try {
      await getSupabaseClient().auth.signOut();
    } finally {
      // The auth state listener normally clears this, but a failed sign-out
      // should still drop the local session rather than leave a stale one.
      setSession(null);
      setPrincipal(null);
    }
  }, []);

  const value = useMemo<AuthContextValue>(() => {
    const status: AuthStatus = !hasResolvedSession
      ? "loading"
      : session
        ? "signed-in"
        : "signed-out";

    return { status, session, principal, principalError, configError, signOut };
  }, [configError, hasResolvedSession, principal, principalError, session, signOut]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
