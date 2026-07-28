import { Suspense } from "react";
import { ScholiaStudio } from "@/components/scholia-studio";
import { RequireAuth } from "@/components/auth/route-guards";
import { AuthSplash } from "@/components/auth/auth-ui";

export default function Home() {
  return (
    <Suspense fallback={<AuthSplash label="Loading..." />}>
      <RequireAuth>
        <ScholiaStudio />
      </RequireAuth>
    </Suspense>
  );
}
