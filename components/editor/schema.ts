import type { Extensions } from "@tiptap/core";
import StarterKit from "@tiptap/starter-kit";
import Highlight from "@tiptap/extension-highlight";
import { TaskItem, TaskList } from "@tiptap/extension-list";
import { UniqueID } from "@tiptap/extension-unique-id";
import { isChangeOrigin } from "@tiptap/extension-collaboration";
import { Callout, VerseNumber, VerseQuote } from "@/components/editor/extensions";

/**
 * Blocks that carry a stable `data-id`. Comments are anchored to these ids, so
 * a thread follows its block when text is added above it or the block is
 * dragged elsewhere.
 */
export const BLOCK_ID_TYPES = [
  "paragraph",
  "heading",
  "blockquote",
  "bulletList",
  "orderedList",
  "taskList",
  "listItem",
  "taskItem",
  "codeBlock",
  "horizontalRule",
  "callout",
  "verseQuote",
];

export const BLOCK_ID_ATTRIBUTE = "id";

type ContentExtensionOptions = {
  /** Yjs keeps its own history; StarterKit's would fight it. */
  collaborative: boolean;
  /** False when the note is read-only, so ids are never written. */
  editable: boolean;
};

/**
 * The extensions that define what a note can contain. The editor adds its
 * interactive ones (placeholder, slash menu, reference links) on top; building
 * a collaborative document from a note's HTML needs only these.
 */
export function noteContentExtensions({ collaborative, editable }: ContentExtensionOptions): Extensions {
  return [
    StarterKit.configure({
      heading: { levels: [1, 2, 3] },
      link: { openOnClick: false, autolink: true },
      ...(collaborative ? { undoRedo: false } : {}),
    }),
    Highlight.configure({ multicolor: true }),
    TaskList,
    TaskItem.configure({ nested: true }),
    Callout,
    VerseQuote,
    VerseNumber,
    UniqueID.configure({
      types: BLOCK_ID_TYPES,
      attributeName: BLOCK_ID_ATTRIBUTE,
      updateDocument: editable,
      // A block another person created already has its id; generating one
      // here as well would make the two clients fight over it.
      filterTransaction: collaborative ? (transaction) => !isChangeOrigin(transaction) : null,
    }),
  ];
}
