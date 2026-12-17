"use client";

import { useLayoutEffect } from "react";
import { readThemePreference, THEME_INIT_SCRIPT } from "@/lib/theme";

/**
 * Applies a saved light/dark choice before the first paint (see lib/theme.ts).
 *
 * The script is only live in the server HTML: on the client it is rendered as
 * text/plain, which stops React warning about a <script> it would never run
 * (pattern from Next's "Preventing flash before hydration" guide). The layout
 * effect re-applies the choice after React's development remount, which
 * resets <html> to the attributes in JSX and so drops data-theme. In
 * production it finds the attribute already set and changes nothing.
 */
export function ThemeScript() {
  useLayoutEffect(() => {
    const preference = readThemePreference();
    if (preference !== "system") document.documentElement.dataset.theme = preference;
  }, []);

  return (
    <script
      type={typeof window === "undefined" ? "text/javascript" : "text/plain"}
      suppressHydrationWarning
      dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }}
    />
  );
}
