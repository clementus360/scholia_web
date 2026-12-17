"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { AccountAvatar } from "@/components/account-avatar";
import { ScholiaMark } from "@/components/auth/auth-ui";
import { FolderGlyph } from "@/components/notes/folder-picker";
import { stripHtml } from "@/lib/editor";
import { MAX_FOLDER_LENGTH, normalizeFolderName } from "@/lib/folders";
import { formatReferenceLabel, parseOsisReference } from "@/lib/reference";
import { NOTE_TEMPLATES } from "@/lib/templates";
import type { LocalNote } from "@/lib/types";

/** What the note list shows. Search looks across every note regardless. */
export type SidebarScope =
  | { kind: "all" }
  | { kind: "shared" }
  | { kind: "unfiled" }
  | { kind: "folder"; name: string }
  | { kind: "tag"; name: string };

type ListMode = "notes" | "passages";

const NOTE_DRAG_TYPE = "application/x-scholia-note";

function sameScope(a: SidebarScope, b: SidebarScope): boolean {
  if (a.kind !== b.kind) return false;
  return !("name" in a) || a.name === (b as { name: string }).name;
}

export function NotesSidebar({
  notes,
  folders,
  activeNoteId,
  selectedVerseId,
  onSelectNote,
  onSelectPassage,
  onCreateNote,
  onCreateFolder,
  onRenameFolder,
  onRemoveFolder,
  onMoveNote,
  onToggleSidebar,
  isOpen,
  isCreatingNote,
  email,
  account,
  onSignOut,
}: {
  notes: LocalNote[];
  /** Every folder of the user's own notes, empty ones included, sorted. */
  folders: string[];
  activeNoteId: number;
  selectedVerseId: string | null;
  onSelectNote: (noteId: number) => void;
  /** Opens a note at one of its passages. */
  onSelectPassage: (noteId: number, verseId: string) => void;
  /** `folder` is where the new note goes: the folder being looked at, or none. */
  onCreateNote: (templateId: string, folder: string) => void;
  onCreateFolder: (name: string) => void;
  onRenameFolder: (from: string, to: string) => void;
  /** Removes the folder; its notes stay, with no folder. */
  onRemoveFolder: (name: string) => void;
  onMoveNote: (noteId: number, folder: string) => void;
  onToggleSidebar: () => void;
  isOpen: boolean;
  isCreatingNote: boolean;
  email: string | null;
  /** Name and picture for the account block; the picture comes from Google. */
  account?: { name: string; avatarUrl: string | null };
  onSignOut: () => void;
}) {
  const [query, setQuery] = useState("");
  const [scope, setScope] = useState<SidebarScope>({ kind: "all" });
  const [mode, setMode] = useState<ListMode>("notes");
  const [isTemplateMenuOpen, setIsTemplateMenuOpen] = useState(false);
  const [isNamingFolder, setIsNamingFolder] = useState(false);

  // The searchable text of every note, built once per change to the list
  // rather than on every keystroke.
  const haystacks = useMemo(() => {
    const map = new Map<number, string>();
    for (const note of notes) {
      map.set(
        note.id,
        [
          note.title,
          stripHtml(note.content),
          note.folder,
          note.tags.join(" "),
          note.ownerName,
          note.verseIds.map(formatReferenceLabel).join(" "),
        ]
          .join(" \n ")
          .toLowerCase(),
      );
    }
    return map;
  }, [notes]);

  const own = useMemo(() => notes.filter((note) => note.role === "owner"), [notes]);
  const sharedCount = notes.length - own.length;

  const folderCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const note of own) if (note.folder) counts.set(note.folder, (counts.get(note.folder) ?? 0) + 1);
    return counts;
  }, [own]);
  const unfiledCount = own.filter((note) => !note.folder).length;

  const allTags = useMemo(() => {
    const counts = new Map<string, number>();
    for (const note of notes) for (const tag of note.tags) counts.set(tag, (counts.get(tag) ?? 0) + 1);
    return Array.from(counts.entries())
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
      .map(([tag, count]) => ({ tag, count }));
  }, [notes]);

  // A folder or tag that has gone (renamed, removed, last note moved out)
  // falls back to every note rather than showing an empty list for nothing.
  const effectiveScope: SidebarScope =
    (scope.kind === "folder" && !folders.includes(scope.name)) ||
    (scope.kind === "tag" && !allTags.some((entry) => entry.tag === scope.name))
      ? { kind: "all" }
      : scope;

  const terms = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const isSearching = terms.length > 0;

  const visible = notes.filter((note) => {
    if (isSearching) {
      const haystack = haystacks.get(note.id) ?? "";
      return terms.every((term) => haystack.includes(term));
    }
    switch (effectiveScope.kind) {
      case "all":
        return true;
      case "shared":
        return note.role !== "owner";
      case "unfiled":
        return note.role === "owner" && !note.folder;
      case "folder":
        return note.role === "owner" && note.folder === effectiveScope.name;
      case "tag":
        return note.tags.includes(effectiveScope.name);
    }
  });

  const scopeFolder = effectiveScope.kind === "folder" ? effectiveScope.name : "";
  const listTitle = isSearching
    ? `Results for “${query.trim()}”`
    : effectiveScope.kind === "all"
      ? "All notes"
      : effectiveScope.kind === "shared"
        ? "Shared with me"
        : effectiveScope.kind === "unfiled"
          ? "No folder"
          : effectiveScope.kind === "tag"
            ? `#${effectiveScope.name}`
            : effectiveScope.name;
  // Rows say which folder a note is in wherever the list mixes folders.
  const showFolderOnRows = isSearching || effectiveScope.kind === "all" || effectiveScope.kind === "tag";

  const select = (next: SidebarScope) => {
    setScope(next);
    setQuery("");
  };

  return (
    <aside className="flex h-full w-full flex-col rounded-none bg-surface px-4 py-4 lg:w-72 lg:py-5 min-[1920px]:w-80">
      <div className="mb-4 flex items-center justify-between">
        <Link href="/" className="inline-flex items-center gap-2 text-[15px] font-semibold tracking-tight text-ink" title="Scholia home">
          <ScholiaMark className="h-6 w-6" />
          Scholia
        </Link>
        <button
          type="button"
          onClick={onToggleSidebar}
          aria-label={isOpen ? "Hide notes sidebar" : "Show notes sidebar"}
          title={isOpen ? "Hide notes sidebar" : "Show notes sidebar"}
          className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-line bg-surface text-ink-3 transition hover:bg-sunken"
        >
          <SidebarToggleIcon side="left" isOpen={isOpen} />
        </button>
      </div>

      <div className="relative">
        <div className="flex">
          <button
            type="button"
            onClick={() => onCreateNote("blank", scopeFolder)}
            disabled={isCreatingNote}
            title={scopeFolder ? `New note in ${scopeFolder}` : "New note"}
            className="flex h-11 min-w-0 flex-1 items-center justify-center gap-2 rounded-l-full bg-rubric px-3 text-sm font-medium text-on-fill transition hover:bg-rubric-2 disabled:cursor-not-allowed disabled:bg-rubric/40"
          >
            <PlusIcon />
            <span className="truncate">{isCreatingNote ? "Adding..." : "New note"}</span>
          </button>
          <button
            type="button"
            onClick={() => setIsTemplateMenuOpen((open) => !open)}
            disabled={isCreatingNote}
            aria-haspopup="menu"
            aria-expanded={isTemplateMenuOpen}
            aria-label="New note from a template"
            title="Start from a template"
            className="flex h-11 w-11 items-center justify-center rounded-r-full border-l border-on-fill/25 bg-rubric text-on-fill transition hover:bg-rubric-2 disabled:cursor-not-allowed disabled:bg-rubric/40"
          >
            <ChevronIcon open={isTemplateMenuOpen} />
          </button>
        </div>

        {isTemplateMenuOpen ? (
          <>
            <div className="fixed inset-0 z-30" aria-hidden="true" onClick={() => setIsTemplateMenuOpen(false)} />
            <div
              role="menu"
              className="absolute left-0 right-0 top-12 z-40 max-h-[70vh] overflow-y-auto rounded-2xl border border-line bg-surface p-1.5 shadow-pop"
            >
              {scopeFolder ? (
                <p className="px-2.5 pb-1 pt-1.5 text-xs text-ink-3">
                  Goes in <span className="font-medium text-ink-2">{scopeFolder}</span>
                </p>
              ) : null}
              {(["sermon", "study", "general"] as const).map((audience) => (
                <div key={audience} className="py-1">
                  <p className="px-2.5 pb-1 pt-1.5 text-xs font-semibold text-ink-3">
                    {audience === "sermon" ? "Preaching" : audience === "study" ? "Bible study" : "Other"}
                  </p>
                  {NOTE_TEMPLATES.filter((template) => template.audience === audience).map((template, templateIndex) => (
                    <button
                      key={template.id}
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setIsTemplateMenuOpen(false);
                        onCreateNote(template.id, scopeFolder);
                      }}
                      className="flex w-full items-start gap-3 rounded-xl px-2.5 py-2 text-left transition hover:bg-paper"
                    >
                      <span aria-hidden="true" className="mt-0.5 w-5 shrink-0 font-mono text-xs leading-5 text-ink-3">
                        {String(templateIndex + 1).padStart(2, "0")}
                      </span>
                      <span>
                        <span className="block text-sm font-semibold text-ink">{template.title}</span>
                        <span className="block text-xs leading-5 text-ink-3">{template.description}</span>
                      </span>
                    </button>
                  ))}
                </div>
              ))}
            </div>
          </>
        ) : null}
      </div>

      <label className="mt-4 flex items-center gap-2 rounded-xl border border-line bg-paper px-3 py-2 focus-within:border-ink">
        <SearchIcon />
        <span className="sr-only">Search all notes</span>
        <input
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Search all notes"
          className="min-w-0 flex-1 bg-transparent text-sm text-ink outline-none placeholder:text-ink-3"
        />
      </label>

      {/* Where notes live: kept in view, so the structure is never a guess. */}
      <nav aria-label="Folders" className="-mx-1 mt-3 max-h-[38%] shrink-0 overflow-y-auto px-1">
        <ScopeRow
          label="All notes"
          count={notes.length}
          icon={<StackIcon />}
          selected={!isSearching && effectiveScope.kind === "all"}
          onSelect={() => select({ kind: "all" })}
        />
        {sharedCount > 0 ? (
          <ScopeRow
            label="Shared with me"
            count={sharedCount}
            icon={<PeopleIcon />}
            selected={!isSearching && effectiveScope.kind === "shared"}
            onSelect={() => select({ kind: "shared" })}
          />
        ) : null}

        <div className="mt-3 flex items-center justify-between px-2 pb-0.5">
          <p className="text-xs font-semibold text-ink-3">Folders</p>
          <button
            type="button"
            onClick={() => setIsNamingFolder(true)}
            aria-label="New folder"
            title="New folder"
            className="inline-flex h-6 w-6 items-center justify-center rounded-md text-ink-3 transition hover:bg-sunken hover:text-ink"
          >
            <PlusIcon />
          </button>
        </div>

        {folders.map((name) => (
          <FolderRow
            key={name}
            name={name}
            count={folderCounts.get(name) ?? 0}
            folders={folders}
            selected={!isSearching && sameScope(effectiveScope, { kind: "folder", name })}
            onSelect={() => select({ kind: "folder", name })}
            onRename={(to) => {
              onRenameFolder(name, to);
              if (sameScope(scope, { kind: "folder", name })) setScope({ kind: "folder", name: to });
            }}
            onRemove={() => onRemoveFolder(name)}
            onDropNote={(noteId) => onMoveNote(noteId, name)}
          />
        ))}

        {isNamingFolder ? (
          <FolderNameForm
            initial=""
            submitLabel="Create"
            existing={folders}
            onSubmit={(name) => {
              setIsNamingFolder(false);
              onCreateFolder(name);
              select({ kind: "folder", name });
            }}
            onCancel={() => setIsNamingFolder(false)}
          />
        ) : folders.length === 0 ? (
          <button
            type="button"
            onClick={() => setIsNamingFolder(true)}
            className="w-full rounded-lg border border-dashed border-line px-3 py-2.5 text-left text-xs leading-5 text-ink-3 transition hover:border-line-strong hover:text-ink-2"
          >
            Group notes by series, book or group. <span className="font-medium text-rubric">New folder</span>
          </button>
        ) : null}

        {folders.length > 0 ? (
          <ScopeRow
            label="No folder"
            count={unfiledCount}
            icon={<span aria-hidden="true" className="h-3.5 w-3.5 rounded-full border border-dashed border-line-strong" />}
            selected={!isSearching && effectiveScope.kind === "unfiled"}
            onSelect={() => select({ kind: "unfiled" })}
            onDropNote={(noteId) => onMoveNote(noteId, "")}
            muted
          />
        ) : null}

        {allTags.length > 0 ? (
          <>
            <p className="mt-3 px-2 pb-1 text-xs font-semibold text-ink-3">Tags</p>
            <div className="flex flex-wrap gap-1.5 px-1">
              {allTags.slice(0, 8).map(({ tag }) => {
                const active = !isSearching && sameScope(effectiveScope, { kind: "tag", name: tag });
                return (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => select(active ? { kind: "all" } : { kind: "tag", name: tag })}
                    aria-pressed={active}
                    className={`rounded-full px-2.5 py-0.5 text-[11px] font-medium transition ${
                      active ? "bg-ink text-paper" : "bg-sunken text-ink-2 hover:bg-line"
                    }`}
                  >
                    #{tag}
                  </button>
                );
              })}
            </div>
          </>
        ) : null}
      </nav>

      <div className="-mx-4 mt-3 flex min-h-0 flex-1 flex-col border-t border-line px-4 pt-3">
        <div className="mb-2 flex items-center justify-between gap-2">
          <p className="min-w-0 truncate text-sm font-semibold text-ink" title={listTitle}>
            {listTitle}
            <span className="ml-1.5 font-normal text-ink-3">{visible.length}</span>
          </p>
          <div className="flex shrink-0 rounded-full border border-line bg-paper p-0.5 text-[11px] font-medium" role="tablist" aria-label="List by">
            {(["notes", "passages"] as const).map((option) => (
              <button
                key={option}
                type="button"
                role="tab"
                aria-selected={mode === option}
                onClick={() => setMode(option)}
                className={`rounded-full px-2.5 py-1 transition ${
                  mode === option ? "bg-surface text-ink shadow-sm" : "text-ink-3 hover:text-ink"
                }`}
              >
                {option === "notes" ? "Notes" : "Passages"}
              </button>
            ))}
          </div>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto pr-1">
          {visible.length === 0 ? (
            <EmptyList
              isSearching={isSearching}
              scope={effectiveScope}
              onCreate={() => onCreateNote("blank", scopeFolder)}
            />
          ) : mode === "notes" ? (
            <div className="space-y-1">
              {visible.map((note) => (
                <NoteRow
                  key={note.id}
                  note={note}
                  selected={note.id === activeNoteId}
                  linksCurrentVerse={Boolean(selectedVerseId && note.verseIds.includes(selectedVerseId))}
                  onSelect={() => onSelectNote(note.id)}
                  terms={terms}
                  showFolder={showFolderOnRows}
                />
              ))}
            </div>
          ) : (
            <PassageView
              notes={visible}
              activeNoteId={activeNoteId}
              selectedVerseId={selectedVerseId}
              onSelectPassage={onSelectPassage}
            />
          )}
        </div>
      </div>

      <div className="-mx-4 mt-3 shrink-0 border-t border-line px-4 pt-3">
        <AccountBlock email={email} name={account?.name} avatarUrl={account?.avatarUrl ?? null} onSignOut={onSignOut} />
      </div>
    </aside>
  );
}

function EmptyList({
  isSearching,
  scope,
  onCreate,
}: {
  isSearching: boolean;
  scope: SidebarScope;
  onCreate: () => void;
}) {
  const message = isSearching
    ? "No notes match. Search looks in titles, text, tags, folders and passages."
    : scope.kind === "folder"
      ? "This folder is empty. Drag a note here, move one from its header, or start one."
      : scope.kind === "shared"
        ? "Notes others share with you appear here."
        : "Nothing here yet.";
  return (
    <div className="rounded-xl border border-dashed border-line px-3 py-4 text-center text-xs leading-5 text-ink-3">
      <p>{message}</p>
      {scope.kind === "folder" && !isSearching ? (
        <button type="button" onClick={onCreate} className="mt-2 font-medium text-rubric hover:underline">
          New note in {scope.name}
        </button>
      ) : null}
    </div>
  );
}

/** Accepts a note dragged from the list. */
function useNoteDrop(onDropNote?: (noteId: number) => void) {
  const [isOver, setIsOver] = useState(false);
  if (!onDropNote) return { isOver: false, props: {} };
  return {
    isOver,
    props: {
      onDragOver: (event: React.DragEvent) => {
        if (!event.dataTransfer.types.includes(NOTE_DRAG_TYPE)) return;
        event.preventDefault();
        event.dataTransfer.dropEffect = "move";
        setIsOver(true);
      },
      onDragLeave: () => setIsOver(false),
      onDrop: (event: React.DragEvent) => {
        setIsOver(false);
        const id = Number(event.dataTransfer.getData(NOTE_DRAG_TYPE));
        if (!Number.isFinite(id) || id <= 0) return;
        event.preventDefault();
        onDropNote(id);
      },
    },
  };
}

function ScopeRow({
  label,
  count,
  icon,
  selected,
  onSelect,
  onDropNote,
  muted,
}: {
  label: string;
  count: number;
  icon: React.ReactNode;
  selected: boolean;
  onSelect: () => void;
  onDropNote?: (noteId: number) => void;
  muted?: boolean;
}) {
  const drop = useNoteDrop(onDropNote);
  return (
    <button
      type="button"
      onClick={onSelect}
      aria-current={selected ? "true" : undefined}
      {...drop.props}
      className={`flex w-full items-center gap-2.5 rounded-lg px-2 py-1 text-left text-sm transition ${
        drop.isOver
          ? "bg-rubric-soft ring-1 ring-rubric/40"
          : selected
            ? "bg-sunken font-semibold text-ink"
            : `${muted ? "text-ink-3" : "text-ink-2"} hover:bg-paper`
      }`}
    >
      <span className="flex h-4 w-4 shrink-0 items-center justify-center text-ink-3">{icon}</span>
      <span className="min-w-0 flex-1 truncate">{label}</span>
      <span className="text-xs font-normal tabular-nums text-ink-3">{count}</span>
    </button>
  );
}

function FolderRow({
  name,
  count,
  folders,
  selected,
  onSelect,
  onRename,
  onRemove,
  onDropNote,
}: {
  name: string;
  count: number;
  folders: string[];
  selected: boolean;
  onSelect: () => void;
  onRename: (to: string) => void;
  onRemove: () => void;
  onDropNote: (noteId: number) => void;
}) {
  const [menu, setMenu] = useState<"closed" | "open" | "confirm-remove">("closed");
  const [isRenaming, setIsRenaming] = useState(false);
  const drop = useNoteDrop(onDropNote);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (menu === "closed") return;
    const onPointerDown = (event: PointerEvent) => {
      if (!menuRef.current?.contains(event.target as Node)) setMenu("closed");
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setMenu("closed");
    };
    window.addEventListener("pointerdown", onPointerDown);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("keydown", onKey);
    };
  }, [menu]);

  if (isRenaming) {
    return (
      <FolderNameForm
        initial={name}
        submitLabel="Rename"
        existing={folders.filter((folder) => folder !== name)}
        onSubmit={(to) => {
          setIsRenaming(false);
          if (to !== name) onRename(to);
        }}
        onCancel={() => setIsRenaming(false)}
      />
    );
  }

  return (
    <div ref={menuRef}>
      <div className="group relative">
        <button
          type="button"
          onClick={onSelect}
          aria-current={selected ? "true" : undefined}
          {...drop.props}
          className={`flex w-full items-center gap-2.5 rounded-lg py-1 pl-2 pr-9 text-left text-sm transition ${
            drop.isOver
              ? "bg-rubric-soft ring-1 ring-rubric/40"
              : selected
                ? "bg-sunken font-semibold text-ink"
                : "text-ink-2 hover:bg-paper"
          }`}
        >
          <span className={`flex h-4 w-4 shrink-0 items-center justify-center ${selected ? "text-rubric" : "text-ink-3"}`}>
            <FolderGlyph className="h-4 w-4" />
          </span>
          <span className="min-w-0 flex-1 truncate" title={name}>
            {name}
          </span>
          <span className="text-xs font-normal tabular-nums text-ink-3 group-hover:opacity-0 group-focus-within:opacity-0">
            {count}
          </span>
        </button>
        <button
          type="button"
          onClick={() => setMenu((current) => (current === "closed" ? "open" : "closed"))}
          aria-haspopup="menu"
          aria-expanded={menu !== "closed"}
          aria-label={`Options for ${name}`}
          className={`absolute right-1 top-1/2 inline-flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded-md text-ink-3 transition hover:bg-line hover:text-ink focus-visible:opacity-100 ${
            menu !== "closed" ? "opacity-100" : "opacity-0 group-hover:opacity-100"
          }`}
        >
          <MoreIcon />
        </button>
      </div>

      {/* In the flow rather than floating: the folder list scrolls, and a
          floating menu would be clipped by it. */}
      {menu !== "closed" ? (
        <div
          role="menu"
          ref={(node) => node?.scrollIntoView({ block: "nearest" })}
          className="mx-1 mb-1 mt-0.5 rounded-xl border border-line bg-surface p-1 shadow-sm"
        >
          {menu === "open" ? (
            <>
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setMenu("closed");
                  setIsRenaming(true);
                }}
                className="w-full rounded-lg px-2.5 py-1.5 text-left text-sm text-ink-2 transition hover:bg-paper hover:text-ink"
              >
                Rename
              </button>
              <button
                type="button"
                role="menuitem"
                onClick={() => setMenu("confirm-remove")}
                className="w-full rounded-lg px-2.5 py-1.5 text-left text-sm text-danger transition hover:bg-danger-soft"
              >
                Remove folder…
              </button>
            </>
          ) : (
            <div className="p-1.5">
              <p className="text-xs leading-5 text-ink-2">
                {count > 0
                  ? `Its ${count} note${count === 1 ? "" : "s"} stay, with no folder. Nothing is deleted.`
                  : "The folder is empty."}
              </p>
              <div className="mt-2 flex justify-end gap-1.5">
                <button
                  type="button"
                  onClick={() => setMenu("closed")}
                  className="rounded-full px-2.5 py-1 text-xs font-medium text-ink-3 hover:bg-sunken"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMenu("closed");
                    onRemove();
                  }}
                  className="rounded-full bg-danger px-2.5 py-1 text-xs font-medium text-on-fill hover:bg-danger/90"
                >
                  Remove
                </button>
              </div>
            </div>
          )}
        </div>
      ) : null}
    </div>
  );
}

function FolderNameForm({
  initial,
  submitLabel,
  existing,
  onSubmit,
  onCancel,
}: {
  initial: string;
  submitLabel: string;
  existing: string[];
  onSubmit: (name: string) => void;
  onCancel: () => void;
}) {
  const [draft, setDraft] = useState(initial);
  const name = normalizeFolderName(draft);
  const taken = existing.includes(name);

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        if (name && !taken) onSubmit(name);
      }}
      className="my-1 rounded-lg border border-ink bg-paper p-1.5"
    >
      <div className="flex items-center gap-2 px-1">
        <FolderGlyph className="h-4 w-4 text-ink-3" />
        <input
          autoFocus
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Escape") onCancel();
          }}
          onBlur={(event) => {
            // Leaving the field cancels, unless focus went to this form's button.
            if (!event.currentTarget.form?.contains(event.relatedTarget as Node)) onCancel();
          }}
          placeholder="Folder name"
          aria-label="Folder name"
          maxLength={MAX_FOLDER_LENGTH}
          className="min-w-0 flex-1 bg-transparent py-1 text-sm text-ink outline-none placeholder:text-ink-3"
        />
        <button
          type="submit"
          disabled={!name || taken}
          className="rounded-full bg-rubric px-2.5 py-1 text-xs font-medium text-on-fill transition hover:bg-rubric-2 disabled:bg-rubric/40"
        >
          {submitLabel}
        </button>
      </div>
      {taken ? <p className="px-1 pt-1 text-[11px] text-ink-3">A folder with that name already exists.</p> : null}
    </form>
  );
}

function NoteRow({
  note,
  selected,
  linksCurrentVerse,
  onSelect,
  terms,
  showFolder,
}: {
  note: LocalNote;
  selected: boolean;
  linksCurrentVerse: boolean;
  onSelect: () => void;
  terms: string[];
  showFolder: boolean;
}) {
  // Only your own notes can be filed: a shared note's folder is its owner's.
  const draggable = note.role === "owner";
  // While searching, show where the match is rather than the note's opening.
  const excerpt = terms.length > 0 ? matchExcerpt(note, terms[0]) ?? note.excerpt : note.excerpt;

  return (
    <button
      type="button"
      onClick={onSelect}
      aria-current={selected ? "true" : undefined}
      draggable={draggable}
      onDragStart={
        draggable
          ? (event) => {
              event.dataTransfer.setData(NOTE_DRAG_TYPE, String(note.id));
              event.dataTransfer.effectAllowed = "move";
            }
          : undefined
      }
      title={draggable ? "Drag onto a folder to move it" : undefined}
      className={`w-full rounded-lg px-3 py-2.5 text-left transition ${
        selected ? "bg-rubric-soft" : "bg-transparent hover:bg-paper"
      }`}
    >
      <div className="flex items-start justify-between gap-2">
        <p className="text-sm font-semibold text-ink">{note.title || "Untitled Note"}</p>
        {note.published ? (
          <span
            title="Published - anyone with the link can read it"
            className="mt-0.5 shrink-0 rounded-full bg-ok-soft px-1.5 py-0.5 text-[11px] font-semibold text-ok"
          >
            Public
          </span>
        ) : null}
      </div>
      <p className="mt-1 line-clamp-2 text-xs leading-5 text-ink-2">{excerpt}</p>
      {linksCurrentVerse ? <p className="mt-1.5 text-[11px] font-medium text-ink">Current verse linked</p> : null}
      <p className="mt-2 flex flex-wrap items-center gap-x-1.5 text-[11px] text-ink-3">
        <span>{formatDate(note.updatedAt)}</span>
        {showFolder && note.role === "owner" && note.folder ? (
          <span className="inline-flex min-w-0 items-center gap-1">
            · <FolderGlyph className="h-3 w-3" />
            <span className="max-w-28 truncate">{note.folder}</span>
          </span>
        ) : null}
        {note.role !== "owner" && note.ownerName ? <span>· {note.ownerName}</span> : null}
        {note.tags.slice(0, 3).map((tag) => (
          <span key={tag} className="text-ink-3">
            #{tag}
          </span>
        ))}
      </p>
    </button>
  );
}

function PassageView({
  notes,
  activeNoteId,
  selectedVerseId,
  onSelectPassage,
}: {
  notes: LocalNote[];
  activeNoteId: number;
  selectedVerseId: string | null;
  onSelectPassage: (noteId: number, verseId: string) => void;
}) {
  // Book -> passage -> notes, in canonical order.
  const books = new Map<string, { name: string; order: number; passages: Map<string, LocalNote[]> }>();
  for (const note of notes) {
    for (const verseId of note.verseIds) {
      const parsed = parseOsisReference(verseId);
      if (!parsed) continue;
      const book = books.get(parsed.book) ?? { name: parsed.bookName, order: parsed.bookOrder, passages: new Map() };
      book.passages.set(verseId, [...(book.passages.get(verseId) ?? []), note]);
      books.set(parsed.book, book);
    }
  }

  if (books.size === 0) {
    return (
      <p className="rounded-xl border border-dashed border-line px-3 py-4 text-center text-xs leading-5 text-ink-3">
        No passages yet. Type a reference such as Romans 8:28 in a note and it shows up here.
      </p>
    );
  }

  const sortedBooks = Array.from(books.values()).sort((a, b) => a.order - b.order);

  return (
    <div className="space-y-4">
      {sortedBooks.map((book) => (
        <div key={book.name}>
          <p className="mb-1.5 px-1 text-xs font-medium text-ink-3">{book.name}</p>
          <div className="space-y-1">
            {Array.from(book.passages.entries())
              .sort(([a], [b]) => comparePassages(a, b))
              .map(([verseId, passageNotes]) => (
                <div key={verseId} className="rounded-lg bg-paper px-2.5 py-2">
                  <p className={`text-xs font-semibold ${verseId === selectedVerseId ? "text-ink" : "text-ink"}`}>
                    {formatReferenceLabel(verseId)}
                  </p>
                  <div className="mt-1 flex flex-col">
                    {passageNotes.map((note) => (
                      <button
                        key={note.id}
                        type="button"
                        onClick={() => onSelectPassage(note.id, verseId)}
                        className={`truncate rounded px-1 py-0.5 text-left text-xs transition hover:bg-surface ${
                          note.id === activeNoteId ? "font-semibold text-ink" : "text-ink-2"
                        }`}
                      >
                        {note.title || "Untitled Note"}
                      </button>
                    ))}
                  </div>
                </div>
              ))}
          </div>
        </div>
      ))}
    </div>
  );
}

function comparePassages(left: string, right: string): number {
  const a = parseOsisReference(left);
  const b = parseOsisReference(right);
  if (!a || !b) return left.localeCompare(right);
  return a.chapter - b.chapter || a.verse - b.verse;
}

function matchExcerpt(note: LocalNote, term: string): string | null {
  const text = stripHtml(note.content);
  const index = text.toLowerCase().indexOf(term);
  if (index < 0) return null;
  const start = Math.max(0, index - 30);
  const snippet = text.slice(start, index + term.length + 60).trim();
  return `${start > 0 ? "…" : ""}${snippet}${index + term.length + 60 < text.length ? "…" : ""}`;
}

export function formatDate(value: string) {
  return new Intl.DateTimeFormat("en", { month: "short", day: "numeric" }).format(new Date(value));
}

/**
 * Who you are signed in as, and how to sign out. Kept out of the note header
 * because a button that sits among status pills reads as one.
 */
export function AccountBlock({
  email,
  name,
  avatarUrl = null,
  onSignOut,
}: {
  email: string | null;
  name?: string;
  avatarUrl?: string | null;
  onSignOut: () => void;
}) {
  const shownName = name?.trim() ?? "";

  return (
    <div>
      <div className="flex items-center gap-2.5">
        <AccountAvatar name={shownName || email || ""} avatarUrl={avatarUrl} />
        <div className="min-w-0">
          {shownName ? <p className="truncate text-xs font-semibold text-ink">{shownName}</p> : null}
          <p className="truncate text-xs text-ink-2" title={email ?? undefined}>
            {email ?? "Signed in"}
          </p>
        </div>
      </div>

      <div className="mt-2 flex items-center justify-between gap-2">
        <Link
          href="/settings"
          className="-ml-1.5 rounded-lg px-1.5 py-1 text-xs font-medium text-ink-3 transition hover:bg-sunken hover:text-ink"
        >
          Settings
        </Link>
        <button
          type="button"
          onClick={onSignOut}
          className="-mr-1.5 inline-flex items-center gap-1.5 rounded-lg px-1.5 py-1 text-xs font-medium text-ink-3 transition hover:bg-sunken hover:text-danger"
        >
          Sign out
          <SignOutIcon />
        </button>
      </div>
    </div>
  );
}

export function SidebarToggleIcon({ side, isOpen }: { side: "left" | "right"; isOpen: boolean }) {
  const arrowPointsTo = side === "left" ? (isOpen ? "left" : "right") : isOpen ? "right" : "left";

  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="h-4 w-4">
      <rect x="3" y="4" width="18" height="16" rx="2" />
      <path strokeLinecap="round" strokeLinejoin="round" d={side === "left" ? "M10 4v16" : "M14 4v16"} />
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d={arrowPointsTo === "left" ? "M15 12H9m0 0 2.5-2.5M9 12l2.5 2.5" : "M9 12h6m0 0-2.5-2.5M15 12l-2.5 2.5"}
      />
    </svg>
  );
}

function SignOutIcon() {
  return (
    <svg aria-hidden="true" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" className="h-3.5 w-3.5">
      <path d="M6 14H3.5A1.5 1.5 0 0 1 2 12.5v-9A1.5 1.5 0 0 1 3.5 2H6" />
      <path d="M10.5 11 14 8l-3.5-3" />
      <path d="M14 8H6" />
    </svg>
  );
}

function SearchIcon() {
  return (
    <svg aria-hidden="true" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" className="h-4 w-4 shrink-0 text-ink-3">
      <circle cx="7" cy="7" r="4.5" />
      <path strokeLinecap="round" d="m10.5 10.5 3 3" />
    </svg>
  );
}

function ChevronIcon({ open, small }: { open: boolean; small?: boolean }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      className={`${small ? "h-3 w-3" : "h-4 w-4"} shrink-0 transition-transform ${open ? "rotate-180" : ""}`}
    >
      <path strokeLinecap="round" strokeLinejoin="round" d="m4 6 4 4 4-4" />
    </svg>
  );
}

function PlusIcon() {
  return (
    <svg aria-hidden="true" viewBox="0 0 12 12" className="h-3 w-3 shrink-0">
      <path d="M6 1v10M1 6h10" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  );
}

function StackIcon() {
  return (
    <svg aria-hidden="true" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4" className="h-4 w-4">
      <rect x="3" y="2.5" width="10" height="11" rx="1.5" />
      <path strokeLinecap="round" d="M5.5 5.5h5M5.5 8h5M5.5 10.5h3" />
    </svg>
  );
}

function PeopleIcon() {
  return (
    <svg aria-hidden="true" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4" className="h-4 w-4">
      <circle cx="6" cy="5.5" r="2.2" />
      <path strokeLinecap="round" d="M2 13c.4-2.2 2-3.5 4-3.5s3.6 1.3 4 3.5" />
      <path strokeLinecap="round" d="M10.5 3.6a2 2 0 0 1 0 3.8M11.5 9.7c1.3.4 2.2 1.5 2.5 3.3" />
    </svg>
  );
}

function MoreIcon() {
  return (
    <svg aria-hidden="true" viewBox="0 0 16 16" fill="currentColor" className="h-4 w-4">
      <circle cx="3.5" cy="8" r="1.2" />
      <circle cx="8" cy="8" r="1.2" />
      <circle cx="12.5" cy="8" r="1.2" />
    </svg>
  );
}
