"use client";

import { useState } from "react";
import { useAuth } from "@/components/auth-provider";
import {
  AuthError as AuthErrorText,
  AuthField,
  AuthLink,
  AuthNotice,
  AuthShell,
  AuthSubmitButton,
} from "@/components/auth/auth-ui";
import { authCallbackUrl, authErrorMessage, describeAuthError, getSupabaseClient } from "@/lib/supabase";

export function ForgotPasswordForm() {
  const { configError } = useAuth();

  const [email, setEmail] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [isSending, setIsSending] = useState(false);

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    const trimmedEmail = email.trim();

    setError(null);
    setNotice(null);
    setIsSending(true);

    try {
      // The recovery link lands on the shared callback, which exchanges the
      // code and then forwards to the update-password screen.
      const { error: resetError } = await getSupabaseClient().auth.resetPasswordForEmail(
        trimmedEmail,
        { redirectTo: authCallbackUrl("/update-password") },
      );

      if (resetError) {
        setError(describeAuthError(resetError));
        return;
      }

      setNotice(
        `If ${trimmedEmail} has an account, a password reset link is on its way. Open it in this browser so the reset can complete.`,
      );
    } catch (caught) {
      setError(authErrorMessage(caught, "Failed to send the reset email."));
    } finally {
      setIsSending(false);
    }
  };

  if (configError) {
    return (
      <AuthShell eyebrow="Scholia Access" title="Reset unavailable" description={configError} />
    );
  }

  return (
    <AuthShell
      eyebrow="Scholia Access"
      title="Reset your password"
      description="We will email you a link that lets you choose a new password."
      footer={
        <p>
          Remembered it? <AuthLink href="/sign-in">Back to sign in</AuthLink>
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
          disabled={isSending}
          onChange={setEmail}
        />

        <AuthSubmitButton disabled={isSending}>
          {isSending ? "Sending link..." : "Send reset link"}
        </AuthSubmitButton>
      </form>

      <AuthNotice message={notice} />
      <AuthErrorText message={error} />
    </AuthShell>
  );
}
