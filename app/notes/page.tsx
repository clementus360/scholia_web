import { Suspense } from "react";
import type { Metadata } from "next";
import { ScholiaStudio } from "@/components/scholia-studio";
import { RequireAuth } from "@/components/auth/route-guards";
import { AuthSplash } from "@/components/auth/auth-ui";

export const metadata: Metadata = {
  title: "Your notes - Scholia",
};

export default function NotesPage() {
  return (
    <Suspense fallback={<AuthSplash label="Loading..." />}>
      <RequireAuth>
        <ScholiaStudio />
      </RequireAuth>
    </Suspense>
  );
}
