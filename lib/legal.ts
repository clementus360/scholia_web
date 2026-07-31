/**
 * The handful of facts the legal pages have to state about who runs Scholia.
 * They live here so the privacy policy, the terms and the footer can never
 * drift apart, and so changing the contact address is a one-line edit.
 */

export const SITE_NAME = "Scholia";

/**
 * Printed on the privacy policy and the terms as the address for privacy
 * requests, takedowns and everything else. Overridable per deployment so a
 * change of address does not need a code change.
 */
export const LEGAL_CONTACT_EMAIL =
  process.env.NEXT_PUBLIC_LEGAL_CONTACT_EMAIL?.trim() || "clement@ishimwe.dev";

/** Shown as "last updated" on both legal pages. Bump when the text changes. */
export const LEGAL_LAST_UPDATED = "31 July 2026";

/** Governing law for the terms, and the home jurisdiction for privacy requests. */
export const GOVERNING_LAW = "Rwanda";

/** How the operator is described in the third person throughout the legal text. */
export const OPERATOR_DESCRIPTION =
  "Scholia is run by an individual, not a company, as a free and non-commercial project.";
