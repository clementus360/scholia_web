/**
 * Per-note layout preferences, kept in this browser only. They are about how a
 * note is shown, not what it says, so they live beside the note rather than in
 * it and are not synced between devices.
 */

const FULL_WIDTH_KEY = "scholia:full-width-notes";

function readFullWidthIds(): Set<number> {
  if (typeof window === "undefined") return new Set();

  try {
    const parsed: unknown = JSON.parse(window.localStorage.getItem(FULL_WIDTH_KEY) ?? "[]");
    return new Set(Array.isArray(parsed) ? parsed.filter((id): id is number => typeof id === "number") : []);
  } catch {
    return new Set();
  }
}

export function isNoteFullWidth(noteId: number): boolean {
  return readFullWidthIds().has(noteId);
}

export function setNoteFullWidth(noteId: number, fullWidth: boolean): void {
  if (typeof window === "undefined") return;

  const ids = readFullWidthIds();
  if (fullWidth) ids.add(noteId);
  else ids.delete(noteId);

  try {
    window.localStorage.setItem(FULL_WIDTH_KEY, JSON.stringify([...ids]));
  } catch {
    // Storage full or disabled: the toggle still works for this visit.
  }
}
