/**
 * Getting a note out of Scholia: Markdown, plain text for messaging apps, a
 * Word document, and print (which is also "Save as PDF").
 *
 * The editor's HTML is parsed once into a small block model and every format
 * renders from that, so a verse quote, a callout or a nested list means the
 * same thing in each of them. Runs in the browser only (it needs DOMParser).
 */
import { normalizeNoteHtml } from "@/lib/editor";

export type Inline = {
  text: string;
  bold?: boolean;
  italic?: boolean;
  underline?: boolean;
  strike?: boolean;
  code?: boolean;
  highlight?: boolean;
  /** A verse number inside a quoted range. */
  sup?: boolean;
  href?: string;
  /** A hard line break. */
  br?: boolean;
};

export type ListItem = { inlines: Inline[]; checked?: boolean; children: Block[] };

export type Block =
  | { type: "heading"; level: 1 | 2 | 3; inlines: Inline[] }
  | { type: "paragraph"; inlines: Inline[] }
  | { type: "list"; ordered: boolean; task: boolean; items: ListItem[] }
  | { type: "verse"; label: string; inlines: Inline[] }
  | { type: "blockquote"; blocks: Block[] }
  | { type: "callout"; tone: string; blocks: Block[] }
  | { type: "code"; text: string }
  | { type: "rule" };

export type ExportableNote = {
  title: string;
  content: string;
  /** Shown under the title. */
  byline?: string;
};

const CALLOUT_LABELS: Record<string, string> = {
  note: "Note",
  insight: "Insight",
  question: "Question",
  application: "Application",
};

/* -------------------------------------------------------------------------- */
/* Parsing                                                                    */
/* -------------------------------------------------------------------------- */

export function parseNote(html: string): Block[] {
  const doc = new DOMParser().parseFromString(`<body>${normalizeNoteHtml(html)}</body>`, "text/html");
  return parseBlocks(doc.body);
}

function parseBlocks(parent: Element): Block[] {
  const blocks: Block[] = [];

  for (const node of Array.from(parent.childNodes)) {
    if (node.nodeType === Node.TEXT_NODE) {
      const text = node.textContent ?? "";
      if (text.trim()) blocks.push({ type: "paragraph", inlines: [{ text }] });
      continue;
    }
    if (!(node instanceof Element)) continue;

    const tag = node.tagName.toLowerCase();

    if (tag === "h1" || tag === "h2" || tag === "h3") {
      blocks.push({ type: "heading", level: Number(tag[1]) as 1 | 2 | 3, inlines: parseInlines(node) });
    } else if (tag === "p") {
      blocks.push({ type: "paragraph", inlines: parseInlines(node) });
    } else if (tag === "ul" || tag === "ol") {
      blocks.push(parseList(node));
    } else if (tag === "blockquote" && node.classList.contains("verse-quote")) {
      const label =
        node.getAttribute("data-label") || node.querySelector(".verse-quote-reference")?.textContent?.trim() || "";
      const body = node.querySelector(".verse-quote-text") ?? node;
      blocks.push({ type: "verse", label, inlines: parseInlines(body) });
    } else if (tag === "blockquote") {
      blocks.push({ type: "blockquote", blocks: parseBlocks(node) });
    } else if (tag === "div" && node.hasAttribute("data-callout")) {
      const body = node.querySelector(".callout-body") ?? node;
      blocks.push({ type: "callout", tone: node.getAttribute("data-callout") ?? "note", blocks: parseBlocks(body) });
    } else if (tag === "pre") {
      blocks.push({ type: "code", text: node.textContent ?? "" });
    } else if (tag === "hr") {
      blocks.push({ type: "rule" });
    } else {
      blocks.push(...parseBlocks(node));
    }
  }

  return blocks;
}

function parseList(list: Element): Block {
  const task = list.getAttribute("data-type") === "taskList";
  const items: ListItem[] = [];

  for (const li of Array.from(list.children)) {
    if (li.tagName.toLowerCase() !== "li") continue;
    const content = li.querySelector(":scope > div") ?? li;
    const inlines: Inline[] = [];
    const children: Block[] = [];

    for (const child of Array.from(content.childNodes)) {
      if (child instanceof Element && (child.tagName === "UL" || child.tagName === "OL")) {
        children.push(parseList(child));
      } else if (child instanceof Element && child.tagName === "P") {
        if (inlines.length > 0) inlines.push({ text: "", br: true });
        inlines.push(...parseInlines(child));
      } else if (child instanceof Element && child.tagName === "LABEL") {
        // The task checkbox.
      } else if (child instanceof Element) {
        children.push(...parseBlocks(child));
      } else if (child.textContent?.trim()) {
        inlines.push({ text: child.textContent });
      }
    }

    const checked = task ? li.getAttribute("data-checked") === "true" : undefined;
    items.push({ inlines, checked, children });
  }

  return { type: "list", ordered: list.tagName === "OL", task, items };
}

function parseInlines(element: Node, inherited: Omit<Inline, "text"> = {}): Inline[] {
  const out: Inline[] = [];

  for (const node of Array.from(element.childNodes)) {
    if (node.nodeType === Node.TEXT_NODE) {
      const text = node.textContent ?? "";
      if (text) out.push({ ...inherited, text });
      continue;
    }
    if (!(node instanceof Element)) continue;

    const tag = node.tagName.toLowerCase();
    if (tag === "br") {
      out.push({ text: "", br: true });
      continue;
    }

    const style: Omit<Inline, "text"> = { ...inherited };
    if (tag === "strong" || tag === "b") style.bold = true;
    if (tag === "em" || tag === "i") style.italic = true;
    if (tag === "u") style.underline = true;
    if (tag === "s" || tag === "del" || tag === "strike") style.strike = true;
    if (tag === "code") style.code = true;
    if (tag === "mark") style.highlight = true;
    if (tag === "sup") style.sup = true;
    if (tag === "a") style.href = node.getAttribute("href") ?? undefined;

    out.push(...parseInlines(node, style));
  }

  return out;
}

export function inlineText(inlines: Inline[]): string {
  return inlines.map((inline) => (inline.br ? "\n" : inline.text)).join("");
}

/* -------------------------------------------------------------------------- */
/* Markdown                                                                   */
/* -------------------------------------------------------------------------- */

function mdInline(inlines: Inline[]): string {
  return inlines
    .map((inline) => {
      if (inline.br) return "  \n";
      let text = inline.text;
      if (!text) return "";
      if (inline.code) return `\`${text}\``;
      if (inline.sup) return `<sup>${text}</sup>`;
      text = text.replace(/([*_`\[\]])/g, "\\$1");
      const lead = text.match(/^\s*/)?.[0] ?? "";
      const trail = text.match(/\s*$/)?.[0] ?? "";
      let core = text.trim();
      if (!core) return text;
      if (inline.bold) core = `**${core}**`;
      if (inline.italic) core = `*${core}*`;
      if (inline.strike) core = `~~${core}~~`;
      if (inline.highlight) core = `==${core}==`;
      if (inline.href) core = `[${core}](${inline.href})`;
      return `${lead}${core}${trail}`;
    })
    .join("");
}

function mdBlocks(blocks: Block[], indent = ""): string[] {
  const lines: string[] = [];

  for (const block of blocks) {
    switch (block.type) {
      case "heading":
        lines.push(`${"#".repeat(block.level + 1)} ${mdInline(block.inlines)}`, "");
        break;
      case "paragraph": {
        const text = mdInline(block.inlines);
        if (text.trim()) lines.push(`${indent}${text}`, "");
        break;
      }
      case "list":
        block.items.forEach((item, index) => {
          const marker = block.task ? `- [${item.checked ? "x" : " "}]` : block.ordered ? `${index + 1}.` : "-";
          lines.push(`${indent}${marker} ${mdInline(item.inlines)}`);
          for (const child of mdBlocks(item.children, `${indent}   `)) {
            if (child.trim()) lines.push(child);
          }
        });
        lines.push("");
        break;
      case "verse":
        lines.push(`${indent}> **${block.label}**  `, `${indent}> ${mdInline(block.inlines)}`, "");
        break;
      case "blockquote":
        for (const line of mdBlocks(block.blocks)) lines.push(`${indent}> ${line}`.trimEnd());
        lines.push("");
        break;
      case "callout": {
        const label = CALLOUT_LABELS[block.tone] ?? "Note";
        const inner = mdBlocks(block.blocks).filter((line) => line.trim());
        lines.push(`${indent}> **${label}:** ${inner[0] ?? ""}`);
        for (const line of inner.slice(1)) lines.push(`${indent}> ${line}`);
        lines.push("");
        break;
      }
      case "code":
        lines.push("```", block.text, "```", "");
        break;
      case "rule":
        lines.push("---", "");
        break;
    }
  }

  return lines;
}

export function toMarkdown(note: ExportableNote): string {
  const head = [`# ${note.title || "Untitled Note"}`, ""];
  if (note.byline) head.push(`*${note.byline}*`, "");
  return [...head, ...mdBlocks(parseNote(note.content))].join("\n").replace(/\n{3,}/g, "\n\n").trim() + "\n";
}

/* -------------------------------------------------------------------------- */
/* Plain text (WhatsApp, SMS, email)                                          */
/* -------------------------------------------------------------------------- */

/** WhatsApp and Telegram read *bold* and _italic_; elsewhere they are harmless. */
function plainInline(inlines: Inline[]): string {
  return inlines
    .map((inline) => {
      if (inline.br) return "\n";
      const text = inline.text;
      if (!text.trim()) return text;
      if (inline.sup) return `${text}`;
      const lead = text.match(/^\s*/)?.[0] ?? "";
      const trail = text.match(/\s*$/)?.[0] ?? "";
      let core = text.trim();
      if (inline.bold) core = `*${core}*`;
      if (inline.italic) core = `_${core}_`;
      if (inline.href && inline.href !== core) core = `${core} (${inline.href})`;
      return `${lead}${core}${trail}`;
    })
    .join("");
}

function plainBlocks(blocks: Block[], indent = ""): string[] {
  const lines: string[] = [];

  for (const block of blocks) {
    switch (block.type) {
      case "heading":
        lines.push("", `*${inlineText(block.inlines).trim().toUpperCase()}*`);
        break;
      case "paragraph": {
        const text = plainInline(block.inlines);
        if (text.trim()) lines.push(`${indent}${text}`);
        break;
      }
      case "list":
        block.items.forEach((item, index) => {
          const marker = block.task ? (item.checked ? "☑" : "☐") : block.ordered ? `${index + 1}.` : "•";
          lines.push(`${indent}${marker} ${plainInline(item.inlines)}`);
          lines.push(...plainBlocks(item.children, `${indent}   `));
        });
        break;
      case "verse":
        lines.push("", `📖 *${block.label}*`, `_${inlineText(block.inlines).replace(/\s+/g, " ").trim()}_`, "");
        break;
      case "blockquote":
        for (const line of plainBlocks(block.blocks)) lines.push(`> ${line}`);
        break;
      case "callout": {
        const label = CALLOUT_LABELS[block.tone] ?? "Note";
        const inner = plainBlocks(block.blocks).filter((line) => line.trim());
        lines.push(`▸ *${label}:* ${inner.join(" ")}`);
        break;
      }
      case "code":
        lines.push("```" + block.text + "```");
        break;
      case "rule":
        lines.push("―――");
        break;
    }
  }

  return lines;
}

export function toPlainText(note: ExportableNote, link?: string): string {
  const lines = [`*${note.title || "Untitled Note"}*`];
  if (note.byline) lines.push(`_${note.byline}_`);
  lines.push("", ...plainBlocks(parseNote(note.content)));
  if (link) lines.push("", `Read it online: ${link}`);
  return lines.join("\n").replace(/\n{3,}/g, "\n\n").trim() + "\n";
}

/* -------------------------------------------------------------------------- */
/* Word                                                                       */
/* -------------------------------------------------------------------------- */

export async function toDocx(note: ExportableNote): Promise<Blob> {
  const docx = await import("docx");
  const {
    AlignmentType,
    BorderStyle,
    Document,
    ExternalHyperlink,
    HeadingLevel,
    LevelFormat,
    Packer,
    Paragraph,
    ShadingType,
    TextRun,
  } = docx;

  type Child = InstanceType<typeof TextRun> | InstanceType<typeof ExternalHyperlink>;

  const runs = (inlines: Inline[], extra: { italics?: boolean; color?: string } = {}): Child[] =>
    inlines.map((inline) => {
      if (inline.br) return new TextRun({ text: "", break: 1 });
      const run = new TextRun({
        text: inline.text,
        bold: inline.bold,
        italics: inline.italic || extra.italics,
        underline: inline.underline || inline.href ? {} : undefined,
        strike: inline.strike,
        font: inline.code ? "Consolas" : undefined,
        highlight: inline.highlight ? "yellow" : undefined,
        superScript: inline.sup,
        color: inline.href ? "1A1915" : extra.color,
      });
      return inline.href ? new ExternalHyperlink({ link: inline.href, children: [run] }) : run;
    });

  const accentBorder = {
    left: { style: BorderStyle.SINGLE, size: 12, color: "8F1B38", space: 12 },
  };

  const paragraphs: InstanceType<typeof Paragraph>[] = [];
  let orderedInstance = 0;

  const emit = (blocks: Block[], depth: number, quoted: boolean) => {
    for (const block of blocks) {
      switch (block.type) {
        case "heading":
          paragraphs.push(
            new Paragraph({
              heading: [HeadingLevel.HEADING_1, HeadingLevel.HEADING_2, HeadingLevel.HEADING_3][block.level - 1],
              children: runs(block.inlines),
            }),
          );
          break;
        case "paragraph":
          paragraphs.push(
            new Paragraph({
              children: runs(block.inlines),
              indent: quoted ? { left: 360 } : undefined,
              border: quoted ? accentBorder : undefined,
              spacing: { after: 160 },
            }),
          );
          break;
        case "list": {
          const instance = orderedInstance++;
          for (const item of block.items) {
            const prefix = block.task ? [new TextRun({ text: item.checked ? "☑ " : "☐ " })] : [];
            paragraphs.push(
              new Paragraph({
                children: [...prefix, ...runs(item.inlines)],
                ...(block.ordered
                  ? { numbering: { reference: "ordered", level: Math.min(depth, 2), instance } }
                  : block.task
                    ? { indent: { left: 360 * (depth + 1) } }
                    : { bullet: { level: Math.min(depth, 2) } }),
              }),
            );
            emit(item.children, depth + 1, quoted);
          }
          break;
        }
        case "verse":
          paragraphs.push(
            new Paragraph({
              children: [new TextRun({ text: block.label, bold: true, color: "8F1B38", size: 20 })],
              indent: { left: 360 },
              border: accentBorder,
              shading: { type: ShadingType.CLEAR, fill: "F9EEF1", color: "auto" },
              spacing: { before: 120 },
            }),
            new Paragraph({
              children: runs(block.inlines, { italics: true, color: "1A1915" }),
              indent: { left: 360 },
              border: accentBorder,
              shading: { type: ShadingType.CLEAR, fill: "F9EEF1", color: "auto" },
              spacing: { after: 200 },
            }),
          );
          break;
        case "blockquote":
          emit(block.blocks, depth, true);
          break;
        case "callout":
          paragraphs.push(
            new Paragraph({
              children: [new TextRun({ text: `${CALLOUT_LABELS[block.tone] ?? "Note"}`, bold: true, color: "1A1915" })],
              shading: { type: ShadingType.CLEAR, fill: "F1EFE9", color: "auto" },
              spacing: { before: 120 },
            }),
          );
          for (const inner of block.blocks) {
            if (inner.type === "paragraph") {
              paragraphs.push(
                new Paragraph({
                  children: runs(inner.inlines),
                  shading: { type: ShadingType.CLEAR, fill: "F1EFE9", color: "auto" },
                  spacing: { after: 120 },
                }),
              );
            } else {
              emit([inner], depth, quoted);
            }
          }
          break;
        case "code":
          for (const line of block.text.split("\n")) {
            paragraphs.push(new Paragraph({ children: [new TextRun({ text: line, font: "Consolas", size: 20 })] }));
          }
          break;
        case "rule":
          paragraphs.push(
            new Paragraph({
              children: [],
              border: { bottom: { style: BorderStyle.SINGLE, size: 6, color: "E0DCD2", space: 1 } },
              spacing: { after: 200 },
            }),
          );
          break;
      }
    }
  };

  emit(parseNote(note.content), 0, false);

  const document = new Document({
    creator: "Scholia",
    title: note.title,
    styles: {
      default: { document: { run: { font: "Georgia", size: 24 }, paragraph: { spacing: { line: 320 } } } },
    },
    numbering: {
      config: [
        {
          reference: "ordered",
          levels: [0, 1, 2].map((level) => ({
            level,
            format: [LevelFormat.DECIMAL, LevelFormat.LOWER_LETTER, LevelFormat.LOWER_ROMAN][level],
            text: `%${level + 1}.`,
            alignment: AlignmentType.START,
            style: { paragraph: { indent: { left: 720 * (level + 1), hanging: 360 } } },
          })),
        },
      ],
    },
    sections: [
      {
        children: [
          new Paragraph({ heading: HeadingLevel.TITLE, children: [new TextRun({ text: note.title || "Untitled Note" })] }),
          ...(note.byline
            ? [new Paragraph({ children: [new TextRun({ text: note.byline, italics: true, color: "686358" })], spacing: { after: 240 } })]
            : []),
          ...paragraphs,
        ],
      },
    ],
  });

  return Packer.toBlob(document);
}

/* -------------------------------------------------------------------------- */
/* Print and PDF                                                              */
/* -------------------------------------------------------------------------- */

const PRINT_STYLES = `
  @page { margin: 2cm; }
  body { font-family: Georgia, "Times New Roman", serif; color: #1a1915; font-size: 12pt; line-height: 1.6; }
  h1.doc-title { font-size: 22pt; margin: 0 0 4pt; }
  .byline { color: #7e7468; font-style: italic; margin: 0 0 18pt; }
  h1, h2, h3 { break-after: avoid; line-height: 1.25; }
  h1 { font-size: 18pt; } h2 { font-size: 15pt; margin-top: 18pt; } h3 { font-size: 13pt; }
  p { margin: 0 0 8pt; }
  blockquote.verse-quote { margin: 10pt 0; padding: 8pt 12pt; border-left: 2pt solid #8f1b38; background: #f9eef1; break-inside: avoid; }
  .verse-quote-reference { display: block; font-family: Arial, sans-serif; font-size: 9pt; font-weight: bold; color: #8f1b38; margin-bottom: 3pt; }
  .verse-quote-text { font-style: italic; }
  sup { font-size: 7pt; color: #8f1b38; margin-right: 2pt; }
  blockquote:not(.verse-quote) { border-left: 2pt solid #d9cfd2; margin: 8pt 0; padding-left: 10pt; color: #4c4136; }
  [data-callout] { display: flex; gap: 8pt; padding: 8pt 12pt; border-radius: 6pt; background: #fbf3f5; margin: 8pt 0; break-inside: avoid; }
  .callout-icon { color: #1a1915; }
  mark { background: #fbeeb0; }
  ul[data-type="taskList"] { list-style: none; padding-left: 0; }
  ul[data-type="taskList"] li { display: flex; gap: 6pt; }
  hr { border: 0; border-top: 1px solid #d9cfd2; margin: 14pt 0; }
  pre { font-family: Consolas, monospace; font-size: 10pt; background: #f6f2f3; padding: 8pt; white-space: pre-wrap; }
  a { color: #1a1915; }
  .footer { margin-top: 24pt; font-family: Arial, sans-serif; font-size: 8pt; color: #9d9285; }
`;

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (char) => `&#${char.charCodeAt(0)};`);
}

/** A standalone HTML document of the note, for print or download. */
export function toHtmlDocument(note: ExportableNote, footer?: string): string {
  const doc = new DOMParser().parseFromString(`<body>${normalizeNoteHtml(note.content)}</body>`, "text/html");
  // Print is read-only: nothing executable or editable survives.
  doc.body.querySelectorAll("script, style, iframe, object, embed, input").forEach((node) => node.remove());
  doc.body.querySelectorAll("*").forEach((node) => {
    for (const attribute of Array.from(node.attributes)) {
      if (/^on/i.test(attribute.name) || attribute.name === "contenteditable") node.removeAttribute(attribute.name);
    }
  });

  return `<!doctype html><html><head><meta charset="utf-8"><title>${escapeHtml(note.title || "Note")}</title><style>${PRINT_STYLES}</style></head><body>
<h1 class="doc-title">${escapeHtml(note.title || "Untitled Note")}</h1>
${note.byline ? `<p class="byline">${escapeHtml(note.byline)}</p>` : ""}
${doc.body.innerHTML}
${footer ? `<p class="footer">${escapeHtml(footer)}</p>` : ""}
</body></html>`;
}

/**
 * Prints through a hidden frame, so no pop-up is needed and the app itself is
 * not reflowed. The browser's print dialog offers "Save as PDF".
 */
export function printNote(note: ExportableNote, footer?: string): void {
  const frame = document.createElement("iframe");
  frame.setAttribute("aria-hidden", "true");
  frame.style.position = "fixed";
  frame.style.right = "0";
  frame.style.bottom = "0";
  frame.style.width = "0";
  frame.style.height = "0";
  frame.style.border = "0";
  document.body.appendChild(frame);

  const win = frame.contentWindow;
  const frameDoc = frame.contentDocument;
  if (!win || !frameDoc) {
    frame.remove();
    return;
  }

  frameDoc.open();
  frameDoc.write(toHtmlDocument(note, footer));
  frameDoc.close();

  const cleanup = () => window.setTimeout(() => frame.remove(), 500);
  win.addEventListener("afterprint", cleanup, { once: true });
  window.setTimeout(() => {
    win.focus();
    win.print();
    // Safari does not fire afterprint from a frame.
    window.setTimeout(() => frame.isConnected && frame.remove(), 60_000);
  }, 50);
}

/* -------------------------------------------------------------------------- */
/* Files                                                                      */
/* -------------------------------------------------------------------------- */

export function fileNameFor(title: string, extension: string): string {
  const base =
    (title || "note")
      .normalize("NFKD")
      .replace(/[̀-ͯ]/g, "")
      .replace(/[^a-zA-Z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .toLowerCase()
      .slice(0, 60) || "note";
  return `${base}.${extension}`;
}

export function downloadBlob(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function downloadText(text: string, fileName: string, type: string): void {
  downloadBlob(new Blob([text], { type: `${type};charset=utf-8` }), fileName);
}
