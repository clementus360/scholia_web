"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { findReferenceMatches, formatReferenceLabel } from "@/lib/reference";
import { RichNoteEditor } from "@/components/rich-note-editor";
import type { CommentTarget } from "@/components/rich-note-editor";
import type { CommentMarkerState } from "@/components/editor/comment-markers";
import { CommentsPanel } from "@/components/notes/comments-panel";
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
  deleteNote,
  fetchLexiconDetail,
  fetchNotes,
  fetchVerseContext,
  leaveNote,
  roleAtLeast,
  updateNote,
} from "@/lib/scholia";
import type {
  ContextTabKey,
  LexiconDetailsState,
  LocalNote,
  NormalizedVerse,
  NormalizedVerseContext,
  NoteRole,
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

/**
 * Single-verse and range responses are collapsed onto one verse list during
 * normalization, so both cases are just "does the list have anything in it".
 */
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

function hasValidVerseData(context: NormalizedVerseContext | null): boolean {
  return (context?.verses.length ?? 0) > 0;
}

export function ScholiaStudio() {
  const { principal, session, signOut } = useAuth();
  const router = useRouter();
  const searchParams = useSearchParams();
  // `/?note=<id>` opens that note, e.g. after joining one through a share link.
  const requestedNoteId = Number(searchParams.get("note")) || null;
  // Notes and cached lexicon data belong to one account, so both are keyed on
  // the signed-in user and refetched if that changes.
  const userId = session?.user.id ?? null;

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
  const [commentDraft, setCommentDraft] = useState<CommentDraft | null>(null);
  const [activeCommentBlockId, setActiveCommentBlockId] = useState<string | null>(null);
  const [blockIds, setBlockIds] = useState<string[]>([]);

  const lastSavedSnapshotRef = useRef<string>("");
  const firstNoteRequestRef = useRef(false);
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

  // An account with no notes has nothing to render, and a screen that only
  // offers "create your first note" is a dead end asking to be clicked through.
  // The blank note is made for the user instead, so they always land in the
  // studio proper - on first sign-in, and again after deleting the last note.
  useEffect(() => {
    const needsFirstNote =
      hasLoadedNotes && notes.length === 0 && !notesError && !firstNoteError;

    // The ref, not the state, is what makes this safe: state updates land too
    // late to stop a second run of this effect from posting a second note.
    if (!needsFirstNote || firstNoteRequestRef.current) {
      return;
    }

    let isActive = true;
    firstNoteRequestRef.current = true;

    createNote()
      .then((created) => {
        if (!isActive) {
          return;
        }

        setNotes([created]);
        setActiveNoteId(created.id);
      })
      .catch((error: unknown) => {
        if (!isActive) {
          return;
        }

        setFirstNoteError(
          error instanceof Error ? error.message : "Failed to create your first note.",
        );
      })
      .finally(() => {
        firstNoteRequestRef.current = false;
      });

    return () => {
      isActive = false;
    };
  }, [firstNoteError, hasLoadedNotes, notes.length, notesError]);

  useEffect(() => {
    setSelectedVerseId(null);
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

  const handleSignOut = async () => {
    await signOut();
    router.replace("/sign-in");
  };

  const handleCreateNote = async () => {
    // Without this guard an impatient double-click creates two blank notes.
    if (isCreatingNote) {
      return;
    }

    setNotesError(null);
    setIsCreatingNote(true);

    try {
      const created = await createNote();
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

    try {
      await deleteNote(notePendingDeletion.id);

      setNotes((current) => {
        const remaining = current.filter((note) => note.id !== notePendingDeletion.id);
        setActiveNoteId(remaining[0]?.id ?? null);
        return remaining;
      });

      setSelectedVerseId(null);
      setNotePendingDeletion(null);
    } catch (error) {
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
    if (!note || !roleAtLeast(note.role, "editor")) {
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

  const handleInsertVerseQuote = (contentHtml: string, plainText: string) => {
    if (!activeNote || !selectedVerseId || !hasValidVerseData(contextResult.data)) {
      return;
    }

    const verseIds = Array.from(
      new Set([selectedVerseId, ...findReferenceMatches(plainText).map((reference) => reference.osisId)]),
    );

    const nextNote: LocalNote = {
      ...activeNote,
      content: contentHtml,
      verseIds,
      referenceHint: selectedReferenceLabel ?? undefined,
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
  const isPreparingFirstNote =
    notes.length === 0 && !notesError && !firstNoteError;

  if (isLoadingNotes || isPreparingFirstNote) {
    return <StudioSkeleton isDesktopLayout={isDesktopLayout} />;
  }

  if (!activeNote) {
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

  return (
    <main className="h-[calc(100dvh-var(--site-footer-h))] w-full p-0">
      <div className="flex h-full w-full flex-col overflow-hidden bg-white/72 backdrop-blur-md lg:flex-row">
        {isDesktopLayout && isNotesSidebarOpen ? (
          <NotesSidebar
            notes={notes}
            activeNoteId={activeNote.id}
            selectedVerseId={selectedVerseId}
            onSelectNote={(noteId) => {
              void persistActiveNote();
              setActiveNoteId(noteId);
            }}
            onCreateNote={() => void handleCreateNote()}
            isCreatingNote={isCreatingNote}
            onToggleSidebar={() => setIsNotesSidebarOpen(false)}
            isOpen={isNotesSidebarOpen}
            email={principal?.email ?? null}
            onSignOut={() => void handleSignOut()}
          />
        ) : null}

        <section className="flex min-w-0 flex-1 flex-col  bg-[#fcf7f8] px-5 py-5 lg:border-y-0 lg:px-7 lg:py-6 2xl:px-10 2xl:py-8">
          <div className="flex flex-wrap items-center justify-between gap-4 pb-5">
            <div className="w-full">
              <p className="text-xs uppercase tracking-[0.24em] text-[#892a42]">Scholia Notes</p>
              <div className="mt-2 flex flex-wrap items-center justify-between gap-3">
                <input
                  aria-label="Note title"
                  value={activeNote.title}
                  readOnly={!canEdit}
                  onChange={(event) => handleTitleChange(event.target.value)}
                  onBlur={() => void persistActiveNote()}
                  className="min-w-0 border-0 bg-transparent text-2xl font-semibold tracking-tight text-[#1d1813] outline-none placeholder:text-[#978e82]"
                />

                {/* Status only. Account actions live at the foot of the notes
                    sidebar, where they cannot be mistaken for pills that
                    describe the note. */}
                <div className="flex flex-wrap items-center gap-2">
                  <PresenceIndicator
                    peers={collab.peers}
                    status={collab.status}
                    live={Boolean(collabProvider)}
                  />
                  {!isOwner ? (
                    <span
                      className="rounded-full border border-black/8 bg-white px-3 py-1 text-xs font-medium text-[#8a7f74]"
                      title={activeNote.ownerName ? `Shared by ${activeNote.ownerName}` : undefined}
                    >
                      {ROLE_LABELS[activeRole]}
                    </span>
                  ) : null}
                  <span className="flex items-center justify-center rounded-full border border-black/8 bg-white px-3 py-1 text-xs font-medium text-[#8a7f74]">
                    Updated {formatDate(activeNote.updatedAt)}
                  </span>
                  {isSaving ? (
                    <span className="rounded-full border border-black/8 bg-white px-3 py-1 text-xs font-medium text-[#8a7f74]">
                      Saving...
                    </span>
                  ) : null}
                  <button
                    type="button"
                    onClick={() => setIsCommentsOpen((open) => !open)}
                    aria-pressed={isCommentsOpen}
                    className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition ${
                      isCommentsOpen
                        ? "border-[#e8b0be] bg-[#f6e2e7] text-[#681429]"
                        : "border-black/8 bg-white text-[#7b6d5c] hover:bg-[#f6f2f3]"
                    }`}
                  >
                    Comments{openCommentCount > 0 ? ` (${openCommentCount})` : ""}
                  </button>
                  {isOwner ? (
                    <button
                      type="button"
                      onClick={() => setIsShareOpen(true)}
                      className="rounded-full bg-[#8f1b38] px-3.5 py-1 text-xs font-medium text-white transition hover:bg-[#7d1831]"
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
                      className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-[#f0bdc4] bg-[#ffeff1] text-[#a51f31] transition hover:bg-[#ffe2e6]"
                    >
                      <TrashIcon />
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => void handleLeaveActiveNote()}
                      className="rounded-full border border-black/8 bg-white px-3 py-1 text-xs font-medium text-[#7b6d5c] transition hover:bg-[#ffeff1] hover:text-[#a51f31]"
                    >
                      Leave
                    </button>
                  )}
                </div>
              </div>
              <p className="mt-2 text-sm text-[#7e7468]">
                {isOwner
                  ? "Write sermon notes, reading observations, or a simple thought flow while the verse context hydrates beside you."
                  : `Shared with you${activeNote.ownerName ? ` by ${activeNote.ownerName}` : ""}.`}
              </p>
              {collab.state.phase === "error" ? (
                <p className="mt-2 text-sm text-[#9a6a12]">
                  Live editing is unavailable right now ({collab.state.message}). Your changes still save, but
                  others will not see them until they reopen the note.
                </p>
              ) : null}
              {notesError ? <p className="mt-2 text-sm text-[#a51f31]">{notesError}</p> : null}
            </div>
          </div>

          <div className="flex min-h-0 flex-1 gap-4">
            {collab.state.phase === "loading" ? (
              <LoadingRegion
                label="Opening note"
                className="flex min-h-0 flex-1 flex-col rounded-[28px] border border-black/6 bg-white p-8"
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
                verseContext={contextResult.data}
                onInsertVerseQuote={handleInsertVerseQuote}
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
              <div className="w-80 shrink-0 overflow-hidden rounded-[28px] border border-black/6 shadow-[0_12px_32px_rgba(26,20,14,0.05)]">
                {commentsPanel}
              </div>
            ) : null}
          </div>

          <div className="mt-4 flex flex-wrap items-center gap-2 rounded-md border border-black/6 bg-white/80 px-4 py-3 text-sm text-[#6f6458]">
            <span className="font-medium text-[#1f1913]">Linked verses</span>
            {activeNote.verseIds.length > 0 ? (
              activeNote.verseIds.map((verseId) => {
                const selected = verseId === selectedVerseId;

                return (
                  <button
                    key={verseId}
                    type="button"
                    onClick={() => handleSelectVerse(verseId)}
                    className={`rounded-full px-3 py-1 text-xs font-medium transition ${selected
                      ? "bg-[#8f1b38] text-white"
                      : "bg-[#ecdce0] text-[#601226] hover:bg-[#dfc1c8]"
                      }`}
                  >
                    {formatReferenceLabel(verseId)}
                  </button>
                );
              })
            ) : (
              <span className="text-[#988c7c]">No verses added yet.</span>
            )}
            {verseError ? (
              <p className="w-full text-sm text-[#a51f31]">{verseError}</p>
            ) : null}
          </div>

          {!isDesktopLayout && selectedReferenceLabel ? (
            <button
              type="button"
              onClick={() => {
                setIsContextSidebarOpen(true);
                setIsNotesSidebarOpen(false);
              }}
              className="mt-3 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#8f1b38] px-4 py-3 text-sm font-semibold text-white transition hover:bg-[#7d1831]"
            >
              <SidebarToggleIcon side="right" isOpen={false} />
              Show context for {selectedReferenceLabel}
            </button>
          ) : null}
        </section>

        {isDesktopLayout && isContextSidebarOpen ? (
          <div className="relative h-full flex-shrink-0" style={{ width: contextSidebarWidth }}>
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
              canInsertQuote={Boolean(selectedReferenceLabel && hasValidVerseData(contextResult.data))}
              onToggleSidebar={() => setIsContextSidebarOpen(false)}
              isOpen={isContextSidebarOpen}
              mode="desktop"
              onResizeStart={beginContextSidebarResize}
            />
          </div>
        ) : null}
      </div>

      {!isNotesSidebarOpen ? (
        <button
          type="button"
          onClick={() => {
            setIsNotesSidebarOpen(true);
            if (!isDesktopLayout) {
              setIsContextSidebarOpen(false);
            }
          }}
          aria-label="Show notes sidebar"
          title="Show notes sidebar"
          className="fixed left-4 top-4 z-40 inline-flex h-11 w-11 items-center justify-center rounded-full bg-[#8f1b38] text-white shadow-[0_14px_34px_rgba(71,14,28,0.3)] transition hover:scale-[1.03] hover:bg-[#7d1831] lg:top-5"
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
          className="fixed right-4 top-4 z-40 inline-flex h-11 w-11 items-center justify-center rounded-full bg-[#8f1b38] text-white shadow-[0_14px_34px_rgba(71,14,28,0.3)] transition hover:scale-[1.03] hover:bg-[#7d1831] lg:top-5"
        >
          <SidebarToggleIcon side="right" isOpen={false} />
        </button>
      ) : null}

      {!isDesktopLayout && isNotesSidebarOpen ? (
        <>
          <div
            className="fixed inset-0 z-40 bg-black/30 backdrop-blur-[1px]"
            onClick={() => setIsNotesSidebarOpen(false)}
            aria-hidden="true"
          />
          <div className="fixed inset-y-0 left-0 z-50 w-[86vw] max-w-[320px] shadow-xl">
            <NotesSidebar
              notes={notes}
              activeNoteId={activeNote.id}
              selectedVerseId={selectedVerseId}
              onSelectNote={(noteId) => {
                void persistActiveNote();
                setActiveNoteId(noteId);
                setIsNotesSidebarOpen(false);
              }}
              onCreateNote={() => void handleCreateNote()}
              isCreatingNote={isCreatingNote}
              onToggleSidebar={() => setIsNotesSidebarOpen(false)}
              isOpen={isNotesSidebarOpen}
              email={principal?.email ?? null}
              onSignOut={() => void handleSignOut()}
            />
          </div>
        </>
      ) : null}

      {!isDesktopLayout && isContextSidebarOpen ? (
        <>
          <div
            className="fixed inset-0 z-40 bg-black/30 backdrop-blur-[1px]"
            onClick={() => setIsContextSidebarOpen(false)}
            aria-hidden="true"
          />
          <div className="fixed inset-y-0 right-0 z-50 w-[90vw] max-w-[360px] shadow-xl">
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
              canInsertQuote={Boolean(selectedReferenceLabel && hasValidVerseData(contextResult.data))}
              onToggleSidebar={() => setIsContextSidebarOpen(false)}
              isOpen={isContextSidebarOpen}
              mode="mobile"
            />
          </div>
        </>
      ) : null}

      {isCommentsOpen && !isDesktopLayout ? (
        <>
          <div
            className="fixed inset-0 z-40 bg-black/30 backdrop-blur-[1px]"
            onClick={() => setIsCommentsOpen(false)}
            aria-hidden="true"
          />
          <div className="fixed inset-y-0 right-0 z-50 w-[90vw] max-w-[380px] shadow-xl">{commentsPanel}</div>
        </>
      ) : null}

      {isShareOpen && isOwner ? (
        <ShareDialog noteId={activeNote.id} noteTitle={activeNote.title} onClose={() => setIsShareOpen(false)} />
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
        className="flex h-full w-full flex-col overflow-hidden bg-white/72 backdrop-blur-md lg:flex-row"
      >
        {isDesktopLayout ? (
          <aside className="h-full w-65 shrink-0 bg-white px-4 py-5 2xl:w-72 min-[1920px]:w-80">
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

        <section className="flex min-w-0 flex-1 flex-col bg-[#fcf7f8] px-5 py-5 lg:px-7 lg:py-6">
          <Skeleton className="h-2.5 w-28" />
          <Skeleton className="mt-3 h-7 w-2/5" />
          <SkeletonLines count={2} className="mt-4" />
          <div className="mt-5 flex-1 rounded-md border border-black/6 bg-white/80 p-4">
            <SkeletonLines count={5} />
          </div>
          <Skeleton className="mt-4 h-12 w-full rounded-md" />
        </section>

        {isDesktopLayout ? (
          <aside className="h-full w-90 shrink-0 border-l border-black/6 bg-white px-4 py-5">
            <div className="rounded-3xl border border-black/6 bg-[#fefafb] p-4">
              <Skeleton className="h-3 w-20" />
              <Skeleton className="mt-4 h-8 w-2/3" />
              <div className="mt-4 rounded-[14px] bg-[#f1dbe0] px-4 py-3">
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

function SidebarToggleIcon({ side, isOpen }: { side: "left" | "right"; isOpen: boolean }) {
  const arrowPointsTo =
    side === "left"
      ? isOpen
        ? "left"
        : "right"
      : isOpen
        ? "right"
        : "left";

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
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/35 px-4 py-6 backdrop-blur-[2px]">
      <div className="w-full max-w-md rounded-[28px] border border-black/8 bg-[#fefafb] p-6">
        <p className="text-xs font-semibold uppercase tracking-[0.22em] text-[#892a42]">Are you sure?</p>
        <h3 className="mt-3 text-2xl font-semibold tracking-tight text-[#1d1813]">Delete this note?</h3>
        <p className="mt-3 text-sm leading-6 text-[#6f6458]">
          &quot;{noteTitle || "Untitled Note"}&quot; will be permanently removed. This cannot be undone.
        </p>

        <div className="mt-6 flex items-center justify-end gap-3">
          <button
            type="button"
            onClick={onCancel}
            disabled={isDeleting}
            className="rounded-full border border-black/8 bg-white px-4 py-2 text-sm font-medium text-[#5e5449] transition hover:bg-[#f6f2f3] disabled:cursor-not-allowed"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={isDeleting}
            className="rounded-full bg-[#b61f33] px-4 py-2 text-sm font-medium text-white transition hover:bg-[#9f192b] disabled:cursor-not-allowed disabled:bg-[#d3969e]"
          >
            {isDeleting ? "Deleting..." : "Delete note"}
          </button>
        </div>
      </div>
    </div>
  );
}

function NotesSidebar({
  notes,
  activeNoteId,
  selectedVerseId,
  onSelectNote,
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
  onCreateNote: () => void;
  onToggleSidebar: () => void;
  isOpen: boolean;
  isCreatingNote: boolean;
  email: string | null;
  onSignOut: () => void;
}) {
  return (
    // A column so the note list takes the scroll and the account block stays
    // pinned to the bottom edge however long the list grows.
    <aside className="flex h-full w-full flex-col rounded-none bg-white px-4 py-4 lg:w-65 lg:py-5 2xl:w-72 min-[1920px]:w-80">
      <div className="mb-4 flex items-center justify-between">
        <h2 className="text-sm font-semibold text-[#2b2218]">Notes</h2>
        <button
          type="button"
          onClick={onToggleSidebar}
          aria-label={isOpen ? "Hide notes sidebar" : "Show notes sidebar"}
          title={isOpen ? "Hide notes sidebar" : "Show notes sidebar"}
          className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-black/8 bg-white text-[#7b6d5c] transition hover:bg-[#f6f2f3]"
        >
          <SidebarToggleIcon side="left" isOpen={isOpen} />
        </button>
      </div>

      <button
        type="button"
        onClick={onCreateNote}
        disabled={isCreatingNote}
        className="flex h-11 w-full items-center justify-center gap-2 rounded-full bg-[#8f1b38] text-sm font-medium text-white transition hover:bg-[#7d1831] disabled:cursor-not-allowed disabled:bg-[#caa5ae]"
      >
        <span aria-hidden>✎</span>
        {isCreatingNote ? "Adding..." : "Add Note"}
      </button>

      <div className="mt-6 min-h-0 flex-1 overflow-y-auto">
        {[
          { label: "My notes", items: notes.filter((note) => note.role === "owner") },
          { label: "Shared with me", items: notes.filter((note) => note.role !== "owner") },
        ]
          .filter((section) => section.label === "My notes" || section.items.length > 0)
          .map((section) => (
        <div key={section.label} className="mb-5 flex flex-col gap-3">
        <div className="flex items-center justify-between">
          <p className="text-xs uppercase tracking-[0.14em] text-[#8c7b6a]">{section.label}</p>
          <span className="rounded-full bg-white px-2 py-1 text-[11px] font-medium text-[#92877c]">
            {section.items.length}
          </span>
        </div>

        <div className="space-y-2">
          {section.items.map((note) => {
            const selected = note.id === activeNoteId;

            return (
              <button
                key={note.id}
                type="button"
                onClick={() => onSelectNote(note.id)}
                className={`w-full rounded-lg px-3 py-3 text-left transition ${selected
                  ? "bg-[#f5e1e6]"
                  : "bg-transparent hover:border-black/6 hover:bg-white/70"
                  }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-sm font-semibold text-[#241d17]">{note.title}</p>
                    <p className="mt-1 line-clamp-2 text-xs leading-5 text-[#6f655c]">{note.excerpt}</p>
                  </div>
                  {note.pinned ? (
                    <span className="rounded-full bg-[#8f1b38] px-2 py-1 text-[10px] font-semibold uppercase tracking-[0.2em] text-white">
                      Pin
                    </span>
                  ) : null}
                </div>
                {selectedVerseId && note.verseIds.includes(selectedVerseId) ? (
                  <p className="mt-2 text-[11px] font-medium text-[#892a42]">Current verse linked</p>
                ) : null}
                <p className="mt-3 text-[11px] text-[#aea196]">
                  {formatDate(note.updatedAt)}
                  {note.role !== "owner" && note.ownerName ? ` · ${note.ownerName}` : ""}
                </p>
              </button>
            );
          })}
        </div>
        </div>
          ))}
      </div>

      {/* Bleeds to the sidebar edges so the divider reads as a floor under the
          note list rather than another card. */}
      <div className="-mx-4 mt-4 shrink-0 border-t border-black/6 px-4 pt-3">
        <AccountBlock email={email} onSignOut={onSignOut} />
      </div>
    </aside>
  );
}

/**
 * The studio cannot open: either the notes never loaded or the blank first note
 * could not be created. Both are genuine failures now that an empty account is
 * filled in automatically, so this reads as a problem worth retrying rather
 * than an ordinary empty state.
 */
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
      <section className="w-full max-w-md rounded-[24px] border border-black/8 bg-white p-6 shadow-[0_14px_34px_rgba(71,14,28,0.12)]">
        <p className="text-xs uppercase tracking-[0.22em] text-[#892a42]">Scholia Notes</p>
        <h1 className="mt-3 text-2xl font-semibold tracking-tight text-[#1d1813]">
          Your notes did not open
        </h1>
        <p className="mt-2 text-sm leading-6 text-[#6f6458]">
          Nothing has been lost - the app could not reach your notes just now. Try again, and if it
          keeps failing the server is likely down.
        </p>

        {message ? (
          <p
            role="alert"
            className="mt-4 rounded-xl border border-[#f0bdc4] bg-[#ffeff1] px-3 py-2.5 text-sm leading-6 text-[#a51f31]"
          >
            {message}
          </p>
        ) : null}

        <button
          type="button"
          onClick={onRetry}
          disabled={isRetrying}
          className="mt-5 inline-flex w-full items-center justify-center rounded-xl bg-[#8f1b38] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[#7d1831] disabled:cursor-not-allowed disabled:bg-[#caa5ae]"
        >
          {isRetrying ? "Trying again..." : "Try again"}
        </button>

        <div className="mt-5 border-t border-black/6 pt-4">
          <AccountBlock email={email} onSignOut={onSignOut} />
        </div>
      </section>
    </main>
  );
}

/**
 * Who you are signed in as, and how to sign out. Kept out of
 * the note header because a button that sits among status pills reads as one.
 */
function AccountBlock({ email, onSignOut }: { email: string | null; onSignOut: () => void }) {
  const initial = email?.trim().charAt(0).toUpperCase() || "?";

  // No padding of its own: the container supplies it, and the negative margins
  // below pull each control's hover area outward so its text still lines up
  // with everything above it.
  return (
    <div>
      <div className="flex items-center gap-2.5">
        <span
          aria-hidden="true"
          className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#f5e1e6] text-xs font-semibold text-[#841c36]"
        >
          {initial}
        </span>
        <p className="min-w-0 truncate text-xs text-[#6f655c]" title={email ?? undefined}>
          {email ?? "Signed in"}
        </p>
      </div>

      <div className="mt-2 flex items-center justify-end gap-2">
        <button
          type="button"
          onClick={onSignOut}
          className="-mr-1.5 inline-flex items-center gap-1.5 rounded-lg px-1.5 py-1 text-xs font-medium text-[#8a7f74] transition hover:bg-[#f6f2f3] hover:text-[#a51f31]"
        >
          Sign out
          <SignOutIcon />
        </button>
      </div>
    </div>
  );
}

function SignOutIcon() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      className="h-3.5 w-3.5"
    >
      <path d="M6 14H3.5A1.5 1.5 0 0 1 2 12.5v-9A1.5 1.5 0 0 1 3.5 2H6" />
      <path d="M10.5 11 14 8l-3.5-3" />
      <path d="M14 8H6" />
    </svg>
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
}) {
  const railClassName =
    mode === "mobile"
      ? "h-full overflow-y-auto border-l border-black/6 bg-white px-4 py-5"
      : "relative h-full w-full overflow-hidden border-t border-black/6 bg-white lg:border-l lg:border-t-0";

  if (!selectedReferenceLabel) {
    return (
      <aside className={railClassName}>
        <div className={`flex h-full min-h-0 flex-col ${mode === "mobile" ? "" : "px-4 py-5"}`}>
          <div className="mb-4 flex justify-end">
            <button
              type="button"
              onClick={onToggleSidebar}
              aria-label={isOpen ? "Hide context sidebar" : "Show context sidebar"}
              title={isOpen ? "Hide context sidebar" : "Show context sidebar"}
              className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-black/8 bg-white text-[#7b6d5c] transition hover:bg-[#f6f2f3]"
            >
              <SidebarToggleIcon side="right" isOpen={isOpen} />
            </button>
          </div>
          <div className="flex min-h-55 flex-1 flex-col items-start justify-center rounded-3xl border border-dashed border-[#e2d8ca] bg-[#fefafb] p-5 text-[#7e7468]">
            <p className="text-sm font-medium text-[#2e2317]">Scripture</p>
            <h2 className="mt-3 text-2xl font-semibold tracking-tight text-[#17120e]">No verse selected</h2>
            <p className="mt-3 text-sm leading-6">
              Click a verse chip in the note, or use a detected reference from the editor, to load context here.
            </p>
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
          className="absolute inset-y-0 left-0 z-20 w-3 cursor-col-resize bg-transparent transition hover:bg-[#8f1b38]/10"
        />
      ) : null}
      <div className="flex h-full min-h-0 flex-col overflow-y-auto px-4 py-5 lg:px-4 lg:py-5">
        <div className="mb-4 flex justify-end">
          <button
            type="button"
            onClick={onToggleSidebar}
            aria-label={isOpen ? "Hide context sidebar" : "Show context sidebar"}
            title={isOpen ? "Hide context sidebar" : "Show context sidebar"}
            className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-black/8 bg-white text-[#7b6d5c] transition hover:bg-[#f6f2f3]"
          >
            <SidebarToggleIcon side="right" isOpen={isOpen} />
          </button>
        </div>
        <div className="rounded-3xl border border-black/6 bg-[#fefafb] p-4">
          <p className="text-sm text-[#2e2317]">Scripture</p>
          <h2 className="mt-4 text-3xl font-semibold tracking-tight text-[#17120e]">{selectedReferenceLabel}</h2>

          <div className="mt-4 rounded-[14px] bg-[#f1dbe0] px-4 py-4 text-[1.125rem] leading-8 text-[#3c2d1f]">
            {isLoading ? (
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
            className="mt-3 flex w-full items-center justify-center rounded-full bg-[#8f1b38] px-4 py-2.5 text-sm font-medium text-white transition hover:bg-[#7d1831] disabled:cursor-not-allowed disabled:bg-[#d8c8b8]"
          >
            Insert quote
          </button>
        </div>

        <div className="mt-6">
          <h3 className="text-sm font-semibold text-[#2b2218]">Context</h3>
          <div className="mt-3 grid grid-cols-2 gap-2">
            {contextTabs.map((tab) => {
              const selected = tab.key === activeTab;

              return (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => onSelectTab(tab.key)}
                  className={`rounded-md border px-3 py-2 text-left transition ${selected
                    ? "border-transparent bg-[#8f1b38] text-white"
                    : "border-black/8 bg-white text-[#5e5142] hover:border-[#e1cdd2] hover:bg-[#fcf4f6]"
                    }`}
                >
                  <span className="block text-sm font-semibold leading-tight">{tab.label}</span>
                  <span className={`mt-0.5 block text-[11px] leading-tight ${selected ? "text-white/85" : "text-[#8b7d6d]"}`}>
                    {tab.description}
                  </span>
                </button>
              );
            })}
          </div>

          {contextError ? <p className="mt-3 text-sm text-[#a51f31]">{contextError}</p> : null}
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
        <GeographyTab locations={context.locations} mappableLocations={context.mappableLocations} />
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
          people={context.people}
          counts={context.counts}
        />
      );
    case "people":
      return <PeopleTab people={context.people} counts={context.counts} />;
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

function formatDate(value: string) {
  return new Intl.DateTimeFormat("en", {
    month: "short",
    day: "numeric",
  }).format(new Date(value));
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
              className="flex h-7 w-7 items-center justify-center rounded-full border-2 border-[#fcf7f8] text-[11px] font-semibold text-white"
              style={{ backgroundColor: peer.color }}
            >
              {peer.name.charAt(0).toUpperCase()}
            </span>
          ))}
          {peers.length > shown.length ? (
            <span className="flex h-7 w-7 items-center justify-center rounded-full border-2 border-[#fcf7f8] bg-[#d9cfd2] text-[11px] font-semibold text-[#5e5449]">
              +{peers.length - shown.length}
            </span>
          ) : null}
        </div>
      ) : null}
      <span className="flex items-center gap-1.5 text-xs text-[#8a7f74]" title={statusLabel}>
        <span
          aria-hidden="true"
          className={`h-2 w-2 rounded-full ${
            status === "live" ? "bg-[#3f9d5a]" : status === "connecting" ? "bg-[#d6a63a]" : "bg-[#c2414b]"
          }`}
        />
        <span className="sr-only">{statusLabel}</span>
      </span>
    </div>
  );
}
