/**
 * Starting points for a new note. Each is plain editor HTML, so a template is
 * just a note that is not blank. Template text never contains a real
 * reference: the editor links every reference it finds, and a placeholder
 * passage would show up as a verse the note is "about".
 */

export type NoteTemplate = {
  id: string;
  title: string;
  /** One line for the picker. */
  description: string;
  /** Who it is for, used to group the picker. */
  audience: "sermon" | "study" | "general";
  /** The new note's title. */
  noteTitle: string;
  content: string;
  tags?: string[];
};

function callout(tone: "note" | "insight" | "question" | "application", ...paragraphs: string[]): string {
  return `<div data-callout="${tone}"><div class="callout-body">${paragraphs.map((p) => `<p>${p}</p>`).join("")}</div></div>`;
}

const PASSAGE_PROMPT =
  "<p><em>Type the passage reference here. It links to the study panel, where “Insert quote” drops the text in below.</em></p>";

export const NOTE_TEMPLATES: NoteTemplate[] = [
  {
    id: "blank",
    title: "Blank note",
    description: "An empty page",
    audience: "general",
    noteTitle: "Untitled Note",
    content: "",
  },
  {
    id: "sermon-manuscript",
    title: "Sermon manuscript",
    description: "Text, big idea, movements, application, close",
    audience: "sermon",
    noteTitle: "Untitled sermon",
    tags: ["sermon"],
    content: [
      "<h2>Text</h2>",
      PASSAGE_PROMPT,
      "<h2>Big idea</h2>",
      callout("insight", "In one sentence: what does this passage say, and why does it matter for us?"),
      "<h2>Introduction</h2>",
      "<p>Open with the need: the question, tension or story this passage answers.</p>",
      "<h2>1. First movement</h2>",
      "<p>Explain - what the text says.</p>",
      "<p>Illustrate - make it concrete.</p>",
      "<p>Apply - what it asks of us.</p>",
      "<h2>2. Second movement</h2>",
      "<p></p>",
      "<h2>3. Third movement</h2>",
      "<p></p>",
      "<h2>Application</h2>",
      callout("application", "What should the listener believe, feel or do differently this week?"),
      "<h2>Conclusion and prayer</h2>",
      "<p></p>",
    ].join(""),
  },
  {
    id: "sermon-outline",
    title: "Sermon outline",
    description: "A one-page outline to preach from",
    audience: "sermon",
    noteTitle: "Sermon outline",
    tags: ["sermon", "outline"],
    content: [
      "<h2>Passage</h2>",
      PASSAGE_PROMPT,
      callout("insight", "Big idea: "),
      "<ol><li><p>Point one</p><ul><li><p>Supporting verse or sub-point</p></li></ul></li><li><p>Point two</p></li><li><p>Point three</p></li></ol>",
      callout("application", "Response: "),
    ].join(""),
  },
  {
    id: "inductive-study",
    title: "Inductive Bible study",
    description: "Observe, interpret, apply",
    audience: "study",
    noteTitle: "Bible study",
    tags: ["study"],
    content: [
      "<h2>Read</h2>",
      PASSAGE_PROMPT,
      "<h2>Observe</h2>",
      "<p>What does it say? Who is speaking, to whom, where and when? What words repeat?</p>",
      "<ul><li><p></p></li></ul>",
      "<h2>Interpret</h2>",
      "<p>What did it mean to its first readers? Check the Lexicon, History and Cross Refs tabs.</p>",
      "<ul><li><p></p></li></ul>",
      callout("question", "Questions to come back to: "),
      "<h2>Apply</h2>",
      callout("application", "What does this mean for me today?"),
    ].join(""),
  },
  {
    id: "small-group",
    title: "Small-group guide",
    description: "Read, discuss, apply, pray - ready to share",
    audience: "study",
    noteTitle: "Small-group guide",
    tags: ["small group"],
    content: [
      "<h2>Opening question</h2>",
      "<p>A question anyone can answer, to get people talking.</p>",
      "<h2>Read together</h2>",
      PASSAGE_PROMPT,
      "<h2>Discuss</h2>",
      "<ol><li><p>What stands out to you in this passage?</p></li><li><p>What does it show us about God?</p></li><li><p>What does it show us about ourselves?</p></li><li><p>Is there a command to obey, a promise to trust, or an example to follow?</p></li></ol>",
      "<h2>Apply</h2>",
      callout("application", "One thing each of us will do this week:"),
      "<h2>Pray</h2>",
      "<ul><li><p></p></li></ul>",
    ].join(""),
  },
  {
    id: "devotional",
    title: "Devotional",
    description: "Read, reflect, respond, pray",
    audience: "study",
    noteTitle: "Devotional",
    tags: ["devotional"],
    content: [
      "<h2>Read</h2>",
      PASSAGE_PROMPT,
      "<h2>Reflect</h2>",
      "<p></p>",
      "<h2>Respond</h2>",
      callout("application", ""),
      "<h2>Prayer</h2>",
      "<p></p>",
    ].join(""),
  },
  {
    id: "topical",
    title: "Topical study",
    description: "Gather many passages on one theme",
    audience: "study",
    noteTitle: "Topical study",
    tags: ["topical"],
    content: [
      "<h2>Theme</h2>",
      "<p>What are you studying, and why?</p>",
      "<h2>Key passages</h2>",
      "<p><em>Add one reference per line and insert each quote under it.</em></p>",
      "<p></p>",
      "<h2>What they say together</h2>",
      callout("insight", ""),
    ].join(""),
  },
];

export function findTemplate(id: string): NoteTemplate | undefined {
  return NOTE_TEMPLATES.find((template) => template.id === id);
}

/**
 * The note every new account starts with. It shows the main moves by doing
 * them, so it doubles as onboarding, and it can be deleted like any note.
 */
export const WELCOME_NOTE = {
  title: "Welcome to Scholia",
  tags: ["getting started"],
  content: [
    "<p>Scholia is a place to write sermons and Bible studies with Scripture right beside your words. This note shows how it works. Delete it whenever you like.</p>",
    "<h2>1. Type a reference</h2>",
    "<p>Write a reference such as John 1:1 anywhere in a note. It is highlighted, and clicking it opens the passage in the study panel with its Hebrew or Greek words, people, places, history and cross references.</p>",
    "<h2>2. Quote the verse</h2>",
    "<p>Press <strong>Insert quote</strong> in the study panel, or type <strong>/</strong> and choose <strong>Scripture passage</strong> to look one up. The passage lands in your note as a quote:</p>",
    '<blockquote class="verse-quote" data-label="John 1:1" data-verse-id="JHN.1.1"><span class="verse-quote-reference">John 1:1</span><span class="verse-quote-text">In the beginning was the Word, and the Word was with God, and the Word was God.</span></blockquote>',
    "<p>Pick another translation (KJV, WEB, Louis Segond...) at the top of the study panel, and your quotes use it.</p>",
    "<h2>3. Shape your notes</h2>",
    "<p>Type <strong>/</strong> for headings, lists, callouts and quotes. <strong>New note</strong> offers templates for sermons, small-group guides and inductive studies. Put notes in folders (a sermon series, a book study) and add tags, then find anything with search, or by passage.</p>",
    "<h2>4. Share, publish and preach</h2>",
    "<ul><li><p><strong>Share</strong> to write with your team or small group in real time and comment on any paragraph.</p></li><li><p><strong>Publish</strong> to give a note a public page anyone can read, no account needed. It works well in WhatsApp.</p></li><li><p><strong>Export</strong> to Word, PDF or Markdown. Your notes are always yours.</p></li><li><p><strong>Preach</strong> opens a large-type, distraction-free view for the pulpit or a phone.</p></li></ul>",
    callout("application", "Try it now: type a reference on the next line, click it, then press Insert quote."),
    "<p></p>",
  ].join(""),
};
