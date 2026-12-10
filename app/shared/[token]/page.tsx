import { Suspense } from "react";
import type { Metadata } from "next";
import { RequireAuth } from "@/components/auth/route-guards";
import { AuthSplash } from "@/components/auth/auth-ui";
import { JoinSharedNote } from "@/components/notes/join-shared-note";

export const metadata: Metadata = {
  title: "Shared note - Scholia Notes",
};

/**
 * Where a share link lands. Signing in is required (RequireAuth sends a
 * signed-out visitor to sign in and back here), then the visitor joins the
 * note and is taken to it.
 */
export default async function SharedNotePage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;

  return (
    <Suspense fallback={<AuthSplash label="Opening shared note..." />}>
      <RequireAuth>
        <JoinSharedNote token={token} />
      </RequireAuth>
    </Suspense>
  );
}
