"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { EditorContent, useEditor, useEditorState } from "@tiptap/react";
import type { Editor, JSONContent, Range } from "@tiptap/core";
import { BubbleMenu } from "@tiptap/react/menus";
import StarterKit from "@tiptap/starter-kit";
import Placeholder from "@tiptap/extension-placeholder";
import Highlight from "@tiptap/extension-highlight";
import { TaskItem, TaskList } from "@tiptap/extension-list";
import DragHandle from "@tiptap/extension-drag-handle-react";
import type { Node as ProseMirrorNode } from "@tiptap/pm/model";
import {
  CALLOUT_TONES,
  Callout,
  SlashCommand,
  VerseNumber,
  VerseQuote,
  VERSE_HIGHLIGHT_COLOR,
  VerseReferenceLinks,
  findReferenceRanges,
  referenceAt,
} from "@/components/editor/extensions";
import type { SlashItem } from "@/components/editor/extensions";
import { SlashMenu } from "@/components/editor/slash-menu";
import type { SlashMenuHandle, SlashMenuState } from "@/components/editor/slash-menu";
import { normalizeNoteHtml } from "@/lib/editor";
import { isNoteFullWidth, setNoteFullWidth } from "@/lib/note-preferences";
import type { NormalizedVerseContext } from "@/lib/types";

type RichNoteEditorProps = {
  noteId: number;
  content: string;
  insertQuoteSignal: number;
  onChange: (contentHtml: string, plainText: string) => void;
  onBlur: () => void;
  onSelectVerse: (verseId: string | null) => void;
  selectedVerseLabel: string | null;
  verseContext: NormalizedVerseContext | null;
  onInsertVerseQuote: (contentHtml: string, plainText: string) => void;
};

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
    icon: "☐",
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
    icon: "❝",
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
  verseContext,
  onInsertVerseQuote,
}: RichNoteEditorProps) {
  const onChangeRef = useRef(onChange);
  const onBlurRef = useRef(onBlur);
  const onSelectVerseRef = useRef(onSelectVerse);
  const selectedVerseLabelRef = useRef(selectedVerseLabel);
  const verseContextRef = useRef(verseContext);
  const onInsertVerseQuoteRef = useRef(onInsertVerseQuote);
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
    verseContextRef.current = verseContext;
    onInsertVerseQuoteRef.current = onInsertVerseQuote;
  }, [onChange, onBlur, onSelectVerse, selectedVerseLabel, verseContext, onInsertVerseQuote]);

  // Built once: the editor is created with them, and anything that changes
  // between renders is read through the refs above.
  const extensions = useMemo(() => {
    const insertQuote = (editor: Editor) =>
      insertVerseQuote(editor, selectedVerseLabelRef.current, verseContextRef.current, (html, text) => {
        lastEmittedRef.current = html;
        onInsertVerseQuoteRef.current(html, text);
      });

    const verseQuoteItem: SlashItem = {
      id: "verse",
      title: "Verse quote",
      description: "Quote the verse open in the sidebar",
      icon: "✝",
      keywords: ["verse", "scripture", "bible", "passage"],
      run: (editor, range) => {
        editor.chain().focus().deleteRange(range).run();
        insertQuote(editor);
      },
    };

    return [
      StarterKit.configure({
        heading: { levels: [1, 2, 3] },
        link: { openOnClick: false, autolink: true },
      }),
      Placeholder.configure({
        includeChildren: true,
        placeholder: ({ node }) => {
          if (node.type.name === "heading") return `Heading ${node.attrs.level as number}`;
          if (node.type.name === "verseQuote") return "";
          return "Write, or type '/' for blocks…";
        },
      }),
      Highlight.configure({ multicolor: true }),
      TaskList,
      TaskItem.configure({ nested: true }),
      Callout,
      VerseQuote,
      VerseNumber,
      // The callbacks below read refs when the editor fires them, on clicks
      // and keystrokes, never while rendering.
      // eslint-disable-next-line react-hooks/refs
      VerseReferenceLinks.configure({
        onSelect: (osisId) => onSelectVerseRef.current(osisId),
      }),
      // eslint-disable-next-line react-hooks/refs
      SlashCommand.configure({
        suggestion: {
          char: "/",
          command: ({ editor, range, props }) => props.run(editor, range),
          items: ({ query }) => {
            const items = selectedVerseLabelRef.current ? [verseQuoteItem, ...BASE_SLASH_ITEMS] : BASE_SLASH_ITEMS;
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
      }),
    ];
  }, []);

  const editor = useEditor({
    immediatelyRender: false,
    extensions,
    content: normalizeNoteHtml(content),
    editorProps: {
      attributes: {
        class: "scholia-blocks",
        "aria-label": "Note",
        spellcheck: "true",
      },
    },
    onUpdate: ({ editor: current }) => {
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

  // The editor is remounted per note, so this only catches the note's content
  // being replaced from outside while it is open.
  useEffect(() => {
    if (!editor || content === lastEmittedRef.current) return;
    lastEmittedRef.current = content;
    editor.commands.setContent(normalizeNoteHtml(content), { emitUpdate: false });
  }, [content, editor]);

  useEffect(() => {
    if (!insertQuoteSignal || !editor) return;
    insertVerseQuote(editor, selectedVerseLabelRef.current, verseContextRef.current, (html, text) => {
      lastEmittedRef.current = html;
      onInsertVerseQuoteRef.current(html, text);
    });
  }, [insertQuoteSignal, editor]);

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

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-4">
      <div className="flex min-h-0 flex-1 flex-col rounded-[28px] border border-black/6 bg-white shadow-[0_12px_32px_rgba(26,20,14,0.05)]">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-b border-black/6 px-5 py-3 text-xs text-[#8e8478]">
          <span>
            <kbd className="rounded border border-black/10 bg-[#f6f2f3] px-1 font-sans text-[11px]">/</kbd> for blocks
          </span>
          <span>Select text to highlight</span>
          <span>References like John 3:16 are highlighted and open in the sidebar</span>
          <button
            type="button"
            onClick={toggleFullWidth}
            aria-pressed={isFullWidth}
            title={isFullWidth ? "Use a readable column width" : "Let the text use the full width"}
            className={`ml-auto hidden items-center gap-1.5 rounded-full border px-2.5 py-1 font-medium transition lg:inline-flex ${
              isFullWidth
                ? "border-[#e8b0be] bg-[#f6e2e7] text-[#681429]"
                : "border-black/8 bg-white text-[#7b6d5c] hover:bg-[#f6f2f3]"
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
                <DragHandle
                  editor={editor}
                  onNodeChange={({ node, pos }) => {
                    hoveredBlockRef.current = node ? { node, pos } : null;
                  }}
                >
                  <div className="flex items-center gap-0.5 pr-1.5 text-[#b2a7a9]">
                    <button
                      type="button"
                      aria-label="Add a block below"
                      title="Add a block below"
                      onClick={addBlockBelow}
                      className="flex h-6 w-6 items-center justify-center rounded-md transition hover:bg-[#f6f2f3] hover:text-[#5e5449]"
                    >
                      <PlusIcon />
                    </button>
                    <span
                      aria-label="Drag to move"
                      title="Drag to move"
                      className="flex h-6 w-5 cursor-grab items-center justify-center rounded-md transition hover:bg-[#f6f2f3] hover:text-[#5e5449] active:cursor-grabbing"
                    >
                      <GripIcon />
                    </span>
                  </div>
                </DragHandle>
                <SelectionToolbar editor={editor} />
              </>
            ) : null}
            <EditorContent editor={editor} className="relative" />
          </div>
        </div>
      </div>

      {slashMenu ? <SlashMenu ref={slashMenuRef} {...slashMenu} /> : null}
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
  label: string | null,
  context: NormalizedVerseContext | null,
  onInserted: (html: string, plainText: string) => void,
): boolean {
  if (!label || !context || context.verses.length === 0) return false;

  const { verses } = context;
  const quoteContent: JSONContent[] =
    verses.length === 1
      ? [{ type: "text", text: verses[0].text }]
      : verses.flatMap((verse, index) => [
          { type: "text", text: String(verse.verse), marks: [{ type: "verseNumber" }] },
          { type: "text", text: ` ${verse.text}${index < verses.length - 1 ? " " : ""}` },
        ]);

  const quote: JSONContent = {
    type: "verseQuote",
    attrs: { label, osisId: context.requestedOsisId },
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
function SelectionToolbar({ editor }: { editor: Editor }) {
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
        return !empty && current.isEditable && !current.isActive("codeBlock") && !current.isActive("verseQuote");
      }}
      className="flex items-center gap-0.5 rounded-xl border border-black/8 bg-white p-1 shadow-[0_12px_32px_rgba(47,16,23,0.16)]"
    >
      {marks.map((mark) => (
        <button
          key={mark.key}
          type="button"
          title={mark.title}
          aria-pressed={Boolean(state[mark.key])}
          onMouseDown={(event) => event.preventDefault()}
          onClick={mark.run}
          className={`h-7 min-w-7 rounded-md px-1.5 text-sm text-[#3c332a] transition hover:bg-[#f6f2f3] ${mark.className} ${
            state[mark.key] ? "bg-[#f1dbe0] text-[#681429]" : ""
          }`}
        >
          {mark.label}
        </button>
      ))}

      <span className="mx-1 h-5 w-px bg-black/10" aria-hidden="true" />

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
            className="flex h-7 w-7 items-center justify-center rounded-md transition hover:bg-[#f6f2f3]"
          >
            <span
              className={`h-4 w-4 rounded-full border ${active ? "border-[#681429] ring-2 ring-[#681429]/25" : "border-black/10"}`}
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
          className="h-7 rounded-md px-1.5 text-xs text-[#8a7f74] transition hover:bg-[#f6f2f3] hover:text-[#3c332a]"
        >
          Clear
        </button>
      ) : null}
    </BubbleMenu>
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
