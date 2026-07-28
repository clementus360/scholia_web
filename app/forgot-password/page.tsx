import { Suspense } from "react";
import type { Metadata } from "next";
import { RequireGuest } from "@/components/auth/route-guards";
import { ForgotPasswordForm } from "@/components/auth/forgot-password-form";
import { AuthSplash } from "@/components/auth/auth-ui";

export const metadata: Metadata = {
  title: "Reset your password - Scholia Notes",
};

export default function ForgotPasswordPage() {
  return (
    <Suspense fallback={<AuthSplash label="Loading..." />}>
      <RequireGuest>
        <ForgotPasswordForm />
      </RequireGuest>
    </Suspense>
  );
}
