"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/components/auth-provider";
import {
  AuthError as AuthErrorText,
  AuthField,
  AuthLink,
  AuthNotice,
  AuthShell,
  AuthSplash,
  AuthSubmitButton,
} from "@/components/auth/auth-ui";
import { authErrorMessage, getSupabaseClient } from "@/lib/supabase";
import { DEFAULT_SIGNED_IN_PATH } from "@/lib/navigation";

/**
 * Reached from a recovery link, which arrives via `/auth/callback` and leaves a
 * live session behind. A missing session here means the link expired or was
 * opened in a different browser, so this screen explains that instead of
 * bouncing the user to a generic sign-in redirect.
 */
export function UpdatePasswordForm() {
  const { status, configError } = useAuth();
  const router = useRouter();

  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (password !== confirmPassword) {
      setError("The two passwords do not match.");
      return;
    }

    setError(null);
    setNotice(null);
    setIsSaving(true);

    try {
      const { error: updateError } = await getSupabaseClient().auth.updateUser({ password });

      if (updateError) {
        setError(updateError.message);
        return;
      }

      setNotice("Password updated. Taking you to your notes...");
      router.replace(DEFAULT_SIGNED_IN_PATH);
    } catch (caught) {
      setError(authErrorMessage(caught, "Failed to update your password."));
    } finally {
      setIsSaving(false);
    }
  };

  if (configError) {
    return (
      <AuthShell eyebrow="Scholia Access" title="Reset unavailable" description={configError} />
    );
  }

  if (status === "loading") {
    return <AuthSplash label="Checking your reset link..." />;
  }

  if (status === "signed-out") {
    return (
      <AuthShell
        eyebrow="Scholia Access"
        title="This reset link is no longer valid"
        description="Reset links expire, and they only work in the browser that requested them. Request a new one to try again."
        footer={
          <p>
            <AuthLink href="/forgot-password">Send a new reset link</AuthLink>
          </p>
        }
      />
    );
  }

  return (
    <AuthShell
      eyebrow="Scholia Access"
      title="Choose a new password"
      description="This replaces the password on your account."
    >
      <form className="mt-5 space-y-4" onSubmit={handleSubmit}>
        <AuthField
          id="password"
          label="New password"
          type="password"
          value={password}
          autoComplete="new-password"
          placeholder="Choose a password"
          disabled={isSaving}
          onChange={setPassword}
        />
        <AuthField
          id="confirm-password"
          label="Confirm new password"
          type="password"
          value={confirmPassword}
          autoComplete="new-password"
          placeholder="Repeat your password"
          disabled={isSaving}
          onChange={setConfirmPassword}
        />

        <AuthSubmitButton disabled={isSaving}>
          {isSaving ? "Updating..." : "Update password"}
        </AuthSubmitButton>
      </form>

      <AuthNotice message={notice} />
      <AuthErrorText message={error} />
    </AuthShell>
  );
}
