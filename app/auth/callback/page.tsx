import { Suspense } from "react";
import type { Metadata } from "next";
import { AuthCallback } from "@/components/auth/auth-callback";
import { AuthSplash } from "@/components/auth/auth-ui";

export const metadata: Metadata = {
  title: "Completing sign-in - Scholia Notes",
};

export default function AuthCallbackPage() {
  return (
    <Suspense fallback={<AuthSplash label="Completing sign-in..." />}>
      <AuthCallback />
    </Suspense>
  );
}
