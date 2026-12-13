/**
 * Formatting helpers for the dictionary and source prose that ships inside the
 * verse context payload. The upstream text is public-domain reference material
 * with its own typographic conventions (bracketed citations, run-together
 * abbreviations), so it needs shaping before it can be rendered.
 */

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/** Flattens markdown-style links to their label and collapses ellipses. */
export function cleanDictionaryText(value: string | null | undefined): string {
  if (typeof value !== "string") {
    return "";
  }

  return value
    .replace(/\[([^\]]+)]\([^)]*\)/g, "$1")
    .replace(/\.{2,}/g, ".")
    .trim();
}

const SCRIPTURE_CITATION_PATTERN =
  /\(?((?:[1-3]\s*)?[A-Z][a-z]{1,6}\.?(?:\s+[A-Z][a-z]{1,6}\.?)?\s+\d+:\d+(?:-\d+)?(?:,\s*\d+(?:-\d+)?)*(?:;\s*\d+:\d+(?:-\d+)?(?:,\s*\d+(?:-\d+)?)*)*)\)?/g;

/**
 * Renders reference prose as paragraphs with scripture citations lifted into
 * superscripts.
 *
 * The input is escaped before any markup is added, so the only tags in the
 * result are the ones added here. Callers pass the result to
 * `dangerouslySetInnerHTML`; do not change the order of these steps.
 */
export function formatStructuredTextHtml(value: string | null | undefined): string {
  const cleaned = cleanDictionaryText(value).replace(/\r\n/g, "\n");

  if (!cleaned) {
    return "";
  }

  const paragraphs = cleaned
    .split(/\n{2,}/)
    .map((paragraph) => paragraph.trim())
    .filter(Boolean);

  const blocks =
    paragraphs.length > 0
      ? paragraphs
      : cleaned
          .split(/\n+/)
          .map((paragraph) => paragraph.trim())
          .filter(Boolean);

  return blocks
    .map((paragraph) => {
      const normalizedWhitespace = paragraph.replace(/\s+/g, " ");
      const escaped = escapeHtml(normalizedWhitespace);
      const withReferences = escaped.replace(
        SCRIPTURE_CITATION_PATTERN,
        (match) => `<sup class="structured-reference">${match}</sup>`,
      );
      const withStyledSeparators = withReferences.replace(
        /(<sup class="structured-reference">[^<]+<\/sup>)(;)/g,
        '$1<sup class="structured-reference-separator">$2</sup>',
      );

      return `<p>${withStyledSeparators}</p>`;
    })
    .join("");
}

/** Pulls the bracketed scripture citations out of a dictionary entry. */
export function extractLinkedReferences(value: string | null | undefined): string[] {
  if (typeof value !== "string") {
    return [];
  }

  const references = new Set<string>();
  const bracketed = value.match(/\[([^\]]+)]/g) ?? [];

  for (const match of bracketed) {
    const cleaned = match.replace(/^\[|]$/g, "").trim();

    if (/\d/.test(cleaned) && /[A-Za-z]/.test(cleaned)) {
      references.add(cleaned);
    }
  }

  return Array.from(references);
}

/**
 * Formats a year from the people dataset, which counts years before the common
 * era as negative numbers and uses 0 for "unknown".
 */
export function formatHistoricalYear(value: number | null | undefined): string {
  if (typeof value !== "number" || !Number.isFinite(value) || value === 0) {
    return "Unknown";
  }

  if (value < 0) {
    return `${Math.abs(value)} BCE`;
  }

  return `${value} CE`;
}

export function formatCoordinate(value: number | null | undefined, axis: "lat" | "lng"): string {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    return "—";
  }

  const absolute = Math.abs(value).toFixed(4);

  if (axis === "lat") {
    return `${absolute}° ${value >= 0 ? "N" : "S"}`;
  }

  return `${absolute}° ${value >= 0 ? "E" : "W"}`;
}

/**
 * Event dates arrive as a bare year string, negative for BCE ("-824").
 * Anything that is not a plain year is passed through untouched.
 */
export function formatEventDate(value: string): string {
  if (!value) {
    return "";
  }

  // Plain years ("-1920") and full dates ("0048-02-01"): the day and month are
  // the dataset's convention for ordering, not a claim to know them.
  const match = value.trim().match(/^(-?)(\d{1,4})(?:-\d{2}(?:-\d{2})?)?$/);
  if (match) {
    return formatHistoricalYear(Number(match[2]) * (match[1] ? -1 : 1));
  }

  return value;
}

const DURATION_UNITS: Record<string, string> = {
  D: "day",
  W: "week",
  M: "month",
  Y: "year",
};

/** Expands the dataset's duration codes ("1D", "3Y") into readable text. */
export function formatEventDuration(value: string): string {
  const match = value.trim().match(/^(\d+)\s*([DWMY])$/i);

  if (!match) {
    return value;
  }

  const amount = Number(match[1]);
  const unit = DURATION_UNITS[match[2].toUpperCase()];

  if (!unit) {
    return value;
  }

  return `${amount} ${unit}${amount === 1 ? "" : "s"}`;
}

/**
 * "c. 1997–1821 BCE", or null unless both ends are known: half a lifespan
 * ("1997 BCE – Unknown") says less than none.
 */
export function formatLifespan(birthYear: number | null, deathYear: number | null): string | null {
  if (!birthYear || !deathYear) {
    return null;
  }
  if (birthYear < 0 && deathYear < 0) {
    return `c. ${Math.abs(birthYear)}–${Math.abs(deathYear)} BCE`;
  }
  if (birthYear > 0 && deathYear > 0) {
    return `c. ${birthYear}–${deathYear} CE`;
  }
  return `c. ${formatHistoricalYear(birthYear)} – ${formatHistoricalYear(deathYear)}`;
}

/**
 * A place's name as a reader should see it. The dataset numbers places that
 * share a name ("Bethel 1", "Jezreel 2"); the number is a key, not a name.
 */
export function displayPlaceName(name: string): string {
  return name.replace(/\s+\d+$/, "").trim() || name;
}
