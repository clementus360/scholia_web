"use client";

import { useEffect } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useAuth } from "@/components/auth-provider";
import { AuthSplash } from "@/components/auth/auth-ui";
import { safeNextPath, signInPathFor, strayAuthCallbackUrl } from "@/lib/navigation";

/**
 * Guards run on the client because the session lives in browser storage under
 * `supabase-js` control, so no server middleware can see it.
 */
export function RequireAuth({ children }: { children: React.ReactNode }) {
  const { status } = useAuth();
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const strayCallback = strayAuthCallbackUrl(pathname, searchParams);

  useEffect(() => {
    if (status !== "signed-out") {
      return;
    }

    // A sign-in link that landed here instead of `/auth/callback` still carries
    // everything the exchange needs, so finish it rather than sending the user
    // to sign in with the code discarded.
    router.replace(strayCallback ?? signInPathFor(pathname, searchParams.toString()));
  }, [pathname, router, searchParams, status, strayCallback]);

  if (status === "loading") {
    return <AuthSplash label="Checking access..." />;
  }

  if (status === "signed-out") {
    return <AuthSplash label="Redirecting to sign in..." />;
  }

  return <>{children}</>;
}

/** Keeps signed-in users off the sign-in, sign-up and recovery screens. */
export function RequireGuest({ children }: { children: React.ReactNode }) {
  const { status } = useAuth();
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const next = safeNextPath(searchParams.get("next"));
  const strayCallback = strayAuthCallbackUrl(pathname, searchParams);

  useEffect(() => {
    if (strayCallback) {
      // A misrouted sign-in link is worth completing even on a guest screen.
      router.replace(strayCallback);
      return;
    }

    if (status !== "signed-in") {
      return;
    }

    router.replace(next);
  }, [next, router, status, strayCallback]);

  if (status === "loading") {
    return <AuthSplash label="Checking access..." />;
  }

  if (status === "signed-in" || strayCallback) {
    return <AuthSplash label="Completing sign-in..." />;
  }

  return <>{children}</>;
}
