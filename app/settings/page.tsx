import { Suspense } from "react";
import type { Metadata } from "next";
import { RequireAuth } from "@/components/auth/route-guards";
import { AuthSplash } from "@/components/auth/auth-ui";
import { SettingsPage } from "@/components/settings/settings-page";

export const metadata: Metadata = {
  title: "Settings - Scholia",
};

export default function Settings() {
  return (
    <Suspense fallback={<AuthSplash label="Loading..." />}>
      <RequireAuth>
        <SettingsPage />
      </RequireAuth>
    </Suspense>
  );
}
