import type { Metadata } from "next";
import Link from "next/link";
import { LegalCallout, LegalPage, LegalSection } from "@/components/legal/legal-page";
import { LEGAL_CONTACT_EMAIL } from "@/lib/legal";
import { LICENSES, SOURCE_GROUPS, type SourceEntry } from "@/lib/sources";

export const metadata: Metadata = {
  title: "Sources & licenses - Scholia Notes",
  description:
    "The open datasets Scholia is built on, who made them, the licences they carry, and what those licences let you do.",
};

export default function CreditsPage() {
  return (
    <LegalPage
      eyebrow="Credits"
      title="Sources & licenses"
      summary={
        <>
          Scholia is free because other people gave their work away first. Every dataset below was
          published under an open licence by scholars, volunteers and societies who wanted Bible
          study to be available to anyone. This page names them, links to them, and states the terms
          their work arrives under.
        </>
      }
    >
      <LegalSection id="why-free" title="Why the app is free">
        <p>
          Scholia costs nothing to use and carries no adverts, no paid tier and no data sales. That
          is a deliberate choice, not a launch promotion. Building software is expensive; the way to
          make a study tool that stays free is to build it on data that is already open, and to
          credit the people who opened it.
        </p>
        <p>
          Nothing here is original scholarship. Scholia arranges other people&apos;s work - a
          translation, tagged Hebrew and Greek texts, lexicons, cross references, geography, and a
          knowledge graph of people and events - so those layers can be read against a single verse.
          The value is in their work. This page exists so the credit lands where it belongs.
        </p>
      </LegalSection>

      {SOURCE_GROUPS.map((group) => (
        <LegalSection key={group.id} id={group.id} title={group.title}>
          <p>{group.blurb}</p>
          <div className="mt-4 space-y-3">
            {group.entries.map((entry) => (
              <SourceCard key={entry.id} entry={entry} />
            ))}
          </div>
        </LegalSection>
      ))}

      <LegalSection id="licenses" title="What the licences mean">
        <p>
          Four kinds of terms cover everything above. In plain English, and without pretending this
          is legal advice:
        </p>
        <dl className="mt-4 space-y-4">
          {Object.entries(LICENSES).map(([id, license]) => (
            <div key={id} className="rounded-2xl border border-black/8 bg-white px-4 py-3.5">
              <dt className="text-sm font-semibold text-[#1d1813]">
                {license.href ? (
                  <a
                    href={license.href}
                    target="_blank"
                    rel="noreferrer noopener"
                    className="text-[#b06b36] underline underline-offset-2 transition hover:text-[#db6700]"
                  >
                    {license.label}
                  </a>
                ) : (
                  license.label
                )}
              </dt>
              <dd className="mt-1.5 text-sm leading-6 text-[#5f564b]">{license.blurb}</dd>
            </div>
          ))}
        </dl>
      </LegalSection>

      <LegalSection id="sharealike" title="ShareAlike, and what it means here">
        <p>
          Two things in Scholia are published under{" "}
          <a
            href="https://creativecommons.org/licenses/by-sa/4.0/"
            target="_blank"
            rel="noreferrer noopener"
          >
            CC BY-SA 4.0
          </a>
          : the Theographic dataset - the people, events and timeline behind the History, People and
          Events tabs - and the Wikipedia articles quoted in the History tab. ShareAlike means an
          adaptation has to be offered back under the same licence. Scholia reshapes the Theographic
          data to link people and events to verses, so the parts of Scholia&apos;s database derived
          from it are themselves available under CC BY-SA 4.0. The Wikipedia extracts are quoted
          rather than adapted, and each one is attributed and linked back to the article and
          revision it came from where it appears.
        </p>
        <p>
          If you want those derived files, write to{" "}
          <a href={`mailto:${LEGAL_CONTACT_EMAIL}`}>{LEGAL_CONTACT_EMAIL}</a> and they will be sent
          to you. The ShareAlike condition attaches to that data, not to the rest of the app: the
          public-domain text and the CC BY datasets carry no such requirement, and using Scholia as
          a reader puts no obligation on you at all.
        </p>
      </LegalSection>

      <LegalSection id="getting-the-data" title="If you want the data yourself">
        <p>
          Please take it from the people who made it rather than from Scholia. STEP Bible
          specifically asks that others be referred to{" "}
          <a href="https://github.com/STEPBible" target="_blank" rel="noreferrer noopener">
            github.com/STEPBible
          </a>{" "}
          as the source rather than redistributing their files, so that corrections reach everyone
          from a single place. The same courtesy applies to the others: each entry above links to
          its publisher.
        </p>
        <p>
          Corrections to the underlying data belong with its publisher too - STEP Bible asks for
          proposed corrections by email so they can be verified. If something is wrong in how
          Scholia <em>presents</em> that data, that one is on us: tell us at{" "}
          <a href={`mailto:${LEGAL_CONTACT_EMAIL}`}>{LEGAL_CONTACT_EMAIL}</a>.
        </p>
      </LegalSection>

      <LegalSection id="accuracy" title="A word on accuracy">
        <p>
          Open data is not infallible data. Place identifications are contested, dates in the
          timeline follow one chronology among several, cross references reflect readers&apos; votes,
          and Easton&apos;s dictionary is over a century old. Scholia shows these layers to help you
          study a passage, not to settle it. Where a claim matters, follow it back to the source.
        </p>
      </LegalSection>

      <LegalCallout>
        Scholia is not affiliated with, endorsed by, or sponsored by any of the projects named on
        this page. They published open data; this is one of the things built with it.
      </LegalCallout>

      <p className="text-sm text-[#6f6458]">
        See also our <Link href="/privacy">Privacy Policy</Link> and{" "}
        <Link href="/terms">Terms of Use</Link>.
      </p>
    </LegalPage>
  );
}

function SourceCard({ entry }: { entry: SourceEntry }) {
  const license = LICENSES[entry.license];

  return (
    <article className="rounded-2xl border border-black/8 bg-white px-4 py-3.5">
      <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
        <h3 className="text-sm font-semibold text-[#1d1813]">{entry.name}</h3>
        <span className="shrink-0 rounded-full border border-[#e8d7c6] bg-[#fff8f1] px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-[0.08em] text-[#a95f24]">
          {license.label}
        </span>
      </div>

      <p className="mt-1.5 text-sm text-[#5f564b]">
        By{" "}
        <a
          href={entry.stewardHref}
          target="_blank"
          rel="noreferrer noopener"
          className="font-medium text-[#b06b36] underline underline-offset-2 transition hover:text-[#db6700]"
        >
          {entry.steward}
        </a>
      </p>

      <p className="mt-2 text-sm leading-6 text-[#5f564b]">
        <span className="font-semibold text-[#3c332a]">Used for:</span> {entry.usedFor}
      </p>

      {entry.note ? (
        <p className="mt-2 text-sm leading-6 text-[#7d7367]">{entry.note}</p>
      ) : null}
    </article>
  );
}
