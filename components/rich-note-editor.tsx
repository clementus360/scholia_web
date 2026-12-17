"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { EditorContent, useEditor, useEditorState } from "@tiptap/react";
import type { Editor, JSONContent, Range } from "@tiptap/core";
import { BubbleMenu } from "@tiptap/react/menus";
import Placeholder from "@tiptap/extension-placeholder";
import DragHandle from "@tiptap/extension-drag-handle-react";
import Collaboration from "@tiptap/extension-collaboration";
import CollaborationCaret from "@tiptap/extension-collaboration-caret";
import type { Node as ProseMirrorNode } from "@tiptap/pm/model";
import {
  CALLOUT_TONES,
  SlashCommand,
  VERSE_HIGHLIGHT_COLOR,
  VerseReferenceLinks,
  findReferenceRanges,
  referenceAt,
} from "@/components/editor/extensions";
import { BLOCK_ID_ATTRIBUTE, noteContentExtensions } from "@/components/editor/schema";
import { CommentMarkers, commentMarkersKey } from "@/components/editor/comment-markers";
import type { CommentMarkerState } from "@/components/editor/comment-markers";
import type { CollabUser, NoteCollabProvider } from "@/lib/collab/provider";
import { DOC_FIELD } from "@/lib/collab/seed";
import type { SlashItem } from "@/components/editor/extensions";
import { SlashMenu } from "@/components/editor/slash-menu";
import type { SlashMenuHandle, SlashMenuState } from "@/components/editor/slash-menu";
import { normalizeNoteHtml } from "@/lib/editor";
import { isNoteFullWidth, setNoteFullWidth } from "@/lib/note-preferences";
import { PassageDialog } from "@/components/editor/passage-dialog";
import type { QuoteSource } from "@/components/editor/passage-dialog";

type RichNoteEditorProps = {
  noteId: number;
  content: string;
  insertQuoteSignal: number;
  onChange: (contentHtml: string, plainText: string) => void;
  onBlur: () => void;
  onSelectVerse: (verseId: string | null) => void;
  selectedVerseLabel: string | null;
  /** The passage "Insert quote" uses: the open verse, in the chosen translation. */
  quoteSource: QuoteSource | null;
  onInsertVerseQuote: (contentHtml: string, plainText: string, source: QuoteSource) => void;
  /** The translation passages are looked up in. */
  translation: string;
  onTranslationChange: (id: string) => void;
  /**
   * The note's live document. When set, it is the source of the content and
   * `content` is ignored; when null, the editor works on `content` alone.
   */
  collab: NoteCollabProvider | null;
  collabUser: CollabUser | null;
  /** False for viewers and commenters. */
  editable: boolean;
  commentMarkers: CommentMarkerState;
  /** Starts a thread on a block; absent when the user cannot comment. */
  onCommentBlock?: (block: CommentTarget) => void;
  onOpenBlockComments: (blockId: string) => void;
  /** The ids of the note's top-level blocks, whenever they change. */
  onBlocksChange?: (blockIds: string[]) => void;
};

export type CommentTarget = { id: string; text: string };

/** Highlighter colours, soft enough to read through. */
export const HIGHLIGHT_COLORS = [
  { name: "Yellow", color: "#fbeeb0" },
  { name: "Rose", color: VERSE_HIGHLIGHT_COLOR },
  { name: "Green", color: "#d6ecd2" },
  { name: "Blue", color: "#d5e5f5" },
  { name: "Purple", color: "#e5dbf3" },
];

/**
 * Plain text of the note, the reference labels of quoted verses included, so
 * a quote keeps its verse linked to the note after later edits.
 */
function notePlainText(editor: Editor): string {
  return editor
    .getText({
      blockSeparator: "\n",
      textSerializers: {
        verseQuote: ({ node }) => `${node.attrs.label as string}\n${node.textContent}`,
      },
    })
    .trimEnd();
}

function blockCommand(run: (editor: Editor) => void) {
  return (editor: Editor, range: Range) => {
    editor.chain().focus().deleteRange(range).run();
    run(editor);
  };
}

const BASE_SLASH_ITEMS: SlashItem[] = [
  {
    id: "text",
    title: "Text",
    description: "Plain paragraph",
    icon: "¶",
    keywords: ["paragraph", "plain"],
    run: blockCommand((editor) => editor.chain().focus().setParagraph().run()),
  },
  {
    id: "h1",
    title: "Heading 1",
    description: "Big section title",
    icon: "H1",
    keywords: ["title", "heading", "h1"],
    run: blockCommand((editor) => editor.chain().focus().setHeading({ level: 1 }).run()),
  },
  {
    id: "h2",
    title: "Heading 2",
    description: "Medium section title",
    icon: "H2",
    keywords: ["subtitle", "heading", "h2"],
    run: blockCommand((editor) => editor.chain().focus().setHeading({ level: 2 }).run()),
  },
  {
    id: "h3",
    title: "Heading 3",
    description: "Small section title",
    icon: "H3",
    keywords: ["heading", "h3"],
    run: blockCommand((editor) => editor.chain().focus().setHeading({ level: 3 }).run()),
  },
  {
    id: "bullet",
    title: "Bulleted list",
    description: "A simple list",
    icon: "•",
    keywords: ["unordered", "list", "ul"],
    run: blockCommand((editor) => editor.chain().focus().toggleBulletList().run()),
  },
  {
    id: "ordered",
    title: "Numbered list",
    description: "A list with numbers",
    icon: "1.",
    keywords: ["ordered", "list", "ol"],
    run: blockCommand((editor) => editor.chain().focus().toggleOrderedList().run()),
  },
  {
    id: "todo",
    title: "To-do list",
    description: "Track things to do",
    icon: "[ ]",
    keywords: ["task", "check", "checkbox", "todo"],
    run: blockCommand((editor) => editor.chain().focus().toggleTaskList().run()),
  },
  ...CALLOUT_TONES.map(
    (tone): SlashItem => ({
      id: `callout-${tone.tone}`,
      title: `${tone.label} callout`,
      description: tone.description,
      icon: tone.icon,
      keywords: ["callout", "highlight", "box", tone.tone],
      run: blockCommand((editor) => editor.chain().focus().setCallout(tone.tone).run()),
    }),
  ),
  {
    id: "quote",
    title: "Quote",
    description: "Quote someone else",
    icon: "“",
    keywords: ["blockquote", "citation"],
    run: blockCommand((editor) => editor.chain().focus().toggleBlockquote().run()),
  },
  {
    id: "divider",
    title: "Divider",
    description: "Separate sections",
    icon: "—",
    keywords: ["hr", "line", "separator", "rule"],
    run: blockCommand((editor) => editor.chain().focus().setHorizontalRule().run()),
  },
  {
    id: "code",
    title: "Code",
    description: "Monospaced block",
    icon: "</>",
    keywords: ["code", "pre", "monospace"],
    run: blockCommand((editor) => editor.chain().focus().toggleCodeBlock().run()),
  },
];

function matchesQuery(item: SlashItem, query: string): boolean {
  const needle = query.trim().toLowerCase();
  if (!needle) return true;
  return [item.title, ...item.keywords].some((value) => value.toLowerCase().includes(needle));
}

export function RichNoteEditor({
  noteId,
  content,
  insertQuoteSignal,
  onChange,
  onBlur,
  onSelectVerse,
  selectedVerseLabel,
  quoteSource,
  onInsertVerseQuote,
  translation,
  onTranslationChange,
  collab,
  collabUser,
  editable,
  commentMarkers,
  onCommentBlock,
  onOpenBlockComments,
  onBlocksChange,
}: RichNoteEditorProps) {
  const onChangeRef = useRef(onChange);
  const onBlurRef = useRef(onBlur);
  const onSelectVerseRef = useRef(onSelectVerse);
  const selectedVerseLabelRef = useRef(selectedVerseLabel);
  const quoteSourceRef = useRef(quoteSource);
  const [isPassageDialogOpen, setIsPassageDialogOpen] = useState(false);
  // Where the "/" command was typed, so the looked-up passage lands there.
  const passageInsertAtRef = useRef<number | null>(null);
  const onInsertVerseQuoteRef = useRef(onInsertVerseQuote);
  const commentMarkersRef = useRef(commentMarkers);
  const onOpenBlockCommentsRef = useRef(onOpenBlockComments);
  const onBlocksChangeRef = useRef(onBlocksChange);
  const lastBlockIdsRef = useRef("");
  const lastEmittedRef = useRef(content);
  const slashMenuRef = useRef<SlashMenuHandle>(null);
  const hoveredBlockRef = useRef<{ node: ProseMirrorNode; pos: number } | null>(null);
  const [slashMenu, setSlashMenu] = useState<SlashMenuState | null>(null);
  // Read once: the editor is remounted per note. It never renders on the
  // server - the studio shows a skeleton until notes load in the browser.
  const [isFullWidth, setIsFullWidth] = useState(() => isNoteFullWidth(noteId));

  const toggleFullWidth = () => {
    const next = !isFullWidth;
    setIsFullWidth(next);
    setNoteFullWidth(noteId, next);
  };

  useEffect(() => {
    onChangeRef.current = onChange;
    onBlurRef.current = onBlur;
    onSelectVerseRef.current = onSelectVerse;
    selectedVerseLabelRef.current = selectedVerseLabel;
    quoteSourceRef.current = quoteSource;
    onInsertVerseQuoteRef.current = onInsertVerseQuote;
    onOpenBlockCommentsRef.current = onOpenBlockComments;
    onBlocksChangeRef.current = onBlocksChange;
  }, [onChange, onBlur, onSelectVerse, selectedVerseLabel, quoteSource, onInsertVerseQuote, onOpenBlockComments, onBlocksChange]);

  // Built once per mount: the studio remounts the editor whenever the note or
  // its collaboration mode changes, and anything that changes between renders
  // is read through the refs above.
  const extensions = useMemo(() => {
    const insertQuote = (editor: Editor) => {
      const source = quoteSourceRef.current;
      if (!source) return false;
      return insertVerseQuote(editor, source, (html, text) => {
        lastEmittedRef.current = html;
        onInsertVerseQuoteRef.current(html, text, source);
      });
    };

    const verseQuoteItem: SlashItem = {
      id: "verse",
      title: "Quote open verse",
      description: "Quote the passage open in the study panel",
      icon: "“”",
      keywords: ["verse", "scripture", "bible", "quote"],
      run: (editor, range) => {
        editor.chain().focus().deleteRange(range).run();
        insertQuote(editor);
      },
    };

    const passageItem: SlashItem = {
      id: "passage",
      title: "Scripture passage",
      description: "Look up any verse or range and quote it",
      icon: "1:1",
      keywords: ["verse", "scripture", "bible", "passage", "lookup", "reference"],
      run: (editor, range) => {
        editor.chain().focus().deleteRange(range).run();
        passageInsertAtRef.current = editor.state.selection.from;
        setIsPassageDialogOpen(true);
      },
    };

    const live = collab
      ? [
          Collaboration.configure({
            document: collab.doc,
            field: DOC_FIELD,
            // UniqueID waits for this before giving existing blocks ids.
            onFirstRender: () => collab.markRendered(),
          }),
          CollaborationCaret.configure({
            provider: collab,
            user: collabUser ?? { name: "Someone", color: "#1a1915" },
          }),
        ]
      : [];

    return [
      ...noteContentExtensions({ collaborative: Boolean(collab), editable }),
      ...live,
       
      CommentMarkers.configure({
        getState: () => commentMarkersRef.current,
        onOpen: (blockId) => onOpenBlockCommentsRef.current(blockId),
      }),
      Placeholder.configure({
        includeChildren: true,
        placeholder: ({ node }) => {
          if (node.type.name === "heading") return `Heading ${node.attrs.level as number}`;
          if (node.type.name === "verseQuote") return "";
          return "Write, or type '/' for blocks…";
        },
      }),
      // The callbacks below read refs when the editor fires them, on clicks
      // and keystrokes, never while rendering.
       
      VerseReferenceLinks.configure({
        onSelect: (osisId) => onSelectVerseRef.current(osisId),
      }),
       
      ...(editable ? [SlashCommand.configure({
        suggestion: {
          char: "/",
          command: ({ editor, range, props }) => props.run(editor, range),
          items: ({ query }) => {
            const items = quoteSourceRef.current
              ? [passageItem, verseQuoteItem, ...BASE_SLASH_ITEMS]
              : [passageItem, ...BASE_SLASH_ITEMS];
            return items.filter((item) => matchesQuery(item, query));
          },
          render: () => ({
            onStart: (props) =>
              setSlashMenu({ items: props.items, rect: props.clientRect?.() ?? null, command: props.command }),
            onUpdate: (props) =>
              setSlashMenu({ items: props.items, rect: props.clientRect?.() ?? null, command: props.command }),
            onKeyDown: ({ event }) => {
              if (event.key === "Escape") {
                setSlashMenu(null);
                return false;
              }
              return slashMenuRef.current?.onKeyDown(event) ?? false;
            },
            onExit: () => setSlashMenu(null),
          }),
        },
      })] : []),
    ];
    // Mount-time configuration; see the comment above.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const editor = useEditor({
    immediatelyRender: false,
    extensions,
    editable,
    // A live note's content comes from its document.
    ...(collab ? {} : { content: normalizeNoteHtml(content) }),
    editorProps: {
      attributes: {
        class: "scholia-blocks",
        "aria-label": "Note",
        spellcheck: "true",
      },
    },
    onCreate: ({ editor: current }) => emitBlockIds(current),
    onUpdate: ({ editor: current }) => {
      emitBlockIds(current);
      // Nothing to save for someone who cannot edit. For editors this also
      // runs on other people's edits, which keeps the stored HTML current.
      if (!current.isEditable) return;

      const html = current.getHTML();
      const text = notePlainText(current);
      lastEmittedRef.current = html;
      onChangeRef.current(html, text);

      const ranges = findReferenceRanges(current.state.doc);
      if (ranges.length > 0) {
        const cursor = current.state.selection.from;
        const atCursor = ranges.find((range) => cursor >= range.from && cursor <= range.to);
        onSelectVerseRef.current((atCursor ?? ranges[ranges.length - 1]).osisId);
      }
    },
    onSelectionUpdate: ({ editor: current }) => {
      const range = referenceAt(current.state, current.state.selection.from);
      if (range) onSelectVerseRef.current(range.osisId);
    },
    onBlur: () => onBlurRef.current(),
  });

  function emitBlockIds(current: Editor) {
    const ids: string[] = [];
    current.state.doc.forEach((node) => {
      const id = node.attrs[BLOCK_ID_ATTRIBUTE] as string | null | undefined;
      if (id) ids.push(id);
    });
    const signature = ids.join("|");
    if (signature === lastBlockIdsRef.current) return;
    lastBlockIdsRef.current = signature;
    onBlocksChangeRef.current?.(ids);
  }

  // Rebuild the comment markers when the threads or the open one change.
  useEffect(() => {
    commentMarkersRef.current = commentMarkers;
    if (!editor || editor.isDestroyed) return;
    editor.view.dispatch(editor.state.tr.setMeta(commentMarkersKey, true).setMeta("addToHistory", false));
  }, [commentMarkers, editor]);

  // The editor is remounted per note, so this only catches the note's content
  // being replaced from outside while it is open. A live note never is: its
  // content arrives through the document.
  useEffect(() => {
    if (collab || !editor || content === lastEmittedRef.current) return;
    lastEmittedRef.current = content;
    editor.commands.setContent(normalizeNoteHtml(content), { emitUpdate: false });
  }, [collab, content, editor]);

  useEffect(() => {
    const source = quoteSourceRef.current;
    if (!insertQuoteSignal || !editor || !editor.isEditable || !source) return;
    insertVerseQuote(editor, source, (html, text) => {
      lastEmittedRef.current = html;
      onInsertVerseQuoteRef.current(html, text, source);
    });
  }, [insertQuoteSignal, editor]);

  const insertLookedUpPassage = (source: QuoteSource) => {
    setIsPassageDialogOpen(false);
    if (!editor || !editor.isEditable) return;
    const at = passageInsertAtRef.current;
    passageInsertAtRef.current = null;
    if (at !== null && at <= editor.state.doc.content.size) {
      editor.commands.setTextSelection(at);
    }
    insertVerseQuote(editor, source, (html, text) => {
      lastEmittedRef.current = html;
      onInsertVerseQuoteRef.current(html, text, source);
    });
  };

  const addBlockBelow = () => {
    const target = hoveredBlockRef.current;
    if (!editor || !target) return;

    // An empty paragraph is used as is; otherwise a new one goes below.
    if (target.node.type.name === "paragraph" && target.node.content.size === 0) {
      editor.chain().focus().insertContentAt(target.pos + 1, "/").run();
      return;
    }

    const at = target.pos + target.node.nodeSize;
    editor
      .chain()
      .focus()
      .insertContentAt(at, { type: "paragraph", content: [{ type: "text", text: "/" }] })
      .setTextSelection(at + 2)
      .run();
  };

  const commentOnHoveredBlock = () => {
    const target = hoveredBlockRef.current;
    const id = target?.node.attrs[BLOCK_ID_ATTRIBUTE] as string | null | undefined;
    if (!target || !id || !onCommentBlock) return;
    onCommentBlock({ id, text: target.node.textContent });
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-4">
      <div className="flex min-h-0 flex-1 flex-col rounded-3xl border border-line bg-surface">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-b border-line px-5 py-3 text-xs text-ink-3">
          {editable ? (
            <>
              <span>
                <kbd className="rounded border border-line-strong bg-sunken px-1 font-sans text-[11px]">/</kbd> for blocks
              </span>
              <span>Select text to highlight{onCommentBlock ? " or comment" : ""}</span>
              <span>References like John 3:16 open in the study panel</span>
            </>
          ) : (
            <span>
              {onCommentBlock ? "You can comment on this note: select text to start a thread" : "You can view this note"}
            </span>
          )}
          <button
            type="button"
            onClick={toggleFullWidth}
            aria-pressed={isFullWidth}
            title={isFullWidth ? "Use a readable column width" : "Let the text use the full width"}
            className={`ml-auto hidden items-center gap-1.5 rounded-full border px-2.5 py-1 font-medium transition lg:inline-flex ${
              isFullWidth
                ? "border-line-strong bg-rubric-soft text-ink"
                : "border-line bg-surface text-ink-3 hover:bg-sunken"
            }`}
          >
            <WidthIcon expanded={isFullWidth} />
            Full width
          </button>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto">
          {/* The column is sized in em by .scholia-blocks, so it widens with the
              fluid type size and keeps a readable line length at any width.
              Side padding leaves room for the block handle where there is a
              pointer to hover with. */}
          <div className={`note-column mx-auto w-full ${isFullWidth ? "is-full-width" : ""} px-5 py-6 sm:px-14 sm:py-8 xl:py-10 2xl:px-20 2xl:py-12`}>
            {editor ? (
              <>
                {editable ? <DragHandle
                  editor={editor}
                  onNodeChange={({ node, pos }) => {
                    hoveredBlockRef.current = node ? { node, pos } : null;
                  }}
                >
                  <div className="flex items-center gap-0.5 pr-1.5 text-ink-3">
                    <button
                      type="button"
                      aria-label="Add a block below"
                      title="Add a block below"
                      onClick={addBlockBelow}
                      className="flex h-6 w-6 items-center justify-center rounded-md transition hover:bg-sunken hover:text-ink-2"
                    >
                      <PlusIcon />
                    </button>
                    {onCommentBlock ? (
                      <button
                        type="button"
                        aria-label="Comment on this block"
                        title="Comment on this block"
                        onClick={commentOnHoveredBlock}
                        className="flex h-6 w-6 items-center justify-center rounded-md transition hover:bg-sunken hover:text-ink-2"
                      >
                        <CommentIcon />
                      </button>
                    ) : null}
                    <span
                      aria-label="Drag to move"
                      title="Drag to move"
                      className="flex h-6 w-5 cursor-grab items-center justify-center rounded-md transition hover:bg-sunken hover:text-ink-2 active:cursor-grabbing"
                    >
                      <GripIcon />
                    </span>
                  </div>
                </DragHandle> : null}
                <SelectionToolbar editor={editor} editable={editable} onComment={onCommentBlock} />
              </>
            ) : null}
            <EditorContent editor={editor} className="relative" />
          </div>
        </div>
      </div>

      {slashMenu ? <SlashMenu ref={slashMenuRef} {...slashMenu} /> : null}

      {isPassageDialogOpen ? (
        <PassageDialog
          initialTranslation={translation}
          onTranslationChange={onTranslationChange}
          onInsert={insertLookedUpPassage}
          onClose={() => {
            setIsPassageDialogOpen(false);
            passageInsertAtRef.current = null;
            editor?.commands.focus();
          }}
        />
      ) : null}
    </div>
  );
}

/**
 * Drops the selected passage into the note as a quote block, after the block
 * the cursor is in, or in place of it when that block is empty, then leaves the
 * cursor in a fresh paragraph below.
 */
function insertVerseQuote(
  editor: Editor,
  source: QuoteSource,
  onInserted: (html: string, plainText: string) => void,
): boolean {
  const { label, verses } = source;
  if (!label || verses.length === 0) return false;

  const quoteContent: JSONContent[] =
    verses.length === 1
      ? [{ type: "text", text: verses[0].text }]
      : verses.flatMap((verse, index) => [
          { type: "text", text: String(verse.verse), marks: [{ type: "verseNumber" }] },
          { type: "text", text: ` ${verse.text}${index < verses.length - 1 ? " " : ""}` },
        ]);

  const quote: JSONContent = {
    type: "verseQuote",
    attrs: { label, osisId: source.osisId },
    content: quoteContent,
  };

  const { $from } = editor.state.selection;
  const block = $from.depth >= 1 ? $from.node(1) : null;
  const replaceEmpty = block !== null && block.type.name === "paragraph" && block.content.size === 0;
  const from = $from.depth >= 1 ? (replaceEmpty ? $from.before(1) : $from.after(1)) : editor.state.doc.content.size;
  const to = replaceEmpty ? $from.after(1) : from;

  editor.chain().focus().insertContentAt({ from, to }, [quote, { type: "paragraph" }]).run();

  const quoteNode = editor.state.doc.nodeAt(from);
  if (quoteNode) {
    editor.commands.setTextSelection(from + quoteNode.nodeSize + 1);
  }

  onInserted(editor.getHTML(), notePlainText(editor));

  return true;
}

/** Formatting and highlighter colours for the selected text. */
function SelectionToolbar({
  editor,
  editable,
  onComment,
}: {
  editor: Editor;
  editable: boolean;
  onComment?: (block: CommentTarget) => void;
}) {
  const state = useEditorState({
    editor,
    selector: ({ editor: current }) => ({
      bold: current.isActive("bold"),
      italic: current.isActive("italic"),
      underline: current.isActive("underline"),
      strike: current.isActive("strike"),
      code: current.isActive("code"),
      highlight: (current.getAttributes("highlight").color as string | undefined) ?? null,
    }),
  });

  const marks: Array<{ key: keyof typeof state; label: string; title: string; run: () => void; className: string }> = [
    { key: "bold", label: "B", title: "Bold (⌘B)", className: "font-bold", run: () => editor.chain().focus().toggleBold().run() },
    { key: "italic", label: "I", title: "Italic (⌘I)", className: "italic font-serif", run: () => editor.chain().focus().toggleItalic().run() },
    { key: "underline", label: "U", title: "Underline (⌘U)", className: "underline", run: () => editor.chain().focus().toggleUnderline().run() },
    { key: "strike", label: "S", title: "Strikethrough", className: "line-through", run: () => editor.chain().focus().toggleStrike().run() },
    { key: "code", label: "</>", title: "Inline code", className: "font-mono text-[11px]", run: () => editor.chain().focus().toggleCode().run() },
  ];

  return (
    <BubbleMenu
      editor={editor}
      shouldShow={({ editor: current, state: editorState }) => {
        const { empty } = editorState.selection;
        if (empty) return false;
        if (!current.isEditable) return Boolean(onComment);
        return !current.isActive("codeBlock") && !current.isActive("verseQuote");
      }}
      className="flex items-center gap-0.5 rounded-xl border border-line bg-surface p-1 shadow-pop"
    >
      {onComment ? (
        <>
          <button
            type="button"
            title="Comment on this block"
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => {
              const target = selectedBlock(editor);
              if (target) onComment(target);
            }}
            className="inline-flex h-7 items-center gap-1 rounded-md px-1.5 text-xs font-medium text-ink transition hover:bg-sunken"
          >
            <CommentIcon />
            Comment
          </button>
          {editable ? <span className="mx-1 h-5 w-px bg-sunken" aria-hidden="true" /> : null}
        </>
      ) : null}

      {editable ? <>
      {marks.map((mark) => (
        <button
          key={mark.key}
          type="button"
          title={mark.title}
          aria-pressed={Boolean(state[mark.key])}
          onMouseDown={(event) => event.preventDefault()}
          onClick={mark.run}
          className={`h-7 min-w-7 rounded-md px-1.5 text-sm text-ink transition hover:bg-sunken ${mark.className} ${
            state[mark.key] ? "bg-rubric-soft text-ink" : ""
          }`}
        >
          {mark.label}
        </button>
      ))}

      <span className="mx-1 h-5 w-px bg-sunken" aria-hidden="true" />

      {HIGHLIGHT_COLORS.map((swatch) => {
        const active = state.highlight === swatch.color;

        return (
          <button
            key={swatch.color}
            type="button"
            title={`Highlight ${swatch.name.toLowerCase()}`}
            aria-label={`Highlight ${swatch.name.toLowerCase()}`}
            aria-pressed={active}
            onMouseDown={(event) => event.preventDefault()}
            onClick={() =>
              active
                ? editor.chain().focus().unsetHighlight().run()
                : editor.chain().focus().setHighlight({ color: swatch.color }).run()
            }
            className="flex h-7 w-7 items-center justify-center rounded-md transition hover:bg-sunken"
          >
            <span
              data-color={swatch.color}
              className={`h-4 w-4 rounded-full border ${active ? "border-ink ring-2 ring-ink/25" : "border-line-strong"}`}
              style={{ backgroundColor: swatch.color }}
            />
          </button>
        );
      })}

      {state.highlight ? (
        <button
          type="button"
          title="Remove highlight"
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => editor.chain().focus().unsetHighlight().run()}
          className="h-7 rounded-md px-1.5 text-xs text-ink-3 transition hover:bg-sunken hover:text-ink"
        >
          Clear
        </button>
      ) : null}
      </> : null}
    </BubbleMenu>
  );
}

/** The top-level block the selection starts in, if it has an id yet. */
function selectedBlock(editor: Editor): CommentTarget | null {
  const { $from } = editor.state.selection;
  if ($from.depth < 1) return null;
  const block = $from.node(1);
  const id = block.attrs[BLOCK_ID_ATTRIBUTE] as string | null | undefined;
  return id ? { id, text: block.textContent } : null;
}

function CommentIcon() {
  return (
    <svg aria-hidden="true" viewBox="0 0 16 16" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round">
      <path d="M2.5 3.5h11v7h-6l-3 2.5v-2.5h-2z" />
    </svg>
  );
}

function WidthIcon({ expanded }: { expanded: boolean }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 16 16" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
      {expanded ? (
        <path d="M6 5 3 8l3 3M10 5l3 3-3 3" />
      ) : (
        <path d="M3 5l3 3-3 3M13 5l-3 3 3 3" />
      )}
      <path d="M1.5 2.5v11M14.5 2.5v11" />
    </svg>
  );
}

function PlusIcon() {
  return (
    <svg aria-hidden="true" viewBox="0 0 16 16" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round">
      <path d="M8 3.5v9M3.5 8h9" />
    </svg>
  );
}

function GripIcon() {
  return (
    <svg aria-hidden="true" viewBox="0 0 10 16" className="h-4 w-2.5" fill="currentColor">
      {[3, 8, 13].flatMap((y) => [
        <circle key={`l${y}`} cx="2.5" cy={y} r="1.3" />,
        <circle key={`r${y}`} cx="7.5" cy={y} r="1.3" />,
      ])}
    </svg>
  );
}
