import { Suspense } from "react";
import type { Metadata } from "next";
import { RequireGuest } from "@/components/auth/route-guards";
import { SignUpForm } from "@/components/auth/sign-up-form";
import { AuthSplash } from "@/components/auth/auth-ui";

export const metadata: Metadata = {
  title: "Create an account - Scholia Notes",
};

export default function SignUpPage() {
  return (
    <Suspense fallback={<AuthSplash label="Loading..." />}>
      <RequireGuest>
        <SignUpForm />
      </RequireGuest>
    </Suspense>
  );
}
