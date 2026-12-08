/**
 * Note HTML helpers. Notes are stored as the editor's HTML; older notes were
 * written by Quill, whose markup the block editor cannot read as-is, so it is
 * translated on the way in. Nothing is rewritten in storage until the note is
 * next edited and saved.
 */

/** Matches `VERSE_HIGHLIGHT_COLOR`, the rose new references are given. */
const LEGACY_REFERENCE_HIGHLIGHT = "#f6d5dd";

export function stripHtml(content: string): string {
  if (!content) {
    return "";
  }

  return content
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<[^>]*>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Turns stored note HTML into markup the block editor parses faithfully.
 *
 * Quill 2 writes every list as `<ol>` with the real kind on each item's
 * `data-list` ("bullet", "ordered", "checked", "unchecked"), code blocks as a
 * stack of `div.ql-code-block`, and the old verse highlighting as inline
 * `style` spans. Markup the block editor wrote itself passes through unchanged.
 */
export function normalizeNoteHtml(html: string): string {
  if (!html || !html.trim()) {
    return "<p></p>";
  }

  if (typeof DOMParser === "undefined") {
    return html;
  }

  const doc = new DOMParser().parseFromString(`<body>${html}</body>`, "text/html");
  const root = doc.body;

  // Quill's list bullets and check boxes.
  root.querySelectorAll(".ql-ui").forEach((node) => node.remove());

  convertQuillLists(doc, root);
  convertQuillCodeBlocks(doc, root);

  // Quill coloured references with inline-styled spans. Those with a
  // background become highlighter marks, so old notes keep their highlighted
  // references; any other styled span is unwrapped.
  root.querySelectorAll("span[style]").forEach((span) => {
    if (span.closest(".verse-quote")) return;

    if (/background/i.test(span.getAttribute("style") ?? "")) {
      const mark = doc.createElement("mark");
      mark.setAttribute("data-color", LEGACY_REFERENCE_HIGHLIGHT);
      mark.setAttribute("style", `background-color: ${LEGACY_REFERENCE_HIGHLIGHT}`);
      mark.append(...Array.from(span.childNodes));
      span.replaceWith(mark);
      return;
    }

    span.replaceWith(...Array.from(span.childNodes));
  });

  return root.innerHTML;
}

function convertQuillLists(doc: Document, root: HTMLElement) {
  root.querySelectorAll("ol").forEach((list) => {
    const items = Array.from(list.children).filter(
      (child): child is HTMLLIElement => child.tagName === "LI",
    );

    if (!items.some((item) => item.hasAttribute("data-list"))) {
      return;
    }

    // Split one Quill <ol> into runs of the same kind.
    const fragment = doc.createDocumentFragment();
    let current: HTMLElement | null = null;
    let currentKind = "";

    for (const item of items) {
      const kind = item.getAttribute("data-list") ?? "bullet";
      const group = kind === "checked" || kind === "unchecked" ? "task" : kind;

      if (!current || group !== currentKind) {
        currentKind = group;
        current = doc.createElement(group === "ordered" ? "ol" : "ul");
        if (group === "task") current.setAttribute("data-type", "taskList");
        fragment.appendChild(current);
      }

      const next = doc.createElement("li");

      if (group === "task") {
        next.setAttribute("data-type", "taskItem");
        next.setAttribute("data-checked", String(kind === "checked"));
        const paragraph = doc.createElement("p");
        paragraph.append(...Array.from(item.childNodes));
        next.appendChild(paragraph);
      } else {
        next.append(...Array.from(item.childNodes));
      }

      current.appendChild(next);
    }

    list.replaceWith(fragment);
  });
}

function convertQuillCodeBlocks(doc: Document, root: HTMLElement) {
  root.querySelectorAll(".ql-code-block-container").forEach((container) => {
    const lines = Array.from(container.querySelectorAll(".ql-code-block")).map((line) => line.textContent ?? "");
    const pre = doc.createElement("pre");
    const code = doc.createElement("code");
    code.textContent = lines.join("\n");
    pre.appendChild(code);
    container.replaceWith(pre);
  });
}
