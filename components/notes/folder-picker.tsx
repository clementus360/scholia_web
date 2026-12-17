"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { normalizeFolderName, MAX_FOLDER_LENGTH } from "@/lib/folders";

/**
 * The note's folder, shown above its title, and a menu to move it: any
 * existing folder, no folder, or a new one named on the spot.
 */
export function FolderPicker({
  folder,
  folders,
  onMove,
}: {
  folder: string;
  folders: string[];
  onMove: (folder: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<string | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);

  const close = useCallback(() => {
    setOpen(false);
    setDraft(null);
  }, []);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) close();
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") close();
    };
    window.addEventListener("pointerdown", onPointerDown);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("keydown", onKey);
    };
  }, [open, close]);

  const choose = (next: string) => {
    close();
    if (next !== folder) onMove(next);
  };

  return (
    <div ref={rootRef} className="relative flex max-w-full">
      <button
        type="button"
        onClick={() => (open ? close() : setOpen(true))}
        aria-haspopup="menu"
        aria-expanded={open}
        title="Move to a folder"
        aria-label={`Folder: ${folder || "none"}. Move to a folder`}
        className="-ml-1.5 inline-flex shrink-0 items-center gap-1.5 rounded-lg px-1.5 py-0.5 text-xs font-medium text-ink-3 transition hover:bg-sunken hover:text-ink"
      >
        <FolderGlyph />
        <span className="max-w-[18rem] truncate">{folder || "No folder"}</span>
        <svg aria-hidden="true" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.8" className="h-3 w-3 shrink-0">
          <path strokeLinecap="round" strokeLinejoin="round" d="m4 6 4 4 4-4" />
        </svg>
      </button>

      {open ? (
        <div
          role="menu"
          aria-label="Move note to folder"
          className="absolute left-0 top-7 z-40 w-64 rounded-2xl border border-line bg-surface p-1.5 shadow-pop"
        >
          <p className="px-2.5 pb-1 pt-1.5 text-xs font-semibold text-ink-3">Move to</p>
          <div className="max-h-64 overflow-y-auto">
            {folders.map((name) => (
              <MenuRow key={name} selected={name === folder} onClick={() => choose(name)}>
                <FolderGlyph />
                <span className="truncate">{name}</span>
              </MenuRow>
            ))}
            <MenuRow selected={folder === ""} onClick={() => choose("")}>
              <span aria-hidden="true" className="h-3.5 w-3.5 shrink-0 rounded-full border border-dashed border-line-strong" />
              No folder
            </MenuRow>
          </div>
          <div className="mt-1 border-t border-line pt-1">
            {draft === null ? (
              <button
                type="button"
                role="menuitem"
                onClick={() => setDraft("")}
                className="flex w-full items-center gap-2 rounded-xl px-2.5 py-2 text-left text-sm font-medium text-rubric transition hover:bg-paper"
              >
                <PlusGlyph /> New folder…
              </button>
            ) : (
              <form
                onSubmit={(event) => {
                  event.preventDefault();
                  const name = normalizeFolderName(draft);
                  if (name) choose(name);
                }}
                className="flex items-center gap-1.5 p-1"
              >
                <input
                  autoFocus
                  value={draft}
                  onChange={(event) => setDraft(event.target.value)}
                  placeholder="Folder name"
                  aria-label="New folder name"
                  maxLength={MAX_FOLDER_LENGTH}
                  className="min-w-0 flex-1 rounded-lg border border-line bg-paper px-2.5 py-1.5 text-sm text-ink outline-none focus:border-ink"
                />
                <button
                  type="submit"
                  disabled={!normalizeFolderName(draft)}
                  className="rounded-full bg-rubric px-3 py-1.5 text-xs font-medium text-on-fill transition hover:bg-rubric-2 disabled:bg-rubric/40"
                >
                  Move
                </button>
              </form>
            )}
          </div>
        </div>
      ) : null}
    </div>
  );
}

function MenuRow({ selected, onClick, children }: { selected: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      role="menuitemradio"
      aria-checked={selected}
      onClick={onClick}
      className={`flex w-full items-center gap-2 rounded-xl px-2.5 py-2 text-left text-sm transition hover:bg-paper ${
        selected ? "font-semibold text-ink" : "text-ink-2"
      }`}
    >
      {children}
      {selected ? (
        <svg aria-hidden="true" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.8" className="ml-auto h-3.5 w-3.5 shrink-0 text-rubric">
          <path strokeLinecap="round" strokeLinejoin="round" d="m3.5 8.5 3 3 6-7" />
        </svg>
      ) : null}
    </button>
  );
}

export function FolderGlyph({ className = "h-3.5 w-3.5" }: { className?: string }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4" className={`${className} shrink-0`}>
      <path strokeLinejoin="round" d="M2 4.5A1.5 1.5 0 0 1 3.5 3h2.6l1.4 1.5h5A1.5 1.5 0 0 1 14 6v5.5A1.5 1.5 0 0 1 12.5 13h-9A1.5 1.5 0 0 1 2 11.5z" />
    </svg>
  );
}

function PlusGlyph() {
  return (
    <svg aria-hidden="true" viewBox="0 0 12 12" className="h-3 w-3 shrink-0">
      <path d="M6 1v10M1 6h10" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  );
}
