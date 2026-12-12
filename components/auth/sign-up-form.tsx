"use client";

import { useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useAuth } from "@/components/auth-provider";
import {
  AuthDivider,
  AuthError as AuthErrorText,
  AuthField,
  AuthLink,
  AuthShell,
  AuthSubmitButton,
  GoogleButton,
} from "@/components/auth/auth-ui";
import { authCallbackUrl, authErrorMessage, describeAuthError, getSupabaseClient } from "@/lib/supabase";
import { safeNextPath } from "@/lib/navigation";

export function SignUpForm() {
  const { configError } = useAuth();
  const router = useRouter();
  const searchParams = useSearchParams();
  const next = safeNextPath(searchParams.get("next"));

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState<"password" | "google" | null>(null);

  const isBusy = pending !== null;

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    const trimmedEmail = email.trim();

    if (password !== confirmPassword) {
      setError("The two passwords do not match.");
      return;
    }

    setError(null);
    setPending("password");

    try {
      const { data, error: signUpError } = await getSupabaseClient().auth.signUp({
        email: trimmedEmail,
        password,
        options: { emailRedirectTo: authCallbackUrl(next) },
      });

      if (signUpError) {
        setError(describeAuthError(signUpError));
        return;
      }

      // When confirmations are on, Supabase hides whether an address is already
      // taken by returning a user with no linked identities and sending no new
      // account email. The confirmation notice is still the honest next step.
      const isExistingAccount = (data.user?.identities?.length ?? 0) === 0;

      if (!data.session) {
        // No session means the address has to be confirmed first.
        router.replace(
          `/check-email?email=${encodeURIComponent(trimmedEmail)}${
            isExistingAccount ? "&existing=1" : ""
          }`,
        );
        return;
      }

      // Confirmations are off in this project, so the session is live already
      // and the guard forwards the user on.
    } catch (caught) {
      setError(authErrorMessage(caught, "Failed to create your account."));
    } finally {
      setPending(null);
    }
  };

  const handleGoogle = async () => {
    setError(null);
    setPending("google");

    try {
      const { error: oauthError } = await getSupabaseClient().auth.signInWithOAuth({
        provider: "google",
        options: { redirectTo: authCallbackUrl(next) },
      });

      // Google may not be enabled in the Supabase project yet, in which case
      // this returns a "provider is not enabled" error instead of redirecting.
      if (oauthError) {
        setError(oauthError.message);
        setPending(null);
      }
    } catch (caught) {
      setError(authErrorMessage(caught, "Failed to start Google sign-in."));
      setPending(null);
    }
  };

  if (configError) {
    return (
      <AuthShell eyebrow="Scholia Access" title="Sign up unavailable" description={configError} />
    );
  }

  return (
    <AuthShell
      eyebrow="Free for everyone"
      title="Start writing with Scripture beside you"
      description="Create an account in seconds. Your notes stay private until you choose to share or publish them."
      footer={
        <p>
          Already have an account? <AuthLink href={signInHref(next)}>Sign in</AuthLink>
        </p>
      }
    >
      <form className="mt-5 space-y-4" onSubmit={handleSubmit}>
        <AuthField
          id="email"
          label="Email"
          type="email"
          value={email}
          autoComplete="email"
          placeholder="you@example.com"
          disabled={isBusy}
          onChange={setEmail}
        />
        <AuthField
          id="password"
          label="Password"
          type="password"
          value={password}
          autoComplete="new-password"
          placeholder="Choose a password"
          disabled={isBusy}
          onChange={setPassword}
        />
        <AuthField
          id="confirm-password"
          label="Confirm password"
          type="password"
          value={confirmPassword}
          autoComplete="new-password"
          placeholder="Repeat your password"
          disabled={isBusy}
          onChange={setConfirmPassword}
        />

        <AuthSubmitButton disabled={isBusy}>
          {pending === "password" ? "Creating account..." : "Create account"}
        </AuthSubmitButton>
      </form>

      <AuthDivider />

      <GoogleButton
        label={pending === "google" ? "Opening Google..." : "Continue with Google"}
        disabled={isBusy}
        onClick={() => void handleGoogle()}
      />

      <AuthErrorText message={error} />
    </AuthShell>
  );
}

function signInHref(next: string): string {
  return next === "/notes" ? "/sign-in" : `/sign-in?next=${encodeURIComponent(next)}`;
}
