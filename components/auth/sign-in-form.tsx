"use client";

import { useState } from "react";
import { useSearchParams } from "next/navigation";
import type { AuthError } from "@supabase/supabase-js";
import { useAuth } from "@/components/auth-provider";
import {
  AuthDivider,
  AuthError as AuthErrorText,
  AuthField,
  AuthLink,
  AuthNotice,
  AuthShell,
  AuthSubmitButton,
  GoogleButton,
} from "@/components/auth/auth-ui";
import { authCallbackUrl, authErrorMessage, describeAuthError, getSupabaseClient } from "@/lib/supabase";
import { safeNextPath } from "@/lib/navigation";

export function SignInForm() {
  const { configError } = useAuth();
  const searchParams = useSearchParams();
  const next = safeNextPath(searchParams.get("next"));

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [needsConfirmation, setNeedsConfirmation] = useState(false);
  const [pending, setPending] = useState<"password" | "google" | "resend" | null>(null);

  const isBusy = pending !== null;

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    setError(null);
    setNotice(null);
    setNeedsConfirmation(false);
    setPending("password");

    try {
      const { error: signInError } = await getSupabaseClient().auth.signInWithPassword({
        email: email.trim(),
        password,
      });

      if (signInError) {
        // An unconfirmed signup has no session, and the raw message reads like
        // a credential failure, so it gets its own explanation.
        if (isEmailNotConfirmed(signInError)) {
          setNeedsConfirmation(true);
          setNotice(
            "This email address has not been confirmed yet. Open the confirmation link we emailed you, then sign in again.",
          );
          return;
        }

        setError(signInError.message);
        return;
      }

      // The route guard sends the user on once the session lands.
    } catch (caught) {
      setError(authErrorMessage(caught, "Failed to sign in."));
    } finally {
      setPending(null);
    }
  };

  const handleResendConfirmation = async () => {
    setError(null);
    setPending("resend");

    try {
      const { error: resendError } = await getSupabaseClient().auth.resend({
        type: "signup",
        email: email.trim(),
        options: { emailRedirectTo: authCallbackUrl(next) },
      });

      if (resendError) {
        setError(describeAuthError(resendError));
        return;
      }

      setNotice(`Confirmation email sent again to ${email.trim()}.`);
    } catch (caught) {
      setError(authErrorMessage(caught, "Failed to resend the confirmation email."));
    } finally {
      setPending(null);
    }
  };

  const handleGoogle = async () => {
    setError(null);
    setNotice(null);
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

      // On success the browser is already navigating to Google.
    } catch (caught) {
      setError(authErrorMessage(caught, "Failed to start Google sign-in."));
      setPending(null);
    }
  };

  if (configError) {
    return (
      <AuthShell eyebrow="Scholia Access" title="Sign in unavailable" description={configError} />
    );
  }

  return (
    <AuthShell
      eyebrow="Welcome back"
      title="Sign in to Scholia"
      description="Pick up your sermons and studies where you left them."
      footer={
        <div className="space-y-2">
          <p>
            New to Scholia? <AuthLink href={signUpHref(next)}>Create an account</AuthLink>
          </p>
          <p>
            Forgot your password? <AuthLink href="/forgot-password">Reset it</AuthLink>
          </p>
        </div>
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
          autoComplete="current-password"
          placeholder="Your password"
          disabled={isBusy}
          onChange={setPassword}
        />

        <AuthSubmitButton disabled={isBusy}>
          {pending === "password" ? "Signing in..." : "Sign in"}
        </AuthSubmitButton>
      </form>

      <AuthDivider />

      <GoogleButton
        label={pending === "google" ? "Opening Google..." : "Continue with Google"}
        disabled={isBusy}
        onClick={() => void handleGoogle()}
      />

      <AuthNotice message={notice} />

      {needsConfirmation ? (
        <button
          type="button"
          onClick={() => void handleResendConfirmation()}
          disabled={isBusy || !email.trim()}
          className="mt-3 text-sm font-semibold text-ink transition hover:text-ink disabled:cursor-not-allowed disabled:text-ink-3"
        >
          {pending === "resend" ? "Sending..." : "Resend confirmation email"}
        </button>
      ) : null}

      <AuthErrorText message={error} />
    </AuthShell>
  );
}

function signUpHref(next: string): string {
  return next === "/notes" ? "/sign-up" : `/sign-up?next=${encodeURIComponent(next)}`;
}

function isEmailNotConfirmed(error: AuthError): boolean {
  return error.code === "email_not_confirmed" || /email not confirmed/i.test(error.message);
}
