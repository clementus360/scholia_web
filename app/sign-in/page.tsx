import { Suspense } from "react";
import type { Metadata } from "next";
import { RequireGuest } from "@/components/auth/route-guards";
import { SignInForm } from "@/components/auth/sign-in-form";
import { AuthSplash } from "@/components/auth/auth-ui";

export const metadata: Metadata = {
  title: "Sign in - Scholia Notes",
};

// `useSearchParams` in the guard and the form opts this route into client
// rendering up to the nearest Suspense boundary, so one is provided here.
export default function SignInPage() {
  return (
    <Suspense fallback={<AuthSplash label="Loading..." />}>
      <RequireGuest>
        <SignInForm />
      </RequireGuest>
    </Suspense>
  );
}
