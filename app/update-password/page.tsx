import type { Metadata } from "next";
import { UpdatePasswordForm } from "@/components/auth/update-password-form";

export const metadata: Metadata = {
  title: "Choose a new password - Scholia Notes",
};

// Not wrapped in a guard: the recovery session that `/auth/callback` leaves
// behind is what authorizes this screen, and the form explains it itself when
// that session is missing.
export default function UpdatePasswordPage() {
  return <UpdatePasswordForm />;
}
