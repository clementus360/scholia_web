"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { ScholiaMark } from "@/components/auth/auth-ui";
import { stripHtml } from "@/lib/editor";
import { formatReferenceLabel, parseOsisReference } from "@/lib/reference";
import { NOTE_TEMPLATES } from "@/lib/templates";
import type { LocalNote } from "@/lib/types";

type SidebarView = "folders" | "passages";

const UNFILED = "";

export function NotesSidebar({
  notes,
  activeNoteId,
  selectedVerseId,
  onSelectNote,
  onSelectPassage,
  onCreateNote,
  onToggleSidebar,
  isOpen,
  isCreatingNote,
  email,
  onSignOut,
}: {
  notes: LocalNote[];
  activeNoteId: number;
  selectedVerseId: string | null;
  onSelectNote: (noteId: number) => void;
  /** Opens a note at one of its passages. */
  onSelectPassage: (noteId: number, verseId: string) => void;
  onCreateNote: (templateId: string) => void;
  onToggleSidebar: () => void;
  isOpen: boolean;
  isCreatingNote: boolean;
  email: string | null;
  onSignOut: () => void;
}) {
  const [query, setQuery] = useState("");
  const [view, setView] = useState<SidebarView>("folders");
  const [activeTag, setActiveTag] = useState<string | null>(null);
  const [collapsed, setCollapsed] = useState<Set<string>>(() => new Set());
  const [isTemplateMenuOpen, setIsTemplateMenuOpen] = useState(false);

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

  const allTags = useMemo(() => {
    const counts = new Map<string, number>();
    for (const note of notes) for (const tag of note.tags) counts.set(tag, (counts.get(tag) ?? 0) + 1);
    return Array.from(counts.entries())
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
      .map(([tag]) => tag);
  }, [notes]);

  const terms = query.trim().toLowerCase().split(/\s+/).filter(Boolean);

  const visible = notes.filter((note) => {
    if (activeTag && !note.tags.includes(activeTag)) return false;
    if (terms.length === 0) return true;
    const haystack = haystacks.get(note.id) ?? "";
    return terms.every((term) => haystack.includes(term));
  });

  const isFiltering = terms.length > 0 || activeTag !== null;

  const toggleGroup = (key: string) =>
    setCollapsed((current) => {
      const next = new Set(current);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });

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
            onClick={() => onCreateNote("blank")}
            disabled={isCreatingNote}
            className="flex h-11 flex-1 items-center justify-center gap-2 rounded-l-full bg-rubric text-sm font-medium text-white transition hover:bg-rubric-2 disabled:cursor-not-allowed disabled:bg-rubric/40"
          >
            <svg aria-hidden="true" viewBox="0 0 12 12" className="h-3 w-3">
              <path d="M6 1v10M1 6h10" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
            </svg>
            {isCreatingNote ? "Adding..." : "New note"}
          </button>
          <button
            type="button"
            onClick={() => setIsTemplateMenuOpen((open) => !open)}
            disabled={isCreatingNote}
            aria-haspopup="menu"
            aria-expanded={isTemplateMenuOpen}
            aria-label="New note from a template"
            title="Start from a template"
            className="flex h-11 w-11 items-center justify-center rounded-r-full border-l border-white/25 bg-rubric text-white transition hover:bg-rubric-2 disabled:cursor-not-allowed disabled:bg-rubric/40"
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
                        onCreateNote(template.id);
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
        <span className="sr-only">Search notes</span>
        <input
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Search notes, tags, passages"
          className="min-w-0 flex-1 bg-transparent text-sm text-ink outline-none placeholder:text-ink-3"
        />
      </label>

      <div className="mt-3 flex rounded-full border border-line bg-paper p-0.5 text-xs font-medium" role="tablist">
        {(["folders", "passages"] as const).map((option) => (
          <button
            key={option}
            type="button"
            role="tab"
            aria-selected={view === option}
            onClick={() => setView(option)}
            className={`flex-1 rounded-full px-3 py-1.5 transition ${
              view === option ? "bg-surface text-ink shadow-sm" : "text-ink-3 hover:text-ink"
            }`}
          >
            {option === "folders" ? "Notes" : "By passage"}
          </button>
        ))}
      </div>

      {allTags.length > 0 ? (
        <div className="mt-3 flex flex-wrap gap-1.5">
          {allTags.slice(0, 10).map((tag) => {
            const active = tag === activeTag;
            return (
              <button
                key={tag}
                type="button"
                onClick={() => setActiveTag(active ? null : tag)}
                aria-pressed={active}
                className={`rounded-full px-2.5 py-0.5 text-[11px] font-medium transition ${
                  active ? "bg-ink text-white" : "bg-sunken text-ink-2 hover:bg-sunken"
                }`}
              >
                #{tag}
              </button>
            );
          })}
        </div>
      ) : null}

      <div className="mt-4 min-h-0 flex-1 overflow-y-auto pr-1">
        {isFiltering ? (
          <p className="mb-2 text-[11px] text-ink-3">
            {visible.length} of {notes.length} note{notes.length === 1 ? "" : "s"}
            {" · "}
            <button
              type="button"
              className="font-medium text-ink hover:underline"
              onClick={() => {
                setQuery("");
                setActiveTag(null);
              }}
            >
              Clear
            </button>
          </p>
        ) : null}

        {visible.length === 0 ? (
          <p className="rounded-xl border border-dashed border-line px-3 py-4 text-center text-xs leading-5 text-ink-3">
            No notes match. Search looks in titles, text, tags, folders and passages.
          </p>
        ) : view === "folders" ? (
          <FolderView
            notes={visible}
            activeNoteId={activeNoteId}
            selectedVerseId={selectedVerseId}
            collapsed={collapsed}
            onToggleGroup={toggleGroup}
            onSelectNote={onSelectNote}
            terms={terms}
          />
        ) : (
          <PassageView
            notes={visible}
            activeNoteId={activeNoteId}
            selectedVerseId={selectedVerseId}
            onSelectPassage={onSelectPassage}
          />
        )}
      </div>

      <div className="-mx-4 mt-4 shrink-0 border-t border-line px-4 pt-3">
        <AccountBlock email={email} onSignOut={onSignOut} />
      </div>
    </aside>
  );
}

function FolderView({
  notes,
  activeNoteId,
  selectedVerseId,
  collapsed,
  onToggleGroup,
  onSelectNote,
  terms,
}: {
  notes: LocalNote[];
  activeNoteId: number;
  selectedVerseId: string | null;
  collapsed: Set<string>;
  onToggleGroup: (key: string) => void;
  onSelectNote: (noteId: number) => void;
  terms: string[];
}) {
  const own = notes.filter((note) => note.role === "owner");
  const shared = notes.filter((note) => note.role !== "owner");

  const folders = new Map<string, LocalNote[]>();
  for (const note of own) {
    const key = note.folder || UNFILED;
    folders.set(key, [...(folders.get(key) ?? []), note]);
  }
  const named = Array.from(folders.keys())
    .filter((key) => key !== UNFILED)
    .sort((a, b) => a.localeCompare(b));

  const groups: Array<{ key: string; label: string; items: LocalNote[]; isFolder: boolean }> = [
    ...named.map((name) => ({ key: `folder:${name}`, label: name, items: folders.get(name) ?? [], isFolder: true })),
    ...(folders.has(UNFILED) || named.length === 0
      ? [{ key: "mine", label: named.length > 0 ? "Unfiled" : "My notes", items: folders.get(UNFILED) ?? [], isFolder: false }]
      : []),
    ...(shared.length > 0 ? [{ key: "shared", label: "Shared with me", items: shared, isFolder: false }] : []),
  ];

  return (
    <>
      {groups.map((group) => {
        const isCollapsed = collapsed.has(group.key) && terms.length === 0;
        return (
          <div key={group.key} className="mb-4">
            <button
              type="button"
              onClick={() => onToggleGroup(group.key)}
              aria-expanded={!isCollapsed}
              className="mb-1.5 flex w-full items-center justify-between gap-2 rounded-md px-1 py-1 text-left hover:bg-paper"
            >
              <span className="flex min-w-0 items-center gap-1.5 text-xs font-medium text-ink-3">
                <ChevronIcon open={!isCollapsed} small />
                {group.isFolder ? <FolderIcon /> : null}
                <span className="truncate">{group.label}</span>
              </span>
              <span className="rounded-full bg-sunken px-2 py-0.5 text-[11px] font-medium text-ink-3">
                {group.items.length}
              </span>
            </button>

            {!isCollapsed ? (
              <div className="space-y-1">
                {group.items.map((note) => (
                  <NoteRow
                    key={note.id}
                    note={note}
                    selected={note.id === activeNoteId}
                    linksCurrentVerse={Boolean(selectedVerseId && note.verseIds.includes(selectedVerseId))}
                    onSelect={() => onSelectNote(note.id)}
                    terms={terms}
                  />
                ))}
              </div>
            ) : null}
          </div>
        );
      })}
    </>
  );
}

function NoteRow({
  note,
  selected,
  linksCurrentVerse,
  onSelect,
  terms,
}: {
  note: LocalNote;
  selected: boolean;
  linksCurrentVerse: boolean;
  onSelect: () => void;
  terms: string[];
}) {
  // While searching, show where the match is rather than the note's opening.
  const excerpt = terms.length > 0 ? matchExcerpt(note, terms[0]) ?? note.excerpt : note.excerpt;

  return (
    <button
      type="button"
      onClick={onSelect}
      aria-current={selected ? "true" : undefined}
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
export function AccountBlock({ email, onSignOut }: { email: string | null; onSignOut: () => void }) {
  const initial = email?.trim().charAt(0).toUpperCase() || "?";

  return (
    <div>
      <div className="flex items-center gap-2.5">
        <span
          aria-hidden="true"
          className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-rubric-soft text-xs font-semibold text-ink"
        >
          {initial}
        </span>
        <p className="min-w-0 truncate text-xs text-ink-2" title={email ?? undefined}>
          {email ?? "Signed in"}
        </p>
      </div>

      <div className="mt-2 flex items-center justify-between gap-2">
        <Link
          href="/settings/api-keys"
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

function FolderIcon() {
  return (
    <svg aria-hidden="true" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4" className="h-3.5 w-3.5 shrink-0">
      <path strokeLinejoin="round" d="M2 4.5A1.5 1.5 0 0 1 3.5 3h2.6l1.4 1.5h5A1.5 1.5 0 0 1 14 6v5.5A1.5 1.5 0 0 1 12.5 13h-9A1.5 1.5 0 0 1 2 11.5z" />
    </svg>
  );
}
