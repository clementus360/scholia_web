"use client";

import { useState } from "react";

/**
 * The person's provider picture, or their initial when there is none or it
 * fails to load. Sent without a referrer: Google's image host refuses some
 * requests that carry one, and it need not learn which page shows it.
 */
export function AccountAvatar({
  name,
  avatarUrl,
  className = "h-7 w-7 text-xs",
}: {
  name: string;
  avatarUrl: string | null;
  className?: string;
}) {
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const initial = name.trim().charAt(0).toUpperCase() || "?";

  if (avatarUrl && failedUrl !== avatarUrl) {
    return (
      // eslint-disable-next-line @next/next/no-img-element -- a small remote avatar; the image optimizer would need every provider host allow-listed
      <img
        src={avatarUrl}
        alt=""
        referrerPolicy="no-referrer"
        onError={() => setFailedUrl(avatarUrl)}
        className={`shrink-0 rounded-full bg-sunken object-cover ${className}`}
      />
    );
  }
  return (
    <span
      aria-hidden="true"
      className={`flex shrink-0 items-center justify-center rounded-full bg-rubric-soft font-semibold text-ink ${className}`}
    >
      {initial}
    </span>
  );
}
