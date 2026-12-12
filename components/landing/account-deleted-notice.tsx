"use client";

import { useSearchParams } from "next/navigation";

/** Shown after Settings deletes an account and lands here. */
export function AccountDeletedNotice() {
  const params = useSearchParams();
  if (params.get("account") !== "deleted") return null;
  return (
    <p role="status" className="bg-ink px-5 py-3 text-center text-sm text-paper">
      Your account and its notes have been deleted.
    </p>
  );
}
