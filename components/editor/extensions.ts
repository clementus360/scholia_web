import { Extension, Mark, Node, mergeAttributes } from "@tiptap/core";
import type { Editor, Range } from "@tiptap/core";
import { Plugin, PluginKey } from "@tiptap/pm/state";
import type { EditorState } from "@tiptap/pm/state";
import type { Node as ProseMirrorNode } from "@tiptap/pm/model";
import Suggestion from "@tiptap/suggestion";
import type { SuggestionOptions } from "@tiptap/suggestion";
import { findReferenceMatches } from "@/lib/reference";

/* -------------------------------------------------------------------------- */
/* Verse quote                                                                */
/* -------------------------------------------------------------------------- */

declare module "@tiptap/core" {
  interface Commands<ReturnType> {
    callout: {
      /** Wraps the current block in a callout, or retones the one it is in. */
      setCallout: (tone: CalloutTone) => ReturnType;
      unsetCallout: () => ReturnType;
    };
  }
}

/**
 * A quoted passage. The reference is an attribute rendered as a label above
 * the text rather than text of its own, so it cannot be half-deleted into a
 * reference that no longer resolves.
 */
export const VerseQuote = Node.create({
  name: "verseQuote",
  group: "block",
  content: "inline*",
  defining: true,
  // Ahead of the plain blockquote, which would otherwise claim the element.
  priority: 110,

  addAttributes() {
    return {
      label: {
        default: "",
        parseHTML: (element) =>
          element.getAttribute("data-label") ||
          element.querySelector(".verse-quote-reference")?.textContent?.trim() ||
          "",
        // Written by the node's own renderHTML, as data-label.
        renderHTML: () => ({}),
      },
      osisId: {
        default: null,
        parseHTML: (element) => element.getAttribute("data-verse-id"),
        renderHTML: () => ({}),
      },
    };
  },

  parseHTML() {
    return [
      {
        tag: "blockquote.verse-quote",
        contentElement: (element: HTMLElement) =>
          (element.querySelector(".verse-quote-text") as HTMLElement | null) ?? element,
      },
    ];
  },

  renderHTML({ node, HTMLAttributes }) {
    return [
      "blockquote",
      mergeAttributes(HTMLAttributes, {
        class: "verse-quote",
        "data-label": node.attrs.label,
        "data-verse-id": node.attrs.osisId,
      }),
      ["span", { class: "verse-quote-reference", contenteditable: "false" }, node.attrs.label],
      ["span", { class: "verse-quote-text" }, 0],
    ];
  },
});

/** The small verse numbers inside a quoted range. */
export const VerseNumber = Mark.create({
  name: "verseNumber",
  inclusive: false,
  excludes: "_",

  parseHTML() {
    return [{ tag: "sup" }];
  },

  renderHTML() {
    return ["sup", { class: "verse-quote-number" }, 0];
  },
});

/* -------------------------------------------------------------------------- */
/* Callout                                                                    */
/* -------------------------------------------------------------------------- */

export type CalloutTone = "note" | "insight" | "question" | "application";

export const CALLOUT_TONES: Array<{ tone: CalloutTone; label: string; icon: string; description: string }> = [
  { tone: "note", label: "Note", icon: "✎", description: "Set a thought apart" },
  { tone: "insight", label: "Insight", icon: "✦", description: "Something that clicked" },
  { tone: "question", label: "Question", icon: "?", description: "To come back to" },
  { tone: "application", label: "Application", icon: "➜", description: "What to do with it" },
];

const TONE_NAMES = new Set<string>(CALLOUT_TONES.map((entry) => entry.tone));

/** A tinted box around one or more paragraphs, like a Notion callout. */
export const Callout = Node.create({
  name: "callout",
  group: "block",
  content: "block+",
  defining: true,

  addAttributes() {
    return {
      tone: {
        default: "note",
        parseHTML: (element) => {
          const tone = element.getAttribute("data-callout") ?? "note";
          return TONE_NAMES.has(tone) ? tone : "note";
        },
        renderHTML: () => ({}),
      },
    };
  },

  parseHTML() {
    return [
      {
        tag: "div[data-callout]",
        // Skip the icon, which is rendered from the tone rather than stored.
        contentElement: (element: HTMLElement) =>
          (element.querySelector(".callout-body") as HTMLElement | null) ?? element,
      },
    ];
  },

  renderHTML({ node, HTMLAttributes }) {
    const tone = CALLOUT_TONES.find((entry) => entry.tone === node.attrs.tone) ?? CALLOUT_TONES[0];

    return [
      "div",
      mergeAttributes(HTMLAttributes, { "data-callout": tone.tone, class: `callout callout-${tone.tone}` }),
      ["span", { class: "callout-icon", contenteditable: "false", "aria-hidden": "true" }, tone.icon],
      ["div", { class: "callout-body" }, 0],
    ];
  },

  addCommands() {
    return {
      setCallout:
        (tone) =>
        ({ editor, commands }) => {
          if (editor.isActive(this.name)) {
            return commands.updateAttributes(this.name, { tone });
          }

          return commands.wrapIn(this.name, { tone });
        },
      unsetCallout:
        () =>
        ({ commands }) =>
          commands.lift(this.name),
    };
  },

  addKeyboardShortcuts() {
    return {
      // Backspace at the very start of a callout unwraps it, as in Notion.
      Backspace: ({ editor }) => {
        const { $from, empty } = editor.state.selection;

        if (!empty || $from.parentOffset !== 0) return false;

        const calloutDepth = findAncestorDepth($from, this.name);
        if (calloutDepth === null) return false;

        // Only from the first block inside the callout.
        if ($from.index(calloutDepth) !== 0) return false;

        return editor.commands.lift(this.name);
      },
    };
  },
});

function findAncestorDepth(
  $pos: { depth: number; node: (depth: number) => ProseMirrorNode },
  name: string,
): number | null {
  for (let depth = $pos.depth; depth > 0; depth -= 1) {
    if ($pos.node(depth).type.name === name) return depth;
  }

  return null;
}

/* -------------------------------------------------------------------------- */
/* Verse references                                                           */
/* -------------------------------------------------------------------------- */

export type ReferenceRange = { from: number; to: number; osisId: string };

const SKIPPED_BLOCKS = new Set(["codeBlock", "verseQuote"]);

/**
 * Every Bible reference written in the note, with its document positions.
 * Leaf nodes count as one character, so offsets in the block's text map
 * straight back onto positions inside it.
 */
export function findReferenceRanges(doc: ProseMirrorNode): ReferenceRange[] {
  const ranges: ReferenceRange[] = [];

  doc.descendants((node, pos) => {
    if (SKIPPED_BLOCKS.has(node.type.name)) return false;
    if (!node.isTextblock) return true;

    const text = node.textBetween(0, node.content.size, undefined, "￼");

    for (const match of findReferenceMatches(text)) {
      ranges.push({ from: pos + 1 + match.start, to: pos + 1 + match.end, osisId: match.osisId });
    }

    return false;
  });

  return ranges;
}

export function referenceAt(state: EditorState, pos: number): ReferenceRange | null {
  return findReferenceRanges(state.doc).find((range) => pos >= range.from && pos <= range.to) ?? null;
}

/** The highlighter colour a newly written reference gets: the palette's rose. */
export const VERSE_HIGHLIGHT_COLOR = "#f6d5dd";

const verseReferenceKey = new PluginKey("verseReferenceLinks");
const verseHighlightKey = new PluginKey<number[]>("verseReferenceHighlight");

/**
 * Whether the reference at `range` may still be in the middle of being typed:
 * the cursor is inside it, or just past a ":" or "-" that a verse number or
 * range end is about to follow ("John 3:16-").
 */
function isStillTyping(state: EditorState, range: ReferenceRange): boolean {
  const { selection } = state;
  if (!selection.empty) return false;

  const cursor = selection.from;
  if (cursor >= range.from && cursor <= range.to) return true;

  if (cursor === range.to + 1) {
    const next = state.doc.textBetween(range.to, range.to + 1);
    return next === ":" || next === "-" || next === "\u2013";
  }

  return false;
}

/**
 * Makes written references open in the sidebar when clicked, and gives each
 * newly written one an ordinary highlighter mark - the same mark the toolbar
 * applies, so it can be recoloured or cleared like any other highlight.
 *
 * The mark is added only once a reference is finished (the cursor has moved
 * past it), so text typed straight after it does not inherit the highlight,
 * and only to references that were just written: one whose highlight was
 * removed on purpose is left alone.
 */
export const VerseReferenceLinks = Extension.create<{ onSelect: (osisId: string) => void }>({
  name: "verseReferenceLinks",

  addOptions() {
    return { onSelect: () => {} };
  },

  addProseMirrorPlugins() {
    const onSelect = () => this.options.onSelect;

    return [
      new Plugin({
        key: verseReferenceKey,
        props: {
          handleClick: (view, pos) => {
            const range = referenceAt(view.state, pos);
            if (range) onSelect()(range.osisId);
            return false;
          },
        },
      }),

      // State: the start positions of references written but not yet
      // highlighted.
      new Plugin<number[]>({
        key: verseHighlightKey,
        state: {
          init: () => [],
          apply: (tr, pending, oldState, newState) => {
            let next = tr.docChanged ? pending.map((pos) => tr.mapping.map(pos, -1)) : pending;

            const settled = tr.getMeta(verseHighlightKey) as number[] | undefined;
            if (settled) next = next.filter((pos) => !settled.includes(pos));

            // Content loaded wholesale is not something the writer just typed.
            if (tr.docChanged && !settled && !tr.getMeta("preventUpdate")) {
              const known = new Set(
                findReferenceRanges(oldState.doc).map(
                  (range) => `${tr.mapping.map(range.from, -1)}:${tr.mapping.map(range.to)}:${range.osisId}`,
                ),
              );

              for (const range of findReferenceRanges(newState.doc)) {
                if (!known.has(`${range.from}:${range.to}:${range.osisId}`)) next.push(range.from);
              }
            }

            return [...new Set(next)];
          },
        },
        appendTransaction: (_transactions, _oldState, newState) => {
          const pending = verseHighlightKey.getState(newState) ?? [];
          if (pending.length === 0) return null;

          const highlight = newState.schema.marks.highlight;
          const ranges = findReferenceRanges(newState.doc);
          const tr = newState.tr;
          const settled: number[] = [];

          for (const pos of pending) {
            const range = ranges.find((candidate) => candidate.from === pos);

            if (!range) {
              settled.push(pos);
              continue;
            }

            if (isStillTyping(newState, range)) continue;

            settled.push(pos);

            if (highlight && !isFullyHighlighted(newState, range)) {
              tr.addMark(range.from, range.to, highlight.create({ color: VERSE_HIGHLIGHT_COLOR }));
            }
          }

          if (settled.length === 0) return null;

          return tr.setMeta(verseHighlightKey, settled);
        },
      }),
    ];
  },
});

function isFullyHighlighted(state: EditorState, range: ReferenceRange): boolean {
  let covered = true;

  state.doc.nodesBetween(range.from, range.to, (node) => {
    if (node.isText && !node.marks.some((mark) => mark.type.name === "highlight")) covered = false;
  });

  return covered;
}

/* -------------------------------------------------------------------------- */
/* Slash commands                                                             */
/* -------------------------------------------------------------------------- */

export type SlashItem = {
  id: string;
  title: string;
  description: string;
  icon: string;
  keywords: string[];
  run: (editor: Editor, range: Range) => void;
};

export const slashCommandKey = new PluginKey("slashCommand");

/**
 * The "/" menu. Item filtering and rendering live in React; this only wires
 * the suggestion plugin to them.
 */
export const SlashCommand = Extension.create<{
  suggestion: Omit<SuggestionOptions<SlashItem, SlashItem>, "editor">;
}>({
  name: "slashCommand",

  addOptions() {
    return {
      suggestion: {
        char: "/",
        startOfLine: false,
        allowedPrefixes: [" "],
        command: ({ editor, range, props }) => props.run(editor, range),
      },
    };
  },

  addProseMirrorPlugins() {
    return [
      Suggestion({
        pluginKey: slashCommandKey,
        editor: this.editor,
        ...this.options.suggestion,
        // Not inside code, where a slash is just a slash.
        allow: ({ state, range }) => {
          const $from = state.doc.resolve(range.from);
          return $from.parent.type.name !== "codeBlock";
        },
      }),
    ];
  },
});
