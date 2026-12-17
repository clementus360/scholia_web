"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { findReferenceMatches, formatReferenceLabel } from "@/lib/reference";
import { RichNoteEditor } from "@/components/rich-note-editor";
import type { CommentTarget } from "@/components/rich-note-editor";
import type { CommentMarkerState } from "@/components/editor/comment-markers";
import { CommentsPanel } from "@/components/notes/comments-panel";
import { AccountBlock, NotesSidebar, SidebarToggleIcon, formatDate } from "@/components/notes/notes-sidebar";
import { NoteOrganizer } from "@/components/notes/note-organizer";
import { ExportMenu } from "@/components/notes/export-menu";
import { PresentMode } from "@/components/notes/present-mode";
import { ChapterReader } from "@/components/context/chapter-reader";
import type { QuoteSource } from "@/components/editor/passage-dialog";
import { NOTE_TEMPLATES, WELCOME_NOTE, findTemplate } from "@/lib/templates";
import { providerProfile } from "@/lib/account";
import {
  DEFAULT_TRANSLATION,
  FALLBACK_TRANSLATIONS,
  fetchPassage,
  fetchTranslations,
  quoteLabel,
  readPreferredTranslation,
  writePreferredTranslation,
} from "@/lib/bible";
import type { CommentDraft } from "@/components/notes/comments-panel";
import { ShareDialog } from "@/components/notes/share-dialog";
import { useNoteComments } from "@/components/notes/use-note-comments";
import { collabColorFor, useNoteCollab } from "@/lib/collab/use-note-collab";
import type { CollabPeer, CollabStatus } from "@/lib/collab/provider";
import { META_MAP } from "@/lib/collab/seed";
import { useAuth } from "@/components/auth-provider";
import { stripHtml } from "@/lib/editor";
import { ApiError } from "@/lib/api";
import {
  createNote,
  createStarterNote,
  deleteNote,
  fetchLexiconDetail,
  fetchNotes,
  fetchVerseContext,
  leaveNote,
  fetchSharing,
  publicNoteUrl,
  moveNotes,
  roleAtLeast,
  updateNote,
} from "@/lib/scholia";
import { useStoredFolders } from "@/lib/folders";
import { FolderPicker } from "@/components/notes/folder-picker";
import type {
  ContextTabKey,
  LexiconDetailsState,
  LocalNote,
  NormalizedVerse,
  NormalizedVerseContext,
  NoteRole,
  Passage,
  Translation,
} from "@/lib/types";
import { ContextTabSkeleton, EmptyContextCard } from "@/components/context/context-primitives";
import { LoadingRegion, Skeleton, SkeletonLines } from "@/components/skeleton";
import { CrossReferencesTab } from "@/components/context/cross-references-tab";
import { EventsTab } from "@/components/context/events-tab";
import { GeographyTab } from "@/components/context/geography-tab";
import { HistoryTab } from "@/components/context/history-tab";
import { LexiconTab, lexiconEntryElementId } from "@/components/context/lexicon-tab";
import { InteractiveVerseLines } from "@/components/context/verse-word-text";
import { PeopleTab } from "@/components/context/people-tab";

type ContextResult = {
  data: NormalizedVerseContext | null;
  loading: boolean;
  error: string | null;
};

const contextTabs: Array<{
  key: ContextTabKey;
  label: string;
  description: string;
}> = [
    { key: "lexicon", label: "Lexicon", description: "Word meaning" },
    { key: "geography", label: "Geography", description: "Places and maps" },
    { key: "history", label: "History", description: "Date, setting and background" },
    { key: "people", label: "People", description: "Key persons" },
    { key: "events", label: "Events", description: "Timeline moments" },
    { key: "crossReferences", label: "Cross Refs", description: "Related passages" },
  ];

/**
 * The API rejects a note whose `verse_ids` contain a reference it cannot
 * resolve. That is the main way a mistyped reference is discovered, so it is
 * shown against the linked verses rather than as a generic save failure.
 */
function isUnresolvedVerseError(error: unknown): error is ApiError {
  return (
    error instanceof ApiError &&
    error.status === 400 &&
    /unresolved verse reference/i.test(error.message)
  );
}

const CONTEXT_SIDEBAR_MIN_WIDTH = 340;

/**
 * The context sidebar's starting width: a fixed share of the window, so on a
 * large monitor the verse and its context get room instead of a narrow strip.
 */
function defaultContextSidebarWidth(viewportWidth: number): number {
  return Math.round(Math.min(560, Math.max(CONTEXT_SIDEBAR_MIN_WIDTH, viewportWidth * 0.23)));
}

function maxContextSidebarWidth(viewportWidth: number): number {
  return Math.max(620, Math.round(viewportWidth * 0.4));
}

export function ScholiaStudio() {
  const { principal, session, signOut } = useAuth();
  const router = useRouter();
  const searchParams = useSearchParams();
  // `/notes?note=<id>` opens that note, e.g. after joining one through a share link.
  const requestedNoteId = Number(searchParams.get("note")) || null;
  // Notes and cached lexicon data belong to one account, so both are keyed on
  // the signed-in user and refetched if that changes.
  const userId = session?.user.id ?? null;
  const userIdRef = useRef(userId);
  useEffect(() => {
    userIdRef.current = userId;
  }, [userId]);

  const [notes, setNotes] = useState<LocalNote[]>([]);
  const [activeNoteId, setActiveNoteId] = useState<number | null>(null);
  const [selectedVerseId, setSelectedVerseId] = useState<string | null>(null);
  const [insertQuoteSignal, setInsertQuoteSignal] = useState(0);
  const [notePendingDeletion, setNotePendingDeletion] = useState<LocalNote | null>(null);
  const [activeTab, setActiveTab] = useState<ContextTabKey>("lexicon");
  const [isLoadingNotes, setIsLoadingNotes] = useState(true);
  const [notesError, setNotesError] = useState<string | null>(null);
  const [verseError, setVerseError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [isCreatingNote, setIsCreatingNote] = useState(false);
  const [isDeletingNote, setIsDeletingNote] = useState(false);
  const [isNotesSidebarOpen, setIsNotesSidebarOpen] = useState(false);
  const [isContextSidebarOpen, setIsContextSidebarOpen] = useState(false);
  const [isDesktopLayout, setIsDesktopLayout] = useState(false);
  const [contextSidebarWidth, setContextSidebarWidth] = useState(CONTEXT_SIDEBAR_MIN_WIDTH);
  // Once the reader drags the sidebar to a width, it stops following the
  // window size.
  const hasResizedContextSidebarRef = useRef(false);
  const [lexiconDetails, setLexiconDetails] = useState<LexiconDetailsState>({});
  const [contextResult, setContextResult] = useState<ContextResult>({
    data: null,
    loading: false,
    error: null,
  });
  // Set when the blank first note could not be created, which is the only way
  // an account ends up with nothing to show.
  const [firstNoteError, setFirstNoteError] = useState<string | null>(null);
  const [reloadToken, setReloadToken] = useState(0);
  // True only once the server has answered with a list. "No notes" is a fact
  // worth acting on; "we have not asked yet" is not.
  const [hasLoadedNotes, setHasLoadedNotes] = useState(false);
  const [isShareOpen, setIsShareOpen] = useState(false);
  const [isCommentsOpen, setIsCommentsOpen] = useState(false);
  // The note's verse list is reference, not something read every time: it
  // starts folded away, and opens on request.
  const [isLinkedVersesOpen, setIsLinkedVersesOpen] = useState(false);
  const [commentDraft, setCommentDraft] = useState<CommentDraft | null>(null);
  const [activeCommentBlockId, setActiveCommentBlockId] = useState<string | null>(null);
  const [blockIds, setBlockIds] = useState<string[]>([]);
  const [isPresenting, setIsPresenting] = useState(false);
  const [readerAt, setReaderAt] = useState<{ book: string; chapter: number } | null>(null);
  const [translation, setTranslation] = useState<string>(DEFAULT_TRANSLATION);
  const [translations, setTranslations] = useState<Translation[]>(FALLBACK_TRANSLATIONS);
  // The open passage in the chosen translation, when that is not the BSB.
  const [translatedPassage, setTranslatedPassage] = useState<{
    key: string;
    passage: Passage | null;
    error: string | null;
  } | null>(null);
  // The public link of the open note, fetched lazily for exports.
  const [publicTokens, setPublicTokens] = useState<Record<number, string>>({});

  const lastSavedSnapshotRef = useRef<string>("");
  // Notes deleted in this session: a save still in flight for one of them
  // must not turn its "not found" into an error.
  const deletedNoteIdsRef = useRef<Set<number>>(new Set());
  // Whether this load has already decided about the welcome note.
  const starterCheckedRef = useRef(false);
  const [isCreatingStarter, setIsCreatingStarter] = useState(false);
  const autosaveTimerRef = useRef<number | null>(null);
  const activeNoteRef = useRef<LocalNote | null>(null);
  const persistNoteRef = useRef<(note: LocalNote) => Promise<void>>(async () => { });
  const contextResizeStateRef = useRef<{
    startX: number;
    startWidth: number;
    cleanup: (() => void) | null;
  } | null>(null);

  const activeNote = useMemo(
    () => notes.find((note) => note.id === activeNoteId) ?? null,
    [activeNoteId, notes],
  );

  const activeRole: NoteRole = activeNote?.role ?? "viewer";
  const canEdit = roleAtLeast(activeRole, "editor");
  const canComment = roleAtLeast(activeRole, "commenter");
  const isOwner = activeRole === "owner";

  // Live editing. The seed source only matters the first time a note is ever
  // opened collaboratively; see useNoteCollab.
  const collabUser = useMemo(() => {
    if (!userId) return null;
    const name = principal?.display_name?.trim() || principal?.email?.split("@")[0] || "Someone";
    return { name, color: collabColorFor(userId) };
  }, [principal?.display_name, principal?.email, userId]);

  const collabSource = useMemo(
    () => (activeNote ? { id: activeNote.id, role: activeNote.role, content: activeNote.content, title: activeNote.title } : null),
    // Only identity and role matter after the first open; content and title
    // are read through a ref inside the hook.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [activeNote?.id, activeNote?.role],
  );
  const collab = useNoteCollab(collabSource, collabUser);
  const collabProvider = collab.state.phase === "ready" ? collab.state.provider : null;

  const noteComments = useNoteComments(activeNote?.id ?? null, collab.commentsVersion, () =>
    collabProvider?.notifyCommentsChanged(),
  );

  const commentMarkers = useMemo<CommentMarkerState>(() => {
    const counts = new Map<string, number>();
    for (const comment of noteComments.comments) {
      if (comment.parent_id === null && !comment.resolved_at) {
        counts.set(comment.block_id, (counts.get(comment.block_id) ?? 0) + 1);
      }
    }
    return { counts, activeBlockId: activeCommentBlockId ?? commentDraft?.blockId ?? null };
  }, [activeCommentBlockId, commentDraft?.blockId, noteComments.comments]);

  const openCommentCount = useMemo(
    () => noteComments.comments.filter((comment) => comment.parent_id === null && !comment.resolved_at).length,
    [noteComments.comments],
  );

  const selectedReferenceLabel = selectedVerseId
    ? formatReferenceLabel(selectedVerseId)
    : null;

  const lexiconStrongsIds = useMemo(
    () => (contextResult.data?.lexicon ?? []).map((entry) => entry.strongsId),
    [contextResult.data?.lexicon],
  );

  // A stable dependency for the detail-fetch effect: the array identity changes
  // on every context load, but the set of words usually does not.
  const lexiconSignature = lexiconStrongsIds.join("|");

  const beginContextSidebarResize = useCallback((event: React.PointerEvent<HTMLButtonElement>) => {
    if (!isDesktopLayout) {
      return;
    }

    event.preventDefault();

    const startX = event.clientX;
    const startWidth = contextSidebarWidth;
    const minWidth = CONTEXT_SIDEBAR_MIN_WIDTH;
    const maxWidth = maxContextSidebarWidth(window.innerWidth);
    hasResizedContextSidebarRef.current = true;

    const handlePointerMove = (moveEvent: PointerEvent) => {
      const delta = startX - moveEvent.clientX;
      const nextWidth = Math.min(maxWidth, Math.max(minWidth, startWidth + delta));
      setContextSidebarWidth(nextWidth);
    };

    const handlePointerUp = () => {
      contextResizeStateRef.current?.cleanup?.();
      contextResizeStateRef.current = null;
    };

    window.addEventListener("pointermove", handlePointerMove);
    window.addEventListener("pointerup", handlePointerUp, { once: true });
    window.addEventListener("pointercancel", handlePointerUp, { once: true });

    contextResizeStateRef.current = {
      startX,
      startWidth,
      cleanup: () => {
        window.removeEventListener("pointermove", handlePointerMove);
        window.removeEventListener("pointerup", handlePointerUp);
        window.removeEventListener("pointercancel", handlePointerUp);
      },
    };
  }, [contextSidebarWidth, isDesktopLayout]);

  activeNoteRef.current = activeNote;

  const serializeNoteForSave = (note: LocalNote) =>
    JSON.stringify({
      id: note.id,
      title: note.title,
      content: note.content,
      verseIds: note.verseIds,
      referenceHint: note.referenceHint ?? null,
      folder: note.folder,
      tags: note.tags,
    });

  useEffect(() => {
    const mediaQuery = window.matchMedia("(min-width: 1024px)");

    const syncLayout = (matches: boolean) => {
      setIsDesktopLayout(matches);

      if (matches && !hasResizedContextSidebarRef.current) {
        setContextSidebarWidth(defaultContextSidebarWidth(window.innerWidth));
      }

      if (matches) {
        setIsNotesSidebarOpen(true);
        setIsContextSidebarOpen(true);
      } else {
        setIsNotesSidebarOpen(false);
        setIsContextSidebarOpen(false);
      }
    };

    syncLayout(mediaQuery.matches);

    const onChange = (event: MediaQueryListEvent) => {
      syncLayout(event.matches);
    };

    // Keep the sidebar in proportion as the window is resized, until the
    // reader picks a width of their own.
    const onResize = () => {
      if (mediaQuery.matches && !hasResizedContextSidebarRef.current) {
        setContextSidebarWidth(defaultContextSidebarWidth(window.innerWidth));
      }
    };

    mediaQuery.addEventListener("change", onChange);
    window.addEventListener("resize", onResize);

    return () => {
      mediaQuery.removeEventListener("change", onChange);
      window.removeEventListener("resize", onResize);
    };
  }, []);

  useEffect(() => {
    if (isDesktopLayout) {
      return;
    }

    contextResizeStateRef.current?.cleanup?.();
    contextResizeStateRef.current = null;
  }, [isDesktopLayout]);

  useEffect(() => {
    return () => {
      contextResizeStateRef.current?.cleanup?.();
      contextResizeStateRef.current = null;
    };
  }, []);

  // `RequireAuth` only renders this component once there is a session, so the
  // load runs immediately and repeats only if the account changes.
  useEffect(() => {
    let isActive = true;

    setIsLoadingNotes(true);
    setNotesError(null);
    setFirstNoteError(null);
    setHasLoadedNotes(false);
    starterCheckedRef.current = false;

    fetchNotes()
      .then((loadedNotes) => {
        if (!isActive) {
          return;
        }

        setHasLoadedNotes(true);
        setNotes(loadedNotes);

        if (loadedNotes.length > 0) {
          const requested = loadedNotes.find((note) => note.id === requestedNoteId);
          setActiveNoteId((requested ?? loadedNotes[0]).id);
        }
      })
      .catch((error: unknown) => {
        if (!isActive) {
          return;
        }

        setNotesError(error instanceof Error ? error.message : "Failed to load notes.");
      })
      .finally(() => {
        if (!isActive) {
          return;
        }

        setIsLoadingNotes(false);
      });

    return () => {
      isActive = false;
    };
    // `requestedNoteId` is read on load only; changing it later does not refetch.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId, reloadToken]);

  // A new account opens on the welcome note. That is decided once per load,
  // never again in the session: deleting every note leaves an empty studio
  // with a "New note" button rather than a note nobody asked for. The server
  // creates it only if the account has no notes, under a lock, so a double
  // run (two tabs, a remount) cannot make two.
  const accountCreatedAt = session?.user.created_at ?? null;
  useEffect(() => {
    if (!hasLoadedNotes || starterCheckedRef.current || notesError) return;
    starterCheckedRef.current = true;
    if (notes.length > 0 || !userId) return;

    const welcomedKey = `scholia:welcomed:${userId}`;
    let welcomed = false;
    try {
      welcomed = window.localStorage.getItem(welcomedKey) === "1";
    } catch {
      // Storage unavailable: rely on the account's age alone.
    }
    const ageMs = accountCreatedAt ? Date.now() - new Date(accountCreatedAt).getTime() : Infinity;
    const isNewAccount = Number.isFinite(ageMs) && ageMs < 24 * 60 * 60 * 1000;
    if (welcomed || !isNewAccount) return;

    const forUser = userId;
    setIsCreatingStarter(true);
    createStarterNote(WELCOME_NOTE)
      .then((created) => {
        try {
          window.localStorage.setItem(welcomedKey, "1");
        } catch {
          // Not remembered; the server still refuses a second one.
        }
        // Kept even if the component re-rendered meanwhile: dropping it here
        // is what used to leave a note on the server the list never showed.
        if (forUser !== userIdRef.current) return;
        if (created) {
          setNotes((current) => (current.some((note) => note.id === created.id) ? current : [created, ...current]));
          setActiveNoteId((current) => current ?? created.id);
          return;
        }
        // The account has notes after all (another tab made the welcome note
        // first): show them rather than an empty studio.
        return fetchNotes().then((loaded) => {
          if (forUser !== userIdRef.current || loaded.length === 0) return;
          setNotes((current) => (current.length > 0 ? current : loaded));
          setActiveNoteId((current) => current ?? loaded[0].id);
        });
      })
      .catch((error: unknown) => {
        // An API without the starter route: skip the welcome note rather than
        // greet a new account with an error. The empty studio still works.
        if (error instanceof ApiError && error.status === 404) return;
        setFirstNoteError(error instanceof Error ? error.message : "Could not create your first note.");
      })
      .finally(() => setIsCreatingStarter(false));
  }, [accountCreatedAt, hasLoadedNotes, notes.length, notesError, userId]);

  // A verse to open with the next note, when one is chosen by passage.
  const pendingVerseRef = useRef<string | null>(null);

  useEffect(() => {
    setSelectedVerseId(pendingVerseRef.current);
    pendingVerseRef.current = null;
    setCommentDraft(null);
    setActiveCommentBlockId(null);
    setBlockIds([]);
    setIsShareOpen(false);
  }, [activeNoteId]);

  // The title is shared through the live document, so a rename shows up for
  // everyone with the note open.
  useEffect(() => {
    if (!collabProvider) return;
    const meta = collabProvider.doc.getMap<string>(META_MAP);
    const noteId = activeNoteRef.current?.id;

    const applyRemoteTitle = () => {
      const title = meta.get("title");
      if (typeof title !== "string") return;
      setNotes((current) =>
        current.map((note) => (note.id === noteId && note.title !== title ? { ...note, title } : note)),
      );
    };

    applyRemoteTitle();
    meta.observe(applyRemoteTitle);
    return () => meta.unobserve(applyRemoteTitle);
  }, [collabProvider]);

  useEffect(() => {
    if (!activeNoteRef.current) {
      lastSavedSnapshotRef.current = "";
      return;
    }

    lastSavedSnapshotRef.current = serializeNoteForSave(activeNoteRef.current);
  }, [activeNoteId]);

  useEffect(() => {
    let isActive = true;

    if (!selectedVerseId) {
      setContextResult({ data: null, loading: false, error: null });
      return () => {
        isActive = false;
      };
    }

    setContextResult((current) => ({
      ...current,
      loading: true,
      error: null,
    }));

    fetchVerseContext(selectedVerseId)
      .then((data) => {
        if (!isActive) {
          return;
        }

        setContextResult({ data, loading: false, error: null });
      })
      .catch((error: unknown) => {
        if (!isActive) {
          return;
        }

        setContextResult({
          data: null,
          loading: false,
          error: error instanceof Error ? error.message : "Failed to load verse context.",
        });
      });

    return () => {
      isActive = false;
    };
  }, [selectedVerseId]);

  // Lexicon details are fetched one Strong's id at a time and cached for the
  // life of the session, since the same words recur constantly across passages.
  // `requestedStrongsIdsRef` is what actually prevents duplicate requests:
  // reading the cache inside a state updater cannot gate the fetch itself,
  // because the updater runs after the request would already have been sent.
  const requestedStrongsIdsRef = useRef<Set<string>>(new Set());

  // Declared before the fetch effect below so that on an account change the
  // cache is cleared first and the refetch that follows survives it. Effects
  // run in declaration order.
  useEffect(() => {
    requestedStrongsIdsRef.current = new Set();
    setLexiconDetails({});
  }, [userId]);

  useEffect(() => {
    if (lexiconStrongsIds.length === 0) {
      return;
    }

    let isCancelled = false;

    const pendingIds = lexiconStrongsIds.filter((strongsId) => {
      return strongsId && !requestedStrongsIdsRef.current.has(strongsId);
    });

    if (pendingIds.length === 0) {
      return;
    }

    for (const strongsId of pendingIds) {
      requestedStrongsIdsRef.current.add(strongsId);
    }

    setLexiconDetails((current) => {
      const next = { ...current };

      for (const strongsId of pendingIds) {
        next[strongsId] = { loading: true, data: null, error: null };
      }

      return next;
    });

    for (const strongsId of pendingIds) {
      void fetchLexiconDetail(strongsId)
        .then((data) => {
          if (isCancelled) {
            return;
          }

          setLexiconDetails((current) => ({
            ...current,
            [strongsId]: { loading: false, data, error: null },
          }));
        })
        .catch((error: unknown) => {
          if (isCancelled) {
            return;
          }

          // Drop it from the requested set so a later passage can retry.
          requestedStrongsIdsRef.current.delete(strongsId);

          setLexiconDetails((current) => ({
            ...current,
            [strongsId]: {
              loading: false,
              data: null,
              error: error instanceof Error ? error.message : "Failed to load occurrences.",
            },
          }));
        });
    }

    return () => {
      isCancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lexiconSignature, userId]);

  // The reader's translation is a per-device preference.
  useEffect(() => {
    setTranslation(readPreferredTranslation());
    void fetchTranslations().then(setTranslations);
  }, []);

  const handleTranslationChange = useCallback((id: string) => {
    setTranslation(id);
    writePreferredTranslation(id);
  }, []);

  // The study context always answers in the BSB; another translation's words
  // are fetched alongside for reading and quoting.
  useEffect(() => {
    if (!selectedVerseId || translation === DEFAULT_TRANSLATION) {
      setTranslatedPassage(null);
      return;
    }

    let active = true;
    const key = `${translation}:${selectedVerseId}`;
    setTranslatedPassage({ key, passage: null, error: null });
    fetchPassage(selectedVerseId, translation)
      .then((passage) => active && setTranslatedPassage({ key, passage, error: null }))
      .catch((error: unknown) =>
        active &&
        setTranslatedPassage({
          key,
          passage: null,
          error: error instanceof Error ? error.message : "Not available in this translation.",
        }),
      );

    return () => {
      active = false;
    };
  }, [selectedVerseId, translation]);

  const translationName =
    translations.find((item) => item.id === translation)?.name ?? translation;

  const isTranslated = translation !== DEFAULT_TRANSLATION;
  const translatedVerses =
    isTranslated && translatedPassage?.key === `${translation}:${selectedVerseId}`
      ? (translatedPassage.passage?.verses ?? null)
      : null;

  const quoteSource = useMemo<QuoteSource | null>(() => {
    if (!selectedVerseId || !selectedReferenceLabel) return null;
    if (isTranslated) {
      return translatedVerses && translatedVerses.length > 0
        ? { label: quoteLabel(selectedReferenceLabel, translation), osisId: selectedVerseId, verses: translatedVerses }
        : null;
    }
    const verses = contextResult.data?.verses ?? [];
    return verses.length > 0
      ? { label: selectedReferenceLabel, osisId: contextResult.data?.requestedOsisId ?? selectedVerseId, verses }
      : null;
  }, [contextResult.data, isTranslated, selectedReferenceLabel, selectedVerseId, translatedVerses, translation]);

  const openReader = useCallback(() => {
    const parts = selectedVerseId?.split(".") ?? [];
    const chapter = Number(parts[1]);
    setReaderAt(
      parts.length >= 2 && Number.isFinite(chapter) && chapter > 0
        ? { book: parts[0], chapter }
        : { book: "JHN", chapter: 1 },
    );
  }, [selectedVerseId]);

  const handleSignOut = async () => {
    await signOut();
    router.replace("/sign-in");
  };

  const handleCreateNote = async (templateId = "blank", folder = "") => {
    // Without this guard an impatient double-click creates two blank notes.
    if (isCreatingNote) {
      return;
    }

    setNotesError(null);
    setIsCreatingNote(true);

    const template = findTemplate(templateId);

    try {
      void persistActiveNote();
      const created = await createNote({
        title: template?.noteTitle,
        content: template?.content,
        tags: template?.tags,
        folder,
      });
      setNotes((current) => [created, ...current]);
      setActiveNoteId(created.id);
    } catch (error) {
      setNotesError(error instanceof Error ? error.message : "Failed to create note.");
    } finally {
      setIsCreatingNote(false);
    }
  };

  const handleDeleteActiveNote = async () => {
    if (!notePendingDeletion || isDeletingNote) {
      return;
    }

    setNotesError(null);
    setIsDeletingNote(true);

    // Stop any save of this note before it goes: one landing after the delete
    // would come back "not found".
    const deletingId = notePendingDeletion.id;
    if (autosaveTimerRef.current) window.clearTimeout(autosaveTimerRef.current);
    deletedNoteIdsRef.current.add(deletingId);

    try {
      await deleteNote(deletingId);

      setNotes((current) => {
        const remaining = current.filter((note) => note.id !== notePendingDeletion.id);
        setActiveNoteId(remaining[0]?.id ?? null);
        return remaining;
      });

      setSelectedVerseId(null);
      setNotePendingDeletion(null);
    } catch (error) {
      if (error instanceof ApiError && error.status === 404) {
        // Already gone: the outcome the person asked for.
        setNotes((current) => {
          const remaining = current.filter((note) => note.id !== deletingId);
          setActiveNoteId(remaining[0]?.id ?? null);
          return remaining;
        });
        setNotePendingDeletion(null);
        return;
      }
      deletedNoteIdsRef.current.delete(deletingId);
      setNotesError(error instanceof Error ? error.message : "Failed to delete note.");
    } finally {
      setIsDeletingNote(false);
    }
  };

  const handleLeaveActiveNote = async () => {
    if (!activeNote || isOwner) return;
    if (!window.confirm(`Leave "${activeNote.title || "Untitled Note"}"? You will lose access until it is shared with you again.`)) {
      return;
    }

    setNotesError(null);
    try {
      await leaveNote(activeNote.id);
      setNotes((current) => {
        const remaining = current.filter((note) => note.id !== activeNote.id);
        setActiveNoteId(remaining[0]?.id ?? null);
        return remaining;
      });
    } catch (error) {
      setNotesError(error instanceof Error ? error.message : "Failed to leave the note.");
    }
  };

  const handleTitleChange = (title: string) => {
    handleUpdateActiveNote({ title });
    collabProvider?.doc.getMap<string>(META_MAP).set("title", title);
  };

  const handleCommentBlock = (block: CommentTarget) => {
    setIsCommentsOpen(true);
    setActiveCommentBlockId(block.id);
    setCommentDraft({ blockId: block.id, quote: block.text.trim().slice(0, 500) });
  };

  const handleOpenBlockComments = useCallback((blockId: string) => {
    setIsCommentsOpen(true);
    setActiveCommentBlockId(blockId);
  }, []);

  const handleSelectCommentBlock = (blockId: string | null) => {
    setActiveCommentBlockId(blockId);
    if (!blockId) return;
    document
      .querySelector(`.scholia-blocks [data-id="${CSS.escape(blockId)}"]`)
      ?.scrollIntoView({ behavior: "smooth", block: "center" });
  };

  const handleUpdateActiveNote = (patch: Partial<LocalNote>) => {
    if (!activeNote) {
      return;
    }

    setNotes((current) =>
      current.map((note) =>
        note.id === activeNote.id
          ? {
            ...note,
            ...patch,
            updatedAt: new Date().toISOString(),
            excerpt: patch.content
              ? stripHtml(patch.content).slice(0, 88).replace(/\s+/g, " ")
              : note.excerpt,
          }
          : note,
      ),
    );
  };

  const persistNote = useCallback(async (note: LocalNote) => {
    // Viewers and commenters have nothing to save, and the API would refuse.
    if (!note || !roleAtLeast(note.role, "editor") || deletedNoteIdsRef.current.has(note.id)) {
      return;
    }

    const requestSnapshot = serializeNoteForSave(note);

    setIsSaving(true);
    setNotesError(null);

    try {
      const saved = await updateNote(note);
      let appliedResponse = false;

      setNotes((current) =>
        current.map((currentNote) => {
          if (currentNote.id !== saved.id) {
            return currentNote;
          }

          // Ignore out-of-order responses when the local note has changed since this request was sent.
          if (serializeNoteForSave(currentNote) !== requestSnapshot) {
            return currentNote;
          }

          appliedResponse = true;
          return { ...currentNote, ...saved };
        }),
      );

      if (appliedResponse) {
        lastSavedSnapshotRef.current = serializeNoteForSave(saved);
      }

      setVerseError(null);
    } catch (error) {
      if (isUnresolvedVerseError(error)) {
        setVerseError(error.message);
        return;
      }

      if (error instanceof ApiError && error.status === 404) {
        // Deleted here a moment ago: the save simply lost the race.
        if (deletedNoteIdsRef.current.has(note.id)) return;
        // Deleted or unshared elsewhere: drop it rather than fail the studio.
        deletedNoteIdsRef.current.add(note.id);
        setNotes((current) => current.filter((currentNote) => currentNote.id !== note.id));
        setActiveNoteId((current) => (current === note.id ? null : current));
        setNotesError(`“${note.title || "Untitled Note"}” no longer exists. It was deleted, or is no longer shared with you.`);
        return;
      }

      setNotesError(error instanceof Error ? error.message : "Failed to save note.");
    } finally {
      setIsSaving(false);
    }
  }, []);

  useEffect(() => {
    persistNoteRef.current = persistNote;
  }, [persistNote]);

  const persistActiveNote = async () => {
    if (!activeNote) {
      return;
    }

    await persistNote(activeNote);
  };

  const activeNoteAutosaveSignature = activeNote ? serializeNoteForSave(activeNote) : "";

  useEffect(() => {
    if (!activeNoteRef.current) {
      return;
    }

    const currentSnapshot = activeNoteAutosaveSignature;

    if (currentSnapshot === lastSavedSnapshotRef.current) {
      return;
    }

    if (autosaveTimerRef.current) {
      window.clearTimeout(autosaveTimerRef.current);
    }

    autosaveTimerRef.current = window.setTimeout(() => {
      const note = activeNoteRef.current;

      if (note) {
        void persistNoteRef.current(note);
      }
    }, 900);

    return () => {
      if (autosaveTimerRef.current) {
        window.clearTimeout(autosaveTimerRef.current);
      }
    };
  }, [activeNoteAutosaveSignature]);

  const handleContentChange = (contentHtml: string, plainText: string) => {
    const verseIds = Array.from(
      new Set(findReferenceMatches(plainText).map((reference) => reference.osisId)),
    );

    handleUpdateActiveNote({
      content: contentHtml,
      referenceHint: verseIds[0] ? formatReferenceLabel(verseIds[0]) : undefined,
      verseIds,
    });
  };

  const handleInsertVerseQuote = (contentHtml: string, plainText: string, source: QuoteSource) => {
    if (!activeNote) {
      return;
    }

    const verseIds = Array.from(
      new Set([source.osisId, ...findReferenceMatches(plainText).map((reference) => reference.osisId)]),
    );

    const nextNote: LocalNote = {
      ...activeNote,
      content: contentHtml,
      verseIds,
      referenceHint: formatReferenceLabel(source.osisId),
      updatedAt: new Date().toISOString(),
      excerpt: stripHtml(contentHtml).slice(0, 88).replace(/\s+/g, " "),
    };

    handleUpdateActiveNote(nextNote);

    void persistNote(nextNote);
  };

  const handleSelectVerse = (verseId: string | null) => {
    setSelectedVerseId(verseId);

    if (verseId && isDesktopLayout) {
      setIsContextSidebarOpen(true);
    }
  };

  const handleSelectPassage = (noteId: number, verseId: string) => {
    if (noteId !== activeNoteId) {
      void persistActiveNote();
      // Opening a note clears the verse; this one is applied as it opens.
      pendingVerseRef.current = verseId;
      setActiveNoteId(noteId);
    } else {
      handleSelectVerse(verseId);
    }
    if (isDesktopLayout) setIsContextSidebarOpen(true);
    else setIsNotesSidebarOpen(false);
  };

  const handleOrganize = (patch: { tags?: string[] }) => {
    handleUpdateActiveNote(patch);
  };

  // Folders: the ones the user's notes are in, plus empty ones made in this
  // browser (the server only knows a folder once a note is in it).
  const [storedFolders, saveStoredFolders] = useStoredFolders(userId || null);
  const folders = useMemo(
    () =>
      Array.from(
        new Set([...storedFolders, ...notes.filter((note) => note.role === "owner" && note.folder).map((note) => note.folder)]),
      ).sort((left, right) => left.localeCompare(right, undefined, { sensitivity: "base" })),
    [notes, storedFolders],
  );

  /** Moves notes (folder only, never content) and shows it at once. */
  const handleMoveNotes = async (noteIds: number[], folder: string) => {
    const ids = new Set(noteIds);
    const previous = new Map(notes.filter((note) => ids.has(note.id)).map((note) => [note.id, note.folder]));
    if (previous.size === 0) return;
    setNotes((current) => current.map((note) => (ids.has(note.id) ? { ...note, folder } : note)));
    try {
      await moveNotes([...ids], folder);
    } catch (error) {
      setNotes((current) =>
        current.map((note) => (previous.has(note.id) ? { ...note, folder: previous.get(note.id) ?? "" } : note)),
      );
      setNotesError(error instanceof Error ? `Could not move the note: ${error.message}` : "Could not move the note.");
    }
  };

  const ownNoteIdsIn = (folder: string) =>
    notes.filter((note) => note.role === "owner" && note.folder === folder).map((note) => note.id);

  const handleCreateFolder = (name: string) => {
    if (!folders.includes(name)) saveStoredFolders([...storedFolders, name]);
  };

  const handleRenameFolder = (from: string, to: string) => {
    saveStoredFolders(storedFolders.map((name) => (name === from ? to : name)));
    void handleMoveNotes(ownNoteIdsIn(from), to);
  };

  const handleRemoveFolder = (name: string) => {
    saveStoredFolders(storedFolders.filter((folder) => folder !== name));
    void handleMoveNotes(ownNoteIdsIn(name), "");
  };
  const tagSuggestions = useMemo(() => Array.from(new Set(notes.flatMap((note) => note.tags))).sort(), [notes]);

  // A published note's exports point readers at its page. The token is only
  // known once the sharing state has been read, so it is fetched on demand.
  const activePublicToken = activeNote ? publicTokens[activeNote.id] : undefined;
  useEffect(() => {
    if (!activeNote?.published || activePublicToken || activeNote.role !== "owner") return;
    let active = true;
    const noteId = activeNote.id;
    fetchSharing(noteId)
      .then((sharing) => {
        const token = sharing.publication?.token;
        if (active && token) setPublicTokens((current) => ({ ...current, [noteId]: token }));
      })
      .catch(() => {
        // Exports simply go without the link.
      });
    return () => {
      active = false;
    };
  }, [activeNote?.id, activeNote?.published, activeNote?.role, activePublicToken]);

  // A verse word's hover card links to the word's full entry: switch to the
  // Lexicon tab, then scroll to the entry once the tab has rendered.
  const handleOpenLexiconEntry = useCallback((strongsId: string) => {
    setActiveTab("lexicon");
    window.requestAnimationFrame(() => {
      window.requestAnimationFrame(() => {
        document
          .getElementById(lexiconEntryElementId(strongsId))
          ?.scrollIntoView({ behavior: "smooth", block: "start" });
      });
    });
  }, []);

  const commentsPanel = (
    <CommentsPanel
      comments={noteComments.comments}
      error={noteComments.error}
      loading={noteComments.loading}
      role={activeRole}
      currentUserId={userId}
      blockIds={blockIds}
      activeBlockId={activeCommentBlockId}
      onSelectBlock={handleSelectCommentBlock}
      draft={commentDraft}
      onCancelDraft={() => setCommentDraft(null)}
      onStartThread={noteComments.startThread}
      onReply={noteComments.reply}
      onEdit={noteComments.edit}
      onSetResolved={noteComments.setResolved}
      onDelete={noteComments.remove}
      onClose={() => {
        setIsCommentsOpen(false);
        setCommentDraft(null);
        setActiveCommentBlockId(null);
      }}
    />
  );

  const contextBody = (
    <ContextPanel
      activeTab={activeTab}
      context={contextResult.data}
      isLoading={contextResult.loading}
      lexiconDetails={lexiconDetails}
      onSelectVerse={handleSelectVerse}
    />
  );

  // Loading the notes and minting the first one are the same wait as far as the
  // user is concerned, so both sit behind the studio skeleton rather than
  // flashing an interim screen between them.
  if (isLoadingNotes || (notes.length === 0 && isCreatingStarter)) {
    return <StudioSkeleton isDesktopLayout={isDesktopLayout} />;
  }

  // Only a failed load is a dead end. Having no notes is a normal state.
  if (!hasLoadedNotes) {
    return (
      <StudioUnavailable
        message={notesError ?? firstNoteError}
        isRetrying={isLoadingNotes}
        onRetry={() => {
          setNotesError(null);
          setFirstNoteError(null);
          setReloadToken((token) => token + 1);
        }}
        email={principal?.email ?? null}
        onSignOut={() => void handleSignOut()}
      />
    );
  }

  const fromProvider = providerProfile(session?.user);
  const account = {
    name: principal?.display_name?.trim() || fromProvider.name,
    avatarUrl: fromProvider.avatarUrl,
  };

  const notesSidebar = (mobile: boolean) => (
    <NotesSidebar
      notes={notes}
      folders={folders}
      onCreateFolder={handleCreateFolder}
      onRenameFolder={handleRenameFolder}
      onRemoveFolder={handleRemoveFolder}
      onMoveNote={(noteId, folder) => void handleMoveNotes([noteId], folder)}
      activeNoteId={activeNote?.id ?? -1}
      selectedVerseId={selectedVerseId}
      onSelectNote={(noteId) => {
        void persistActiveNote();
        setActiveNoteId(noteId);
        if (mobile) setIsNotesSidebarOpen(false);
      }}
      onSelectPassage={handleSelectPassage}
      onCreateNote={(templateId, folder) => {
        void handleCreateNote(templateId, folder);
        if (mobile) setIsNotesSidebarOpen(false);
      }}
      isCreatingNote={isCreatingNote}
      onToggleSidebar={() => setIsNotesSidebarOpen(false)}
      isOpen={isNotesSidebarOpen}
      email={principal?.email ?? null}
      account={account}
      onSignOut={() => void handleSignOut()}
    />
  );

  const contextRail = (mode: "desktop" | "mobile") => (
    <ContextRail
      selectedReferenceLabel={selectedReferenceLabel}
      verseLines={contextResult.data?.verses ?? []}
      verseContext={contextResult.data}
      lexiconDetails={lexiconDetails}
      onOpenLexiconEntry={handleOpenLexiconEntry}
      contextError={contextResult.error}
      isLoading={contextResult.loading}
      context={contextBody}
      activeTab={activeTab}
      onSelectTab={setActiveTab}
      onInsertQuote={() => setInsertQuoteSignal((current) => current + 1)}
      canInsertQuote={canEdit && Boolean(quoteSource)}
      onToggleSidebar={() => setIsContextSidebarOpen(false)}
      isOpen={isContextSidebarOpen}
      mode={mode}
      onResizeStart={mode === "desktop" ? beginContextSidebarResize : undefined}
      translation={translation}
      translations={translations}
      onTranslationChange={handleTranslationChange}
      translatedVerses={translatedVerses}
      translationError={
        isTranslated && translatedPassage?.key === `${translation}:${selectedVerseId}` ? translatedPassage.error : null
      }
      onOpenReader={openReader}
    />
  );

  if (!activeNote) {
    return (
      <main className="h-[calc(100dvh-var(--site-footer-h))] w-full p-0">
        <div className="flex h-full w-full overflow-hidden bg-surface">
          {isDesktopLayout ? notesSidebar(false) : null}
          <EmptyStudio
            showAccountLinks={!isDesktopLayout}
            onSignOut={() => void handleSignOut()}
            isCreating={isCreatingNote}
            error={notesError ?? firstNoteError}
            onCreate={(templateId) => void handleCreateNote(templateId)}
          />
        </div>
      </main>
    );
  }

  return (
    <main className="h-[calc(100dvh-var(--site-footer-h))] w-full p-0">
      <div className="flex h-full w-full flex-col overflow-hidden bg-surface lg:flex-row">
        {isDesktopLayout && isNotesSidebarOpen ? notesSidebar(false) : null}

        <section className="flex min-w-0 flex-1 flex-col bg-paper px-4 pb-4 pt-3 sm:px-5 lg:border-y-0 lg:px-7 lg:py-6 2xl:px-10 2xl:py-8">
          {!isDesktopLayout ? (
            // Phones get a real top bar instead of buttons floating over the title.
            <div className="-mx-4 mb-3 flex items-center gap-2 border-b border-line px-3 pb-2.5 sm:-mx-5">
              <button
                type="button"
                onClick={() => {
                  setIsNotesSidebarOpen(true);
                  setIsContextSidebarOpen(false);
                }}
                aria-label="Show notes"
                className="inline-flex h-9 items-center gap-1.5 rounded-full border border-line bg-surface px-3 text-xs font-medium text-ink-2"
              >
                <SidebarToggleIcon side="left" isOpen={false} />
                Notes
              </button>
              <span className="mx-auto truncate text-xs font-medium text-ink-3">Scholia</span>
              <button
                type="button"
                onClick={() => {
                  setIsContextSidebarOpen(true);
                  setIsNotesSidebarOpen(false);
                }}
                aria-label="Show study panel"
                className="inline-flex h-9 items-center gap-1.5 rounded-full border border-line bg-surface px-3 text-xs font-medium text-ink-2"
              >
                Study
                <SidebarToggleIcon side="right" isOpen={false} />
              </button>
            </div>
          ) : null}

          <div className="flex flex-wrap items-center justify-between gap-4 pb-4 lg:pb-5">
            <div className="w-full">
              {isOwner ? (
                <FolderPicker
                  folder={activeNote.folder}
                  folders={folders}
                  onMove={(folder) => {
                    if (!folders.includes(folder)) handleCreateFolder(folder);
                    void handleMoveNotes([activeNote.id], folder);
                  }}
                />
              ) : (
                <p className="text-xs font-medium text-ink-3">Shared note</p>
              )}
              <div className="mt-1 flex flex-wrap items-center justify-between gap-3 lg:mt-2">
                <input
                  aria-label="Note title"
                  value={activeNote.title}
                  readOnly={!canEdit}
                  onChange={(event) => handleTitleChange(event.target.value)}
                  onBlur={() => void persistActiveNote()}
                  className="min-w-0 flex-1 border-0 bg-transparent text-xl font-semibold tracking-tight text-ink outline-none placeholder:text-ink-3 sm:text-2xl"
                />

                {/* Status and note actions. Account actions live at the foot
                    of the notes sidebar. */}
                <div className="flex flex-wrap items-center gap-2">
                  <PresenceIndicator
                    peers={collab.peers}
                    status={collab.status}
                    live={Boolean(collabProvider)}
                  />
                  {!isOwner ? (
                    <span
                      className="rounded-full border border-line bg-surface px-3 py-1 text-xs font-medium text-ink-3"
                      title={activeNote.ownerName ? `Shared by ${activeNote.ownerName}` : undefined}
                    >
                      {ROLE_LABELS[activeRole]}
                    </span>
                  ) : null}
                  <span className="hidden items-center justify-center rounded-full border border-line bg-surface px-3 py-1 text-xs font-medium text-ink-3 sm:flex">
                    {isSaving ? "Saving..." : `Saved ${formatDate(activeNote.updatedAt)}`}
                  </span>
                  {activeNote.published ? (
                    <a
                      href={activePublicToken ? publicNoteUrl(activePublicToken) : undefined}
                      target="_blank"
                      rel="noreferrer"
                      title="Anyone with the link can read this note"
                      className="rounded-full bg-ok-soft px-3 py-1 text-xs font-medium text-ok"
                    >
                      Public
                    </a>
                  ) : null}
                  <button
                    type="button"
                    onClick={() => setIsPresenting(true)}
                    title="Large type for the pulpit or a phone"
                    className="inline-flex items-center gap-1.5 rounded-full border border-line bg-surface px-3 py-1 text-xs font-medium text-ink-3 transition hover:bg-sunken"
                  >
                    <PreachIcon />
                    Preach
                  </button>
                  <ExportMenu
                    note={{
                      title: activeNote.title,
                      content: activeNote.content,
                      byline: activeNote.role !== "owner" && activeNote.ownerName ? `By ${activeNote.ownerName}` : undefined,
                    }}
                    publicUrl={activePublicToken ? publicNoteUrl(activePublicToken) : null}
                  />
                  <button
                    type="button"
                    onClick={() => setIsCommentsOpen((open) => !open)}
                    aria-pressed={isCommentsOpen}
                    className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition ${
                      isCommentsOpen
                        ? "border-line-strong bg-rubric-soft text-ink"
                        : "border-line bg-surface text-ink-3 hover:bg-sunken"
                    }`}
                  >
                    Comments{openCommentCount > 0 ? ` (${openCommentCount})` : ""}
                  </button>
                  {isOwner ? (
                    <button
                      type="button"
                      onClick={() => setIsShareOpen(true)}
                      className="rounded-full bg-rubric px-3.5 py-1 text-xs font-medium text-on-fill transition hover:bg-rubric-2"
                    >
                      Share
                    </button>
                  ) : null}
                  {isOwner ? (
                    <button
                      type="button"
                      onClick={() => setNotePendingDeletion(activeNote)}
                      aria-label="Delete note"
                      title="Delete note"
                      className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-line-strong bg-danger-soft text-danger transition hover:bg-danger-soft"
                    >
                      <TrashIcon />
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => void handleLeaveActiveNote()}
                      className="rounded-full border border-line bg-surface px-3 py-1 text-xs font-medium text-ink-3 transition hover:bg-danger-soft hover:text-danger"
                    >
                      Leave
                    </button>
                  )}
                </div>
              </div>
              {isOwner || canEdit ? (
                <NoteOrganizer
                  tags={activeNote.tags}
                  tagSuggestions={tagSuggestions}
                  editable={canEdit}
                  onChange={handleOrganize}
                />
              ) : (
                <>
                  <p className="mt-2 text-sm text-ink-3">
                    Shared with you{activeNote.ownerName ? ` by ${activeNote.ownerName}` : ""}.
                  </p>
                  <NoteOrganizer
                    tags={activeNote.tags}
                    tagSuggestions={[]}
                    editable={false}
                    onChange={handleOrganize}
                  />
                </>
              )}
              {collab.state.phase === "error" ? (
                <p className="mt-2 text-sm text-danger">
                  Live editing is unavailable right now ({collab.state.message}). Your changes still save, but
                  others will not see them until they reopen the note.
                </p>
              ) : null}
              {notesError ? <p className="mt-2 text-sm text-danger">{notesError}</p> : null}
            </div>
          </div>

          <div className="flex min-h-0 flex-1 gap-4">
            {collab.state.phase === "loading" ? (
              <LoadingRegion
                label="Opening note"
                className="flex min-h-0 flex-1 flex-col rounded-3xl border border-line bg-surface p-8"
              >
                <SkeletonLines count={6} />
              </LoadingRegion>
            ) : (
              <RichNoteEditor
                // Remounted when live editing comes or goes: the editor's
                // extensions are fixed when it is created.
                key={`${activeNote.id}:${collab.state.phase}`}
                noteId={activeNote.id}
                content={activeNote.content}
                insertQuoteSignal={insertQuoteSignal}
                onChange={handleContentChange}
                onBlur={() => void persistActiveNote()}
                onSelectVerse={handleSelectVerse}
                selectedVerseLabel={selectedReferenceLabel}
                quoteSource={quoteSource}
                onInsertVerseQuote={handleInsertVerseQuote}
                translation={translation}
                onTranslationChange={handleTranslationChange}
                collab={collabProvider}
                collabUser={collabUser}
                editable={canEdit}
                commentMarkers={commentMarkers}
                onCommentBlock={canComment ? handleCommentBlock : undefined}
                onOpenBlockComments={handleOpenBlockComments}
                onBlocksChange={setBlockIds}
              />
            )}

            {isCommentsOpen && isDesktopLayout ? (
              <div className="w-80 shrink-0 overflow-hidden rounded-3xl border border-line">
                {commentsPanel}
              </div>
            ) : null}
          </div>

          <div className="mt-4 rounded-2xl border border-line bg-surface text-sm text-ink-2">
            <button
              type="button"
              onClick={() => setIsLinkedVersesOpen((open) => !open)}
              aria-expanded={isLinkedVersesOpen}
              aria-controls="linked-verses"
              className="flex w-full items-center gap-2 rounded-2xl px-4 py-3 text-left transition hover:bg-paper"
            >
              <svg
                aria-hidden="true"
                viewBox="0 0 16 16"
                className={`h-3.5 w-3.5 shrink-0 text-ink-3 transition-transform ${isLinkedVersesOpen ? "rotate-90" : ""}`}
              >
                <path d="M6 3l5 5-5 5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
              <span className="font-medium text-ink">Linked verses</span>
              <span className="rounded-full bg-sunken px-2 py-0.5 text-xs font-medium text-ink-2">
                {activeNote.verseIds.length}
              </span>
            </button>

            {isLinkedVersesOpen ? (
              <div id="linked-verses" className="flex flex-wrap items-center gap-2 border-t border-line px-4 py-3">
                {activeNote.verseIds.length > 0 ? (
                  activeNote.verseIds.map((verseId) => {
                    const selected = verseId === selectedVerseId;

                    return (
                      <button
                        key={verseId}
                        type="button"
                        onClick={() => handleSelectVerse(verseId)}
                        className={`rounded-full px-3 py-1 text-xs font-medium transition ${selected
                          ? "bg-ink text-paper"
                          : "bg-sunken text-ink hover:bg-line"
                          }`}
                      >
                        {formatReferenceLabel(verseId)}
                      </button>
                    );
                  })
                ) : (
                  <span className="text-ink-3">No verses added yet.</span>
                )}
              </div>
            ) : null}

            {/* A save problem with the verses shows even while folded. */}
            {verseError ? <p className="border-t border-line px-4 py-3 text-sm text-danger">{verseError}</p> : null}
          </div>

          {!isDesktopLayout && selectedReferenceLabel ? (
            <button
              type="button"
              onClick={() => {
                setIsContextSidebarOpen(true);
                setIsNotesSidebarOpen(false);
              }}
              className="mt-3 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-rubric px-4 py-3 text-sm font-semibold text-on-fill transition hover:bg-rubric-2"
            >
              <SidebarToggleIcon side="right" isOpen={false} />
              Study {selectedReferenceLabel}
            </button>
          ) : null}
        </section>

        {isDesktopLayout && isContextSidebarOpen ? (
          <div className="relative h-full flex-shrink-0" style={{ width: contextSidebarWidth }}>
            {contextRail("desktop")}
          </div>
        ) : null}
      </div>

      {isDesktopLayout && !isNotesSidebarOpen ? (
        <button
          type="button"
          onClick={() => setIsNotesSidebarOpen(true)}
          aria-label="Show notes sidebar"
          title="Show notes sidebar"
          className="fixed left-4 top-4 z-40 inline-flex h-11 w-11 items-center justify-center rounded-full bg-rubric text-on-fill shadow-pop transition hover:scale-[1.03] hover:bg-rubric-2 lg:top-5"
        >
          <SidebarToggleIcon side="left" isOpen={false} />
        </button>
      ) : null}

      {isDesktopLayout && !isContextSidebarOpen ? (
        <button
          type="button"
          onClick={() => {
            setIsContextSidebarOpen(true);
            if (!isDesktopLayout) {
              setIsNotesSidebarOpen(false);
            }
          }}
          aria-label="Show context sidebar"
          title="Show context sidebar"
          className="fixed right-4 top-4 z-40 inline-flex h-11 w-11 items-center justify-center rounded-full bg-rubric text-on-fill shadow-pop transition hover:scale-[1.03] hover:bg-rubric-2 lg:top-5"
        >
          <SidebarToggleIcon side="right" isOpen={false} />
        </button>
      ) : null}

      {!isDesktopLayout && isNotesSidebarOpen ? (
        <>
          <div
            className="fixed inset-0 z-40 bg-black/30-[1px]"
            onClick={() => setIsNotesSidebarOpen(false)}
            aria-hidden="true"
          />
          <div className="fixed inset-y-0 left-0 z-50 w-[86vw] max-w-[320px] shadow-xl">
            {notesSidebar(true)}
          </div>
        </>
      ) : null}

      {!isDesktopLayout && isContextSidebarOpen ? (
        <>
          <div
            className="fixed inset-0 z-40 bg-black/30-[1px]"
            onClick={() => setIsContextSidebarOpen(false)}
            aria-hidden="true"
          />
          <div className="fixed inset-y-0 right-0 z-50 w-[90vw] max-w-[360px] shadow-xl">
            {contextRail("mobile")}
          </div>
        </>
      ) : null}

      {isCommentsOpen && !isDesktopLayout ? (
        <>
          <div
            className="fixed inset-0 z-40 bg-black/30-[1px]"
            onClick={() => setIsCommentsOpen(false)}
            aria-hidden="true"
          />
          <div className="fixed inset-y-0 right-0 z-50 w-[90vw] max-w-[380px] shadow-xl">{commentsPanel}</div>
        </>
      ) : null}

      {isShareOpen && isOwner ? (
        <ShareDialog
          noteId={activeNote.id}
          noteTitle={activeNote.title}
          onClose={() => setIsShareOpen(false)}
          onPublishedChange={(published) => {
            const noteId = activeNote.id;
            setNotes((current) => current.map((note) => (note.id === noteId ? { ...note, published } : note)));
            if (!published) {
              setPublicTokens((current) => {
                const next = { ...current };
                delete next[noteId];
                return next;
              });
            }
          }}
        />
      ) : null}

      {isPresenting ? (
        <PresentMode noteId={activeNote.id} title={activeNote.title} content={activeNote.content} onClose={() => setIsPresenting(false)} />
      ) : null}

      {readerAt ? (
        <ChapterReader
          initialBook={readerAt.book}
          initialChapter={readerAt.chapter}
          highlightVerseId={selectedVerseId}
          translation={translation}
          translationName={translationName}
          onSelectVerse={(osisId) => {
            handleSelectVerse(osisId);
            if (!isDesktopLayout) {
              setReaderAt(null);
              setIsContextSidebarOpen(true);
            }
          }}
          onClose={() => setReaderAt(null)}
        />
      ) : null}

      {notePendingDeletion ? (
        <DeleteNoteModal
          noteTitle={notePendingDeletion.title}
          isDeleting={isDeletingNote}
          onCancel={() => setNotePendingDeletion(null)}
          onConfirm={() => void handleDeleteActiveNote()}
        />
      ) : null}
    </main>
  );
}

/**
 * Stands in for the whole studio while the first note list loads. It mirrors
 * the real three-column layout rather than showing a centred spinner, so the
 * page does not visibly reassemble itself when the notes land.
 */
function StudioSkeleton({ isDesktopLayout }: { isDesktopLayout: boolean }) {
  return (
    <main className="h-[calc(100dvh-var(--site-footer-h))] w-full p-0">
      <LoadingRegion
        label="Loading your notes"
        className="flex h-full w-full flex-col overflow-hidden bg-surface lg:flex-row"
      >
        {isDesktopLayout ? (
          <aside className="h-full w-65 shrink-0 bg-surface px-4 py-5 2xl:w-72 min-[1920px]:w-80">
            <Skeleton className="h-4 w-16" />
            <Skeleton className="mt-4 h-11 w-full rounded-full" />
            <div className="mt-6 space-y-2">
              {Array.from({ length: 5 }, (_, index) => (
                <div key={index} className="rounded-lg px-3 py-3">
                  <Skeleton className="h-3.5 w-3/4" />
                  <Skeleton className="mt-2 h-3 w-full" />
                  <Skeleton className="mt-3 h-2.5 w-14" />
                </div>
              ))}
            </div>
          </aside>
        ) : null}

        <section className="flex min-w-0 flex-1 flex-col bg-paper px-5 py-5 lg:px-7 lg:py-6">
          <Skeleton className="h-2.5 w-28" />
          <Skeleton className="mt-3 h-7 w-2/5" />
          <SkeletonLines count={2} className="mt-4" />
          <div className="mt-5 flex-1 rounded-md border border-line bg-surface p-4">
            <SkeletonLines count={5} />
          </div>
          <Skeleton className="mt-4 h-12 w-full rounded-md" />
        </section>

        {isDesktopLayout ? (
          <aside className="h-full w-90 shrink-0 border-l border-line bg-surface px-4 py-5">
            <div className="rounded-3xl border border-line bg-paper p-4">
              <Skeleton className="h-3 w-20" />
              <Skeleton className="mt-4 h-8 w-2/3" />
              <div className="mt-4 rounded-xl bg-rubric-soft px-4 py-3">
                <SkeletonLines count={3} />
              </div>
            </div>
            <div className="mt-6 grid grid-cols-2 gap-2">
              {Array.from({ length: 6 }, (_, index) => (
                <Skeleton key={index} className="h-12 rounded-md" />
              ))}
            </div>
          </aside>
        ) : null}
      </LoadingRegion>
    </main>
  );
}

function PreachIcon() {
  return (
    <svg aria-hidden="true" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" className="h-3.5 w-3.5">
      <rect x="2.5" y="2.5" width="11" height="8" rx="1.5" />
      <path strokeLinecap="round" d="M5 13.5h6M8 10.5v3M5 5.5h6M5 7.5h4" />
    </svg>
  );
}

function TrashIcon() {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="h-4 w-4">
      <path strokeLinecap="round" strokeLinejoin="round" d="M3 6h18" />
      <path strokeLinecap="round" strokeLinejoin="round" d="M8 6V4.5A1.5 1.5 0 0 1 9.5 3h5A1.5 1.5 0 0 1 16 4.5V6" />
      <path strokeLinecap="round" strokeLinejoin="round" d="M6 6l1 14h10l1-14" />
      <path strokeLinecap="round" strokeLinejoin="round" d="M10 11v6M14 11v6" />
    </svg>
  );
}

function DeleteNoteModal({
  noteTitle,
  isDeleting,
  onCancel,
  onConfirm,
}: {
  noteTitle: string;
  isDeleting: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/35 px-4 py-6-[2px]">
      <div className="w-full max-w-md rounded-3xl border border-line bg-paper p-6">
        <p className="text-xs font-semibold text-ink">Are you sure?</p>
        <h3 className="mt-3 text-2xl font-semibold tracking-tight text-ink">Delete this note?</h3>
        <p className="mt-3 text-sm leading-6 text-ink-2">
          &quot;{noteTitle || "Untitled Note"}&quot; will be permanently removed. This cannot be undone.
        </p>

        <div className="mt-6 flex items-center justify-end gap-3">
          <button
            type="button"
            onClick={onCancel}
            disabled={isDeleting}
            className="rounded-full border border-line bg-surface px-4 py-2 text-sm font-medium text-ink-2 transition hover:bg-sunken disabled:cursor-not-allowed"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={isDeleting}
            className="rounded-full bg-danger px-4 py-2 text-sm font-medium text-on-fill transition hover:bg-danger/90 disabled:cursor-not-allowed disabled:bg-danger/40"
          >
            {isDeleting ? "Deleting..." : "Delete note"}
          </button>
        </div>
      </div>
    </div>
  );
}

/**
 * The studio cannot open: either the notes never loaded or the blank first note
 * could not be created. Both are genuine failures now that an empty account is
 * filled in automatically, so this reads as a problem worth retrying rather
 * than an ordinary empty state.
 */
/** No notes at all: a normal state, with a way forward rather than an error. */
function EmptyStudio({
  showAccountLinks,
  onSignOut,
  isCreating,
  error,
  onCreate,
}: {
  showAccountLinks: boolean;
  onSignOut: () => void;
  isCreating: boolean;
  error: string | null;
  onCreate: (templateId: string) => void;
}) {
  const starters = NOTE_TEMPLATES.filter((template) => template.id !== "blank").slice(0, 4);
  return (
    <section className="flex min-w-0 flex-1 items-center justify-center overflow-y-auto bg-paper px-5 py-10">
      <div className="w-full max-w-lg">
        <h1 className="text-3xl font-semibold tracking-tight text-ink">No notes yet</h1>
        <p className="mt-3 text-[15px] leading-7 text-ink-2">
          Start with a blank page, or with a template for a sermon or a study. Notes you write appear in the sidebar.
        </p>
        {error ? (
          <p role="alert" className="mt-4 rounded-xl bg-danger-soft px-3 py-2.5 text-sm leading-6 text-danger">
            {error}
          </p>
        ) : null}
        <button
          type="button"
          onClick={() => onCreate("blank")}
          disabled={isCreating}
          className="mt-6 inline-flex items-center gap-2 rounded-full bg-rubric px-5 py-2.5 text-sm font-medium text-on-fill transition hover:bg-rubric-2 disabled:bg-rubric/40"
        >
          <svg aria-hidden="true" viewBox="0 0 12 12" className="h-3 w-3">
            <path d="M6 1v10M1 6h10" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
          </svg>
          {isCreating ? "Creating..." : "New note"}
        </button>
        <div className="mt-8 border-t border-line pt-5">
          <p className="text-xs font-semibold text-ink-3">Or start from a template</p>
          <div className="mt-3 grid gap-2 sm:grid-cols-2">
            {starters.map((template) => (
              <button
                key={template.id}
                type="button"
                onClick={() => onCreate(template.id)}
                disabled={isCreating}
                className="rounded-xl border border-line bg-surface px-3.5 py-3 text-left transition hover:border-line-strong disabled:opacity-60"
              >
                <span className="block text-sm font-semibold text-ink">{template.title}</span>
                <span className="mt-0.5 block text-xs leading-5 text-ink-3">{template.description}</span>
              </button>
            ))}
          </div>
        </div>
        {showAccountLinks ? (
          <div className="mt-8 flex gap-4 border-t border-line pt-4 text-sm text-ink-3">
            <Link href="/settings" className="hover:text-ink">
              Settings
            </Link>
            <button type="button" onClick={onSignOut} className="hover:text-danger">
              Sign out
            </button>
          </div>
        ) : null}
      </div>
    </section>
  );
}

function StudioUnavailable({
  message,
  isRetrying,
  onRetry,
  email,
  onSignOut,
}: {
  message: string | null;
  isRetrying: boolean;
  onRetry: () => void;
  email: string | null;
  onSignOut: () => void;
}) {
  return (
    <main className="flex min-h-[calc(100dvh-var(--site-footer-h))] w-full items-center justify-center px-4 py-6">
      <section className="w-full max-w-md rounded-3xl border border-line bg-surface p-6 shadow-pop">
        <p className="text-xs font-medium text-ink-3">Scholia Notes</p>
        <h1 className="mt-3 text-2xl font-semibold tracking-tight text-ink">
          Your notes did not open
        </h1>
        <p className="mt-2 text-sm leading-6 text-ink-2">
          Nothing has been lost - the app could not reach your notes just now. Try again, and if it
          keeps failing the server is likely down.
        </p>

        {message ? (
          <p
            role="alert"
            className="mt-4 rounded-xl border border-line-strong bg-danger-soft px-3 py-2.5 text-sm leading-6 text-danger"
          >
            {message}
          </p>
        ) : null}

        <button
          type="button"
          onClick={onRetry}
          disabled={isRetrying}
          className="mt-5 inline-flex w-full items-center justify-center rounded-xl bg-rubric px-4 py-2.5 text-sm font-semibold text-on-fill transition hover:bg-rubric-2 disabled:cursor-not-allowed disabled:bg-rubric/40"
        >
          {isRetrying ? "Trying again..." : "Try again"}
        </button>

        <div className="mt-5 border-t border-line pt-4">
          <AccountBlock email={email} onSignOut={onSignOut} />
        </div>
      </section>
    </main>
  );
}

function ContextRail({
  selectedReferenceLabel,
  verseLines,
  verseContext,
  lexiconDetails,
  onOpenLexiconEntry,
  contextError,
  isLoading,
  context,
  activeTab,
  onSelectTab,
  onInsertQuote,
  canInsertQuote,
  onToggleSidebar,
  isOpen,
  mode,
  onResizeStart,
  translation,
  translations,
  onTranslationChange,
  translatedVerses,
  translationError,
  onOpenReader,
}: {
  selectedReferenceLabel: string | null;
  verseLines: NormalizedVerse[];
  verseContext: NormalizedVerseContext | null;
  lexiconDetails: LexiconDetailsState;
  onOpenLexiconEntry: (strongsId: string) => void;
  contextError: string | null;
  isLoading: boolean;
  context: React.ReactNode;
  activeTab: ContextTabKey;
  onSelectTab: (tab: ContextTabKey) => void;
  onInsertQuote: () => void;
  canInsertQuote: boolean;
  onToggleSidebar: () => void;
  isOpen: boolean;
  mode: "desktop" | "mobile";
  onResizeStart?: (event: React.PointerEvent<HTMLButtonElement>) => void;
  translation: string;
  translations: Translation[];
  onTranslationChange: (id: string) => void;
  /** The passage in `translation`, when that is not the BSB; null while loading. */
  translatedVerses: NormalizedVerse[] | null;
  translationError: string | null;
  onOpenReader: () => void;
}) {
  const isTranslated = translation !== DEFAULT_TRANSLATION;

  const translationPicker = (
    <label className="flex items-center gap-1.5 rounded-full border border-line bg-surface px-2.5 py-1 text-xs text-ink-3">
      <span className="sr-only">Translation</span>
      <select
        value={translation}
        onChange={(event) => onTranslationChange(event.target.value)}
        className="max-w-36 bg-transparent font-medium text-ink outline-none"
        title={translations.find((item) => item.id === translation)?.name}
      >
        {translations.map((item) => (
          <option key={item.id} value={item.id}>
            {item.id} · {item.name}
          </option>
        ))}
      </select>
    </label>
  );

  const railClassName =
    mode === "mobile"
      ? "h-full overflow-y-auto border-l border-line bg-surface px-4 py-5"
      : "relative h-full w-full overflow-hidden border-t border-line bg-surface lg:border-l lg:border-t-0";

  if (!selectedReferenceLabel) {
    return (
      <aside className={railClassName}>
        <div className={`flex h-full min-h-0 flex-col ${mode === "mobile" ? "" : "px-4 py-5"}`}>
          <div className="mb-4 flex items-center justify-between gap-2">
            {translationPicker}
            <button
              type="button"
              onClick={onToggleSidebar}
              aria-label={isOpen ? "Hide study panel" : "Show study panel"}
              title={isOpen ? "Hide study panel" : "Show study panel"}
              className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-line bg-surface text-ink-3 transition hover:bg-sunken"
            >
              <SidebarToggleIcon side="right" isOpen={isOpen} />
            </button>
          </div>
          <div className="flex min-h-55 flex-1 flex-col items-start justify-center rounded-3xl border border-dashed border-line bg-paper p-5 text-ink-3">
            <p className="text-sm font-medium text-ink">Study panel</p>
            <h2 className="mt-3 text-2xl font-semibold tracking-tight text-ink">No verse open</h2>
            <p className="mt-3 text-sm leading-6">
              Type a reference such as Romans 8:28 in your note and click it, or open the Bible and pick a verse. Its
              text, original words, people, places and cross references appear here.
            </p>
            <button
              type="button"
              onClick={onOpenReader}
              className="mt-4 rounded-full bg-rubric px-4 py-2 text-sm font-medium text-on-fill transition hover:bg-rubric-2"
            >
              Open the Bible
            </button>
          </div>
        </div>
      </aside>
    );
  }

  return (
    <aside className={railClassName}>
      {mode === "desktop" && onResizeStart ? (
        <button
          type="button"
          aria-label="Resize context sidebar"
          title="Drag to resize context sidebar"
          onPointerDown={onResizeStart}
          className="absolute inset-y-0 left-0 z-20 w-3 cursor-col-resize bg-transparent transition hover:bg-ink/10"
        />
      ) : null}
      <div className="flex h-full min-h-0 flex-col overflow-y-auto px-4 py-5 lg:px-4 lg:py-5">
        <div className="mb-4 flex items-center justify-between gap-2">
          {translationPicker}
          <button
            type="button"
            onClick={onToggleSidebar}
            aria-label={isOpen ? "Hide context sidebar" : "Show context sidebar"}
            title={isOpen ? "Hide context sidebar" : "Show context sidebar"}
            className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-line bg-surface text-ink-3 transition hover:bg-sunken"
          >
            <SidebarToggleIcon side="right" isOpen={isOpen} />
          </button>
        </div>
        <div className="rounded-3xl border border-line bg-paper p-4">
          <div className="flex items-center justify-between gap-2">
            <p className="text-sm text-ink">Scripture</p>
            <button
              type="button"
              onClick={onOpenReader}
              className="rounded-full border border-line bg-surface px-2.5 py-1 text-xs font-medium text-ink-3 transition hover:bg-sunken"
            >
              Read chapter
            </button>
          </div>
          <h2 className="mt-3 text-3xl font-semibold tracking-tight text-ink">{selectedReferenceLabel}</h2>

          <div className="mt-4 rounded-xl bg-rubric-soft px-4 py-4 text-[1.125rem] leading-8 text-ink">
            {isTranslated ? (
              translationError ? (
                <p className="text-sm text-danger">{translationError}</p>
              ) : translatedVerses ? (
                <>
                  <InteractiveVerseLines
                    verses={translatedVerses}
                    analysis={verseContext?.analysis ?? []}
                    lexicon={verseContext?.lexicon ?? []}
                    lexiconDetails={lexiconDetails}
                    onOpenEntry={onOpenLexiconEntry}
                  />
                  <p className="mt-2 text-[11px] leading-4 text-ink-3">
                    {translation}. Dotted words open the Hebrew or Greek behind them; the word list below follows the
                    Berean Standard Bible.
                  </p>
                </>
              ) : (
                <LoadingRegion label={`Loading ${selectedReferenceLabel}`}>
                  <SkeletonLines count={3} />
                </LoadingRegion>
              )
            ) : isLoading ? (
              <LoadingRegion label={`Loading ${selectedReferenceLabel}`}>
                <SkeletonLines count={3} />
              </LoadingRegion>
            ) : verseLines.length > 0 ? (
              <InteractiveVerseLines
                verses={verseLines}
                analysis={verseContext?.analysis ?? []}
                lexicon={verseContext?.lexicon ?? []}
                lexiconDetails={lexiconDetails}
                onOpenEntry={onOpenLexiconEntry}
              />
            ) : (
              "The selected verse will appear here together with its study context."
            )}
          </div>

          <button
            type="button"
            onClick={onInsertQuote}
            disabled={!canInsertQuote}
            className="mt-3 flex w-full items-center justify-center rounded-full bg-rubric px-4 py-2.5 text-sm font-medium text-on-fill transition hover:bg-rubric-2 disabled:cursor-not-allowed disabled:bg-rubric/40"
          >
            Insert quote
          </button>
        </div>

        <div className="mt-6">
          <h3 className="text-sm font-semibold text-ink">Context</h3>
          <div className="mt-3 grid grid-cols-2 gap-2">
            {contextTabs.map((tab) => {
              const selected = tab.key === activeTab;

              return (
                <button
                  key={tab.key}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => onSelectTab(tab.key)}
                  className={`rounded-md border px-3 py-2 text-left transition ${selected
                    ? "border-transparent bg-ink text-paper"
                    : "border-line bg-surface text-ink-2 hover:border-line-strong hover:bg-paper"
                    }`}
                >
                  <span className="block text-sm font-semibold leading-tight">{tab.label}</span>
                  <span className={`mt-0.5 block text-[11px] leading-tight ${selected ? "text-paper/85" : "text-ink-3"}`}>
                    {tab.description}
                  </span>
                </button>
              );
            })}
          </div>

          {contextError ? <p className="mt-3 text-sm text-danger">{contextError}</p> : null}
          <div className="mt-4">{context}</div>
        </div>
      </div>
    </aside>
  );
}

/**
 * Chooses which context tab to render. Each tab owns its own layout and is
 * memoized, so switching tabs or reloading one dataset does not re-render the
 * others.
 */
function ContextPanel({
  activeTab,
  context,
  isLoading,
  lexiconDetails,
  onSelectVerse,
}: {
  activeTab: ContextTabKey;
  context: NormalizedVerseContext | null;
  isLoading: boolean;
  lexiconDetails: LexiconDetailsState;
  onSelectVerse: (verseId: string) => void;
}) {
  // Loading deliberately wins over stale data. `contextResult` holds on to the
  // previous verse's payload while the next request is in flight, and showing
  // John 3:16's words beneath a John 3:17 heading is worse than showing none.
  if (isLoading) {
    return <ContextTabSkeleton tab={activeTab} />;
  }

  if (!context) {
    return (
      <EmptyContextCard
        title="No context data"
        description="Select a verse to load its lexicon, people, geography, and related references."
      />
    );
  }

  switch (activeTab) {
    case "lexicon":
      return (
        <LexiconTab
          entries={context.lexicon}
          analysis={context.analysis}
          verses={context.verses}
          lexiconDetails={lexiconDetails}
        />
      );
    case "geography":
      return (
        <GeographyTab
          locations={context.locations}
          chapterLocations={context.chapterLocations}
          onSelectVerse={onSelectVerse}
        />
      );
    case "history":
      return (
        <HistoryTab
          setting={context.setting}
          world={context.world}
          events={context.events}
          articles={context.articles}
          external={context.external}
          suggestions={context.suggestions}
          groups={context.groups}
          counts={context.counts}
        />
      );
    case "people":
      return <PeopleTab people={context.people} counts={context.counts} onSelectVerse={onSelectVerse} />;
    case "events":
      return <EventsTab events={context.events} />;
    case "crossReferences":
      return (
        <CrossReferencesTab
          crossReferences={context.crossReferences}
          counts={context.counts}
          onSelectReference={onSelectVerse}
        />
      );
  }
}

const ROLE_LABELS: Record<NoteRole, string> = {
  owner: "Owner",
  editor: "Can edit",
  commenter: "Can comment",
  viewer: "View only",
};

/** Who else has the note open, and whether live editing is connected. */
function PresenceIndicator({ peers, status, live }: { peers: CollabPeer[]; status: CollabStatus; live: boolean }) {
  if (!live) return null;

  const shown = peers.slice(0, 4);
  const statusLabel =
    status === "live" ? "Live" : status === "connecting" ? "Connecting…" : "Offline - changes will sync when back";

  return (
    <div className="flex items-center gap-2">
      {shown.length > 0 ? (
        <div className="flex -space-x-1.5">
          {shown.map((peer) => (
            <span
              key={peer.clientId}
              title={peer.name}
              className="flex h-7 w-7 items-center justify-center rounded-full border-2 border-paper text-[11px] font-semibold text-white"
              style={{ backgroundColor: peer.color }}
            >
              {peer.name.charAt(0).toUpperCase()}
            </span>
          ))}
          {peers.length > shown.length ? (
            <span className="flex h-7 w-7 items-center justify-center rounded-full border-2 border-paper bg-line text-[11px] font-semibold text-ink-2">
              +{peers.length - shown.length}
            </span>
          ) : null}
        </div>
      ) : null}
      <span className="flex items-center gap-1.5 text-xs text-ink-3" title={statusLabel}>
        <span
          aria-hidden="true"
          className={`h-2 w-2 rounded-full ${
            status === "live" ? "bg-ok" : status === "connecting" ? "bg-ink-3" : "bg-danger"
          }`}
        />
        <span className="sr-only">{statusLabel}</span>
      </span>
    </div>
  );
}
