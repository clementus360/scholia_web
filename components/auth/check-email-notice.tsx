"use client";

import { useState } from "react";
import { useSearchParams } from "next/navigation";
import { AuthError as AuthErrorText, AuthLink, AuthNotice, AuthShell } from "@/components/auth/auth-ui";
import { authCallbackUrl, authErrorMessage, describeAuthError, getSupabaseClient } from "@/lib/supabase";

/**
 * Shown straight after an email signup. Until the address is confirmed the user
 * has no session at all, so this says exactly that rather than letting them
 * bounce off the sign-in screen with a credential error.
 */
export function CheckEmailNotice() {
  const searchParams = useSearchParams();
  const email = searchParams.get("email")?.trim() ?? "";
  const isExistingAccount = searchParams.get("existing") === "1";

  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [isResending, setIsResending] = useState(false);

  const handleResend = async () => {
    setError(null);
    setNotice(null);
    setIsResending(true);

    try {
      const { error: resendError } = await getSupabaseClient().auth.resend({
        type: "signup",
        email,
        options: { emailRedirectTo: authCallbackUrl() },
      });

      if (resendError) {
        setError(describeAuthError(resendError));
        return;
      }

      setNotice(`Confirmation email sent again to ${email}.`);
    } catch (caught) {
      setError(authErrorMessage(caught, "Failed to resend the confirmation email."));
    } finally {
      setIsResending(false);
    }
  };

  return (
    <AuthShell
      eyebrow="Confirm your email"
      title="Check your inbox"
      description={
        <>
          We sent a confirmation link to{" "}
          <span className="font-semibold text-[#1d1813]">{email || "your email address"}</span>. You
          will not be signed in until you open it, so your account has no session yet.
        </>
      }
      footer={
        <p>
          Already confirmed? <AuthLink href="/sign-in">Sign in</AuthLink>
        </p>
      }
    >
      {isExistingAccount ? (
        <AuthNotice message="If this address already has an account, no new account was created - use the existing one or reset its password." />
      ) : null}

      <p className="mt-4 text-sm leading-6 text-[#6f6458]">
        The link opens Scholia and finishes signing you in. It can take a minute to arrive, and it
        is worth checking your spam folder.
      </p>

      {email ? (
        <button
          type="button"
          onClick={() => void handleResend()}
          disabled={isResending}
          className="mt-4 inline-flex w-full items-center justify-center rounded-xl border border-black/10 bg-white px-4 py-2.5 text-sm font-semibold text-[#3c332a] transition hover:bg-[#f8f5f0] disabled:cursor-not-allowed disabled:text-[#a49a8e]"
        >
          {isResending ? "Sending..." : "Resend confirmation email"}
        </button>
      ) : null}

      <AuthNotice message={notice} />
      <AuthErrorText message={error} />
    </AuthShell>
  );
}
