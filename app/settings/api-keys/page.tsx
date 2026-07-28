import { Suspense } from "react";
import type { Metadata } from "next";
import { RequireAuth } from "@/components/auth/route-guards";
import { ApiKeysPanel } from "@/components/settings/api-keys-panel";
import { AuthSplash } from "@/components/auth/auth-ui";

export const metadata: Metadata = {
  title: "API keys - Scholia Notes",
};

export default function ApiKeysPage() {
  return (
    <Suspense fallback={<AuthSplash label="Loading..." />}>
      <RequireAuth>
        <ApiKeysPanel />
      </RequireAuth>
    </Suspense>
  );
}
