import type { Metadata } from "next";
import Link from "next/link";
import { Badge, ScholiaMark, Wordmark } from "@/components/auth/auth-ui";
import { HeaderActions, LandingCta } from "@/components/landing/landing-cta";

export const metadata: Metadata = {
  title: "Scholia - write sermons and Bible studies with Scripture beside you",
  description:
    "A free writing tool for preachers and Bible students: verses inline as you write, Hebrew and Greek word study, templates, real-time collaboration, Word/PDF export and public pages.",
  openGraph: {
    title: "Scholia - Scripture beside every word you write",
    description:
      "Write sermons and Bible studies with verses inline, original-language study, collaboration, export and publishing. Free.",
    type: "website",
  },
};

const NAV = [
  { href: "#features", label: "Features" },
  { href: "#how", label: "How it works" },
  { href: "#faq", label: "Questions" },
];

const TRANSLATIONS = ["Berean Standard", "King James", "World English", "American Standard", "Louis Segond"];

const STEPS = [
  ["Study the passage", "Open the chapter, tap a verse, and read the Greek or Hebrew, the people and the places."],
  ["Draft from a template", "Manuscript, outline, inductive study or small-group guide. Quote verses as you go."],
  ["Preach from it", "Large type, dark or light, auto-scroll, and a screen that stays awake."],
  ["Share it", "Export to Word or PDF, or publish a page and send the link on WhatsApp."],
];

const AUDIENCES = [
  [
    "Preachers and teachers",
    "Draft from a sermon template, gather passages from the reader, check the words in the original, then preach from your phone or print a clean manuscript.",
  ],
  [
    "Bible students",
    "Inductive, topical and devotional studies with the text in front of you. What you learn stays linked to the verse it came from.",
  ],
  [
    "Small-group leaders",
    "Build a discussion guide in minutes, write it with your co-leaders, and send the finished page to the group.",
  ],
];

const FAQ = [
  [
    "Is it free?",
    "Yes. Scholia is built on open data, and writing, studying, sharing, exporting and publishing are all free.",
  ],
  [
    "Which translations are included?",
    "The Berean Standard Bible, King James Version, World English Bible, American Standard Version and the French Louis Segond (1910). All are public domain, so you can quote and publish them freely. Modern copyrighted versions such as the NIV and ESV limit how much can be quoted and published, which is why they are not built in.",
  ],
  [
    "Is my writing private?",
    "Notes are private to your account until you share them with someone or publish them. Publishing gives one note a public page, and you can unpublish at any time.",
  ],
  [
    "Does it work on my phone?",
    "Yes, in any browser. Preach mode keeps the screen awake and keeps showing your note if the connection drops.",
  ],
  [
    "Does it write sermons for me?",
    "No. Scholia puts the text and sourced study material beside you, and leaves the thinking, praying and writing to you.",
  ],
];

export default function LandingPage() {
  return (
    <main className="w-full bg-paper text-ink">
      <header className="mx-auto flex h-20 w-full max-w-6xl items-center justify-between px-5 sm:px-8">
        <Wordmark />
        <nav aria-label="Sections" className="hidden items-center gap-8 text-sm text-ink-2 md:flex">
          {NAV.map((item) => (
            <a key={item.href} href={item.href} className="transition hover:text-ink">
              {item.label}
            </a>
          ))}
        </nav>
        <HeaderActions />
      </header>

      {/* Hero ------------------------------------------------------------ */}
      <section className="mx-auto w-full max-w-6xl px-5 pt-14 text-center sm:px-8 lg:pt-24">
        <Badge>For sermons and Bible study</Badge>
        <h1 className="mx-auto mt-7 max-w-4xl text-[2.75rem] font-semibold leading-[1.02] tracking-[-0.045em] text-balance sm:text-6xl lg:text-[5.25rem]">
          Write with <span className="hl">Scripture</span> beside every word.
        </h1>
        <p className="mx-auto mt-6 max-w-xl text-lg leading-8 text-ink-2">
          A writing desk for preachers and Bible students. Verses sit inline as you write, the Hebrew and Greek are one
          tap away, and the finished work goes to the pulpit, to Word, or to a page anyone can read.
        </p>
        <div className="mt-9 flex justify-center">
          <LandingCta secondary="how" />
        </div>
        <p className="mt-4 text-sm text-ink-3">Free. Works on a laptop, tablet or phone.</p>
      </section>

      <section className="mx-auto w-full max-w-6xl px-5 pt-24 sm:px-8 lg:pt-28" aria-label="What Scholia looks like">
        <div className="relative">
          <MarginNote className="absolute -top-20 left-14 hidden rotate-[-3deg] md:flex" arrow="left">
            every note, sorted by passage
          </MarginNote>
          <MarginNote className="absolute -top-20 right-16 hidden rotate-[2deg] lg:flex" arrow="right">
            tap a verse, the Greek is right here
          </MarginNote>
          <div className="rounded-4xl bg-sunken p-2 sm:p-4">
            <StudioShot />
          </div>
        </div>
      </section>

      {/* Translations ------------------------------------------------------ */}
      <section className="mx-auto w-full max-w-6xl px-5 py-14 sm:px-8">
        <div className="flex flex-col gap-4 border-y border-line py-6 md:flex-row md:items-center md:justify-between">
          <p className="shrink-0 text-sm text-ink-3">Quote and publish freely from</p>
          <ul className="flex flex-wrap gap-x-7 gap-y-2 text-[15px] font-medium text-ink-2">
            {TRANSLATIONS.map((name) => (
              <li key={name}>{name}</li>
            ))}
          </ul>
        </div>
      </section>

      {/* Features ---------------------------------------------------------- */}
      <section id="features" className="mx-auto w-full max-w-6xl scroll-mt-8 px-5 py-16 sm:px-8 lg:py-24">
        <div className="grid gap-6 lg:grid-cols-[1.3fr_1fr] lg:items-end">
          <div>
            <Badge>What it does</Badge>
            <h2 className="mt-5 text-4xl font-semibold leading-[1.05] tracking-[-0.035em] text-balance sm:text-5xl">
              Everything between the open Bible and the pulpit.
            </h2>
          </div>
          <p className="max-w-md text-[17px] leading-7 text-ink-2 lg:justify-self-end">
            The study tools and the writing live on one page, so nothing gets copied, pasted, reformatted or lost on
            the way to Sunday.
          </p>
        </div>

        <div className="mt-12 grid gap-3 md:grid-cols-12">
          <Feature
            className="bg-sunken md:col-span-7"
            title="Verses inline, as you write"
            body="Type a reference and insert the passage as a quote, in the translation you preach from."
          >
            <div className="mt-6 rounded-2xl bg-surface p-5">
              <p className="text-[15px] leading-7 text-ink-2">
                Fruit is not the goal, it is the result. As Jesus says in <span className="hl">John 15:5</span>
                <span className="ml-0.5 inline-block h-4 w-0.5 translate-y-0.5 bg-ink" />
              </p>
              <Quote label="John 15:5" className="mt-3">
                I am the vine and you are the branches. The one who remains in Me, and I in him, will bear much fruit.
              </Quote>
            </div>
          </Feature>

          <Feature
            className="bg-ink text-paper md:col-span-5"
            title="Hebrew and Greek in one tap"
            body="Every word with its lexicon entry, grammar and meaning. No library to buy."
            dark
          >
            <div className="mt-6 rounded-2xl bg-white/[0.06] p-5">
              <p className="font-serif text-lg leading-8 text-[#d7d3c8]">
                The one who <span className="rounded bg-rubric-tint px-1 text-ink">remains</span> in Me…
              </p>
              <div className="mt-4 border-t border-white/10 pt-4">
                <p className="flex items-baseline gap-2">
                  <span className="font-serif text-3xl">μένων</span>
                  <span className="text-xs text-[#a8a397]">menōn · G3306</span>
                </p>
                <p className="mt-1 text-sm text-[#d7d3c8]">to remain, to abide, to stay</p>
              </div>
            </div>
          </Feature>

          <Feature
            className="bg-rubric text-paper md:col-span-4"
            dark
            title="Preach from it"
            body="Big type, dark or light, auto-scroll. The screen stays awake."
          >
            <div className="mt-6 rounded-2xl bg-ink p-5 text-paper">
              <div className="flex items-center justify-between text-xs text-[#a8a397]">
                <span>A− A+</span>
                <span className="font-mono">18:05</span>
              </div>
              <p className="mt-3 text-xl font-semibold leading-snug tracking-tight">3. Apart from Me you can do nothing</p>
            </div>
          </Feature>

          <Feature
            className="bg-sunken md:col-span-4"
            title="Find anything"
            body="Folders for every series, tags, search, and every note listed by passage."
          >
            <div className="mt-6 space-y-3 rounded-2xl bg-surface p-4 text-sm">
              {PASSAGE_GROUPS.slice(0, 2).map(([passage, notes]) => (
                <div key={passage}>
                  <p className="px-2 text-xs text-ink-3">{passage}</p>
                  {notes.map((note) => (
                    <p
                      key={note}
                      className={`mt-1 rounded-lg px-2 py-1.5 ${note === "Remain in Me" ? "bg-rubric-soft font-medium" : ""}`}
                    >
                      {note}
                    </p>
                  ))}
                </div>
              ))}
            </div>
          </Feature>

          <Feature
            className="border border-line bg-surface md:col-span-4"
            title="Write together"
            body="Share with your team, edit at the same time, comment on any paragraph."
          >
            <div className="mt-6 rounded-2xl bg-paper p-4 text-sm leading-6">
              <div className="flex items-center gap-2">
                <span className="flex h-6 w-6 items-center justify-center rounded-full bg-rubric text-[11px] font-semibold text-paper">G</span>
                <span className="font-medium">Grace</span>
                <span className="text-xs text-ink-3">2 min ago</span>
              </div>
              <p className="mt-2 text-ink-2">Could we read verses 1–8 aloud before discussing?</p>
            </div>
          </Feature>

          <Feature
            className="bg-sunken md:col-span-12"
            title="Export and publish"
            body="Word, PDF and Markdown keep every quote intact. Or publish a page anyone can read, no account needed."
            wide
          >
            <div className="flex flex-wrap gap-2 md:justify-end">
              {["Word", "PDF", "Markdown", "Copy for WhatsApp", "Public page"].map((item, itemIndex) => (
                <span
                  key={item}
                  className={`rounded-full px-4 py-2 text-sm font-medium ${
                    itemIndex === 4 ? "bg-rubric text-paper" : "border border-line-strong bg-surface"
                  }`}
                >
                  {item}
                </span>
              ))}
            </div>
          </Feature>
        </div>
      </section>

      {/* Statement --------------------------------------------------------- */}
      <section className="mx-auto w-full max-w-4xl px-5 py-20 text-center sm:px-8 lg:py-28">
        <p className="text-3xl font-semibold leading-[1.2] tracking-[-0.03em] text-balance sm:text-[2.75rem]">
          Most preparation happens in four apps: a Bible, a word processor, a notebook and a group chat.{" "}
          <span className="hl">Scholia is one page.</span>
        </p>
      </section>

      {/* How it works ------------------------------------------------------ */}
      <section id="how" className="scroll-mt-8 px-3 sm:px-5">
        <div className="mx-auto grid w-full max-w-6xl gap-12 rounded-4xl bg-ink px-6 py-14 text-paper sm:px-12 lg:grid-cols-2 lg:gap-16 lg:px-16 lg:py-20">
          <div>
            <Badge tone="dark">How it works</Badge>
            <h2 className="mt-5 text-4xl font-semibold leading-[1.05] tracking-[-0.035em] text-balance sm:text-5xl">
              From study to Sunday in four steps.
            </h2>
            <ol className="mt-10 space-y-8 border-l border-white/15 pl-8">
              {STEPS.map(([title, body], stepIndex) => (
                <li key={title} className="relative">
                  <span
                    aria-hidden="true"
                    className={`absolute -left-[2.4rem] top-1 h-3 w-3 rounded-full ring-4 ring-ink ${
                      stepIndex === 0 ? "bg-rubric-light" : "bg-[#6d6a61]"
                    }`}
                  />
                  <p className="font-mono text-xs text-[#a8a397]">0{stepIndex + 1}</p>
                  <h3 className="mt-1 text-lg font-semibold tracking-tight">{title}</h3>
                  <p className="mt-1 max-w-sm text-[15px] leading-6 text-[#c9c5b9]">{body}</p>
                </li>
              ))}
            </ol>
          </div>
          <div className="flex items-center justify-center">
            <PublishedShot />
          </div>
        </div>
      </section>

      {/* Audiences --------------------------------------------------------- */}
      <section className="mx-auto w-full max-w-6xl px-5 py-20 sm:px-8 lg:py-28">
        <h2 className="max-w-2xl text-4xl font-semibold leading-[1.05] tracking-[-0.035em] text-balance sm:text-5xl">
          Made for people who open the Bible for others.
        </h2>
        <div className="mt-14 grid gap-10 md:grid-cols-3">
          {AUDIENCES.map(([title, body], audienceIndex) => (
            <div key={title}>
              <p className="border-b border-ink pb-3 font-mono text-xs text-ink-3">0{audienceIndex + 1}</p>
              <h3 className="mt-5 text-xl font-semibold tracking-tight">{title}</h3>
              <p className="mt-2 text-[15px] leading-7 text-ink-2">{body}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Questions --------------------------------------------------------- */}
      <section
        id="faq"
        className="mx-auto grid w-full max-w-6xl scroll-mt-8 gap-10 px-5 pb-20 sm:px-8 lg:grid-cols-[1fr_1.6fr] lg:pb-28"
      >
        <div>
          <Badge>Questions</Badge>
          <h2 className="mt-5 text-4xl font-semibold leading-[1.05] tracking-[-0.035em]">Before you start</h2>
          <p className="mt-4 max-w-xs text-[15px] leading-6 text-ink-2">
            Where the text and study data come from, and what you may do with them, is on the{" "}
            <Link
              href="/credits"
              className="font-medium text-ink underline decoration-line-strong underline-offset-4 hover:decoration-ink"
            >
              sources page
            </Link>
            .
          </p>
        </div>
        <div className="border-t border-line">
          {FAQ.map(([question, answer], faqIndex) => (
            <details key={question} className="group border-b border-line">
              <summary className="flex cursor-pointer list-none items-center gap-5 py-5 [&::-webkit-details-marker]:hidden">
                <span className="font-mono text-xs text-ink-3">0{faqIndex + 1}</span>
                <span className="flex-1 text-[17px] font-medium">{question}</span>
                <span
                  aria-hidden="true"
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-line-strong transition group-open:rotate-45 group-open:border-ink group-open:bg-ink group-open:text-paper"
                >
                  <svg viewBox="0 0 12 12" className="h-3 w-3">
                    <path d="M6 1v10M1 6h10" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
                  </svg>
                </span>
              </summary>
              <p className="-mt-1 max-w-xl pb-6 pl-10 text-[15px] leading-7 text-ink-2">{answer}</p>
            </details>
          ))}
        </div>
      </section>

      {/* Closing ----------------------------------------------------------- */}
      <section className="px-3 sm:px-5">
        <div className="relative mx-auto w-full max-w-6xl overflow-hidden rounded-4xl bg-rubric px-6 py-16 text-paper sm:px-12 lg:px-16 lg:py-20">
          <h2 className="max-w-2xl text-4xl font-semibold leading-[1.05] tracking-[-0.035em] text-balance sm:text-[3.5rem]">
            Start your next sermon here.
          </h2>
          <p className="mt-4 max-w-md text-[17px] leading-7 text-paper/80">
            A welcome note shows you around in two minutes. Your first template is one click away.
          </p>
          <div className="mt-9">
            <LandingCta secondary="none" tone="dark" />
          </div>
          <ScholiaMark className="pointer-events-none absolute -bottom-16 -right-10 hidden h-72 w-72 opacity-[0.12] md:block" />
        </div>
      </section>

      <footer className="mx-auto grid w-full max-w-6xl gap-10 px-5 py-16 sm:px-8 md:grid-cols-[1.5fr_1fr_1fr_1fr]">
        <div>
          <Wordmark />
          <p className="mt-3 max-w-xs text-sm leading-6 text-ink-3">
            A free place to write sermons and Bible studies, with Scripture beside every word.
          </p>
        </div>
        <FooterColumn
          title="Product"
          links={[
            ["/sign-up", "Start writing"],
            ["/sign-in", "Sign in"],
            ["#features", "Features"],
          ]}
        />
        <FooterColumn
          title="Learn"
          links={[
            ["#how", "How it works"],
            ["#faq", "Questions"],
            ["/credits", "Sources and licenses"],
          ]}
        />
        <FooterColumn
          title="Legal"
          links={[
            ["/privacy", "Privacy"],
            ["/terms", "Terms"],
          ]}
        />
      </footer>
    </main>
  );
}

/* -------------------------------------------------------------------------- */

const PASSAGE_GROUPS: [string, string[]][] = [
  ["John 15", ["Remain in Me", "Thursday group: the vine"]],
  ["Romans 8", ["All things for good"]],
  ["Psalm 23", ["The Lord is my shepherd"]],
];

function Feature({
  title,
  body,
  className,
  children,
  dark = false,
  wide = false,
}: {
  title: string;
  body: string;
  className: string;
  children: React.ReactNode;
  dark?: boolean;
  wide?: boolean;
}) {
  return (
    <article
      className={`flex flex-col rounded-3xl p-6 sm:p-8 ${
        wide ? "gap-6 md:flex-row md:items-center md:justify-between" : ""
      } ${className}`}
    >
      <div className={wide ? "max-w-md" : ""}>
        <h3 className="text-xl font-semibold tracking-tight">{title}</h3>
        <p className={`mt-2 max-w-sm text-[15px] leading-6 ${dark ? "text-paper/80" : "text-ink-2"}`}>{body}</p>
      </div>
      <div className={wide ? "" : "mt-auto"}>{children}</div>
    </article>
  );
}

function Quote({ label, children, className = "" }: { label: string; children: React.ReactNode; className?: string }) {
  return (
    <div className={`rounded-r-xl border-l-2 border-rubric bg-rubric-soft px-4 py-3 ${className}`}>
      <p className="text-xs font-semibold text-rubric">{label}</p>
      <p className="mt-1 font-serif text-[16px] leading-7 text-ink">{children}</p>
    </div>
  );
}

function FooterColumn({ title, links }: { title: string; links: [string, string][] }) {
  return (
    <div>
      <p className="text-sm font-medium">{title}</p>
      <ul className="mt-3 space-y-2 text-sm text-ink-3">
        {links.map(([href, label]) => (
          <li key={href}>
            {href.startsWith("#") ? (
              <a href={href} className="transition hover:text-ink">
                {label}
              </a>
            ) : (
              <Link href={href} className="transition hover:text-ink">
                {label}
              </Link>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}

/** A handwritten note in the margin, with a pen stroke down towards what it is about. */
function MarginNote({ children, className, arrow }: { children: React.ReactNode; className: string; arrow: "left" | "right" }) {
  return (
    <div aria-hidden="true" className={`z-10 flex flex-col ${arrow === "right" ? "items-end" : "items-start"} ${className}`}>
      <p className="whitespace-nowrap font-hand text-[23px] leading-6 text-ink-2">{children}</p>
      <svg
        viewBox="0 0 40 44"
        className={`mt-1 h-10 w-9 text-ink-2 ${arrow === "right" ? "mr-10 -scale-x-100" : "ml-10"}`}
      >
        <path d="M30 3C14 7 7 18 9 38" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
        <path d="M3 31l6 8 6-7" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </div>
  );
}

/** A still of the studio: notes by passage, the note, and the study panel. */
function StudioShot() {
  return (
    <div aria-hidden="true" className="overflow-hidden rounded-3xl border border-line bg-surface text-left">
      <div className="flex h-11 items-center gap-1.5 border-b border-line px-4">
        <span className="h-2.5 w-2.5 rounded-full bg-line-strong" />
        <span className="h-2.5 w-2.5 rounded-full bg-line-strong" />
        <span className="h-2.5 w-2.5 rounded-full bg-line-strong" />
      </div>
      <div className="grid md:grid-cols-[13rem_1fr] lg:grid-cols-[13rem_1fr_18rem]">
        {/* Sidebar */}
        <div className="hidden border-r border-line bg-paper p-3 text-sm md:block">
          <div className="rounded-lg border border-line bg-surface px-3 py-1.5 text-ink-3">Search notes</div>
          <div className="mt-3 flex gap-1 rounded-full bg-sunken p-0.5 text-xs">
            <span className="flex-1 rounded-full py-1 text-center text-ink-2">Notes</span>
            <span className="flex-1 rounded-full bg-surface py-1 text-center font-medium">By passage</span>
          </div>
          {PASSAGE_GROUPS.map(([passage, notes]) => (
            <div key={passage} className="mt-4">
              <p className="px-2 text-xs text-ink-3">{passage}</p>
              {notes.map((note) => (
                <p
                  key={note}
                  className={`mt-1 truncate rounded-lg px-2 py-1.5 ${note === "Remain in Me" ? "bg-rubric-soft font-medium text-ink" : "text-ink-2"}`}
                >
                  {note}
                </p>
              ))}
            </div>
          ))}
        </div>

        {/* Note */}
        <div className="px-6 py-8 sm:px-10 sm:py-10">
          <p className="text-xs text-ink-3">Sermons · John</p>
          <p className="mt-1 text-[1.75rem] font-semibold leading-tight tracking-[-0.03em]">Remain in Me</p>
          <div className="mt-2 flex gap-1.5 text-xs text-ink-2">
            <span className="rounded-full bg-sunken px-2 py-0.5">abiding</span>
            <span className="rounded-full bg-sunken px-2 py-0.5">fruit</span>
          </div>
          <p className="mt-6 text-[15px] leading-7 text-ink-2">
            Jesus does not say <em>try harder</em>. In <span className="hl">John 15:5</span> the fruit comes from staying
            connected to the vine:
          </p>
          <Quote label="John 15:5" className="mt-4">
            I am the vine and you are the branches. The one who remains in Me, and I in him, will bear much fruit. For
            apart from Me you can do nothing.
          </Quote>
          <div className="mt-4 flex gap-3 rounded-xl bg-ok-soft px-4 py-3 text-[15px] leading-6 text-ink">
            <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#cfe3cf] text-xs font-bold text-ok">
              →
            </span>
            This week: ten minutes in John 15 each morning, before the phone.
          </div>
        </div>

        {/* Study panel */}
        <div className="hidden border-l border-line bg-paper p-5 lg:block">
          <div className="flex items-center justify-between">
            <p className="text-lg font-semibold tracking-tight">John 15:5</p>
            <span className="rounded-full border border-line-strong bg-surface px-2 py-0.5 text-xs">BSB</span>
          </div>
          <div className="mt-3 flex gap-1 text-xs">
            {["Words", "People", "Places", "History"].map((tab, tabIndex) => (
              <span
                key={tab}
                className={`whitespace-nowrap rounded-full px-2.5 py-1 ${tabIndex === 0 ? "bg-ink text-paper" : "text-ink-2"}`}
              >
                {tab}
              </span>
            ))}
          </div>
          <p className="mt-4 font-serif text-[15px] leading-7 text-ink-2">
            The one who <span className="rounded bg-rubric-tint px-0.5 text-ink">remains</span> in Me, and I in him…
          </p>
          <div className="mt-4 rounded-2xl border border-line bg-surface p-4">
            <p className="flex items-baseline gap-2">
              <span className="font-serif text-2xl">μένων</span>
              <span className="text-xs text-ink-3">G3306</span>
            </p>
            <p className="mt-0.5 text-xs text-ink-3">Verb · present active participle</p>
            <p className="mt-2 text-sm">to remain, to abide, to stay</p>
            <p className="mt-3 inline-flex rounded-full bg-ok-soft px-2 py-0.5 text-[11px] font-medium text-ok">matches usage</p>
          </div>
        </div>
      </div>
    </div>
  );
}

/** A published note on a phone, with a verse opened from the prose. */
function PublishedShot() {
  return (
    <div aria-hidden="true" className="w-full max-w-[20rem]">
      <div className="rounded-[2.25rem] border-[6px] border-[#33322c] bg-paper p-5 pt-7 text-ink">
        <p className="text-xs text-ink-3">Published · Grace M.</p>
        <p className="mt-1 text-xl font-semibold leading-tight tracking-tight">Remain in Me</p>
        <p className="mt-3 text-[13px] leading-6 text-ink-2">
          This week, read{" "}
          <span className="bg-[linear-gradient(var(--rubric-tint),var(--rubric-tint))] bg-[length:100%_0.35em] bg-bottom bg-no-repeat text-ink">
            John 15:5
          </span>{" "}
          each morning and notice what you are connected to.
        </p>
        <div className="mt-3 rounded-2xl border border-line bg-surface p-3.5">
          <p className="text-[11px] font-semibold text-rubric">John 15:5</p>
          <p className="mt-1 font-serif text-[13px] leading-5">
            I am the vine and you are the branches. The one who remains in Me, and I in him, will bear much fruit.
          </p>
        </div>
        <p className="mt-3 text-[13px] leading-6 text-ink-2">Questions for the group</p>
        <div className="mt-2 space-y-1.5">
          <span className="block h-2 w-full rounded-full bg-sunken" />
          <span className="block h-2 w-4/5 rounded-full bg-sunken" />
        </div>
        <div className="mt-5 flex gap-2">
          <span className="rounded-full border border-line-strong px-3 py-1 text-[11px]">Share</span>
          <span className="rounded-full border border-line-strong px-3 py-1 text-[11px]">Print or PDF</span>
        </div>
      </div>
    </div>
  );
}
