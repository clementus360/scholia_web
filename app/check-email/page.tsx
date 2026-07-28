import { Suspense } from "react";
import type { Metadata } from "next";
import { CheckEmailNotice } from "@/components/auth/check-email-notice";
import { AuthSplash } from "@/components/auth/auth-ui";

export const metadata: Metadata = {
  title: "Confirm your email - Scholia Notes",
};

export default function CheckEmailPage() {
  return (
    <Suspense fallback={<AuthSplash label="Loading..." />}>
      <CheckEmailNotice />
    </Suspense>
  );
}
