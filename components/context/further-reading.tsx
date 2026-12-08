"use client";

import { useState } from "react";
import type {
  NormalizedEntityArticle,
  NormalizedEntityNeighbour,
  NormalizedEntitySuggestion,
} from "@/lib/types";
import { ContextCard } from "@/components/context/context-primitives";

/**
 * Outside reading for the things a verse names, grouped by the thing.
 *
 * The grouping is the justification: these articles are here *because* the
 * verse names Melchizedek, and saying so is what keeps this a citation rather
 * than an assertion. It also costs nothing when there is nothing to group —
 * half of covered verses name a single entity, and for those this renders as
 * one card with no headers, no chevrons and no visible structure.
 *
 * Volume is handled by a single rule rather than by pagination: only a primary
 * match is quoted. A place resolves to its own article plus the sites around
 * it, so quoting everything would give a two-place verse ten extracts; as chips
 * the same verse reads as three quotations and six links.
 */
export function FurtherReading({ suggestions }: { suggestions: NormalizedEntitySuggestion[] }) {
  if (suggestions.length === 0) {
    return null;
  }

  const expanded = expansionPlan(suggestions);

  return (
    <ContextCard className="p-4">
      <p className="text-[11px] uppercase tracking-[0.2em] text-[#a58d73]">Further reading</p>

      <div className="mt-3 divide-y divide-black/6">
        {suggestions.map((suggestion, index) => (
          <EntityRow
            key={`${suggestion.kind}-${suggestion.entityId}`}
            suggestion={suggestion}
            defaultOpen={expanded[index]}
            isOnly={suggestions.length === 1}
          />
        ))}
      </div>

      <p className="mt-3 border-t border-black/6 pt-2 text-[11px] leading-4 text-[#a09488]">
        Quoted from Wikipedia, CC BY-SA 4.0. Which articles appear here was matched automatically
        from what the corpus records; the wording is the source&rsquo;s own.
      </p>
    </ContextCard>
  );
}

/**
 * Which rows start open: from the top, while the quotations stay few.
 *
 * A reader looking at one entity should not have to open it, and a reader
 * looking at seven should not have to scroll past seven extracts to see what is
 * on offer. Two quotations is where those stop conflicting.
 */
function expansionPlan(suggestions: NormalizedEntitySuggestion[]): boolean[] {
  let budget = 2;

  return suggestions.map((suggestion) => {
    const quoted = suggestion.articles.filter((article) => article.relation === "primary").length;

    if (budget - quoted < 0) {
      return false;
    }

    budget -= quoted;

    return true;
  });
}

const KIND_LABELS: Record<NormalizedEntitySuggestion["kind"], string> = {
  person: "person",
  place: "place",
  event: "event",
  group: "group",
};

function EntityRow({
  suggestion,
  defaultOpen,
  isOnly,
}: {
  suggestion: NormalizedEntitySuggestion;
  defaultOpen: boolean;
  isOnly: boolean;
}) {
  const [isOpen, setIsOpen] = useState(defaultOpen);

  const primary = suggestion.articles.find((article) => article.relation === "primary") ?? null;
  const nearby = suggestion.articles.filter((article) => article.relation !== "primary");

  const panelId = `reading-${suggestion.kind}-${suggestion.entityId}`;

  return (
    <div className={isOnly ? "" : "py-2 first:pt-0 last:pb-0"}>
      <button
        type="button"
        onClick={() => setIsOpen((current) => !current)}
        aria-expanded={isOpen}
        aria-controls={panelId}
        className="flex w-full items-baseline gap-2 text-left"
      >
        {!isOnly ? (
          <span aria-hidden="true" className="text-[10px] text-[#b7959e]">
            {isOpen ? "▼" : "▶"}
          </span>
        ) : null}

        <span className="text-sm font-semibold text-[#241d17]">{suggestion.name}</span>
        <span className="text-[11px] text-[#a09488]">{KIND_LABELS[suggestion.kind]}</span>

        {!isOpen ? (
          <span className="ml-auto truncate text-[11px] text-[#8a7f74]">
            {primary ? primary.title : `${nearby.length} nearby`}
            {primary && nearby.length > 0 ? ` · +${nearby.length}` : ""}
          </span>
        ) : null}
      </button>

      {isOpen ? (
        <div id={panelId} className={isOnly ? "mt-2" : "mt-2 pl-4"}>
          {primary ? (
            <PrimaryArticle article={primary} />
          ) : (
            <p className="text-xs leading-5 text-[#8a7f74]">
              No article matches this place by name. What follows sits on the same ground.
            </p>
          )}

          {nearby.length > 0 ? <NearbyChips articles={nearby} /> : null}

          {suggestion.neighbours.length > 0 ? (
            <NeighbourChips neighbours={suggestion.neighbours} />
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

/** The one article that is actually about the entity, and the only one quoted. */
function PrimaryArticle({ article }: { article: NormalizedEntityArticle }) {
  const [isExpanded, setIsExpanded] = useState(false);
  const isLong = article.extract.length > 240;
  const shown = isExpanded || !isLong ? article.extract : `${article.extract.slice(0, 240).trimEnd()}…`;

  return (
    <div>
      {article.description ? (
        <p className="text-xs text-[#8a7f74]">{article.description}</p>
      ) : null}

      <blockquote className="mt-1.5 border-l-2 border-[#e2d8ca] pl-2.5">
        <p className="text-xs leading-5 text-[#6f6458]">{shown}</p>
      </blockquote>

      <p className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1">
        {isLong ? (
          <button
            type="button"
            onClick={() => setIsExpanded((current) => !current)}
            className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#892a42] transition hover:text-[#8f1b38]"
          >
            {isExpanded ? "Show less" : "Read more"}
          </button>
        ) : null}

        <a
          href={article.url}
          target="_blank"
          rel="noreferrer"
          className="text-[11px] font-medium text-[#892a42] underline decoration-[#e2d8ca] underline-offset-2 transition hover:text-[#8f1b38]"
        >
          Wikipedia
        </a>

        {article.retrieved ? (
          <span className="text-[11px] text-[#a09488]">as of {formatRetrieved(article.retrieved)}</span>
        ) : null}
      </p>
    </div>
  );
}

/**
 * Articles that are near the place without being it.
 *
 * These are labelled rather than quoted, and the label says what they are. A
 * modern village 1.8km from where the corpus puts Ramah is worth offering — it
 * is often the excavation or the surviving settlement — but presenting it as
 * Ramah would be a claim nothing here can support.
 */
function NearbyChips({ articles }: { articles: NormalizedEntityArticle[] }) {
  return (
    <div className="mt-2.5">
      <p className="text-[11px] text-[#a09488]">On the same ground</p>
      <ul className="mt-1 flex flex-wrap gap-1.5">
        {articles.map((article) => (
          <li key={article.id}>
            <a
              href={article.url}
              target="_blank"
              rel="noreferrer"
              title={article.note}
              className="inline-block rounded-full bg-white px-2.5 py-1 text-[11px] font-medium text-[#764a55] transition hover:bg-[#f9eaee]"
            >
              {article.title}
            </a>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** One hop out of the primary article, for readers who want to keep going. */
function NeighbourChips({ neighbours }: { neighbours: NormalizedEntityNeighbour[] }) {
  return (
    <div className="mt-2.5">
      <p className="text-[11px] text-[#a09488]">Keep going</p>
      <ul className="mt-1 flex flex-wrap gap-1.5">
        {neighbours.map((neighbour) => (
          <li key={neighbour.targetId}>
            <NeighbourChip neighbour={neighbour} />
          </li>
        ))}
      </ul>
    </div>
  );
}

/**
 * A neighbour opens in place rather than navigating away.
 *
 * The summary is fetched from Wikipedia's REST API by the browser, not by
 * Scholia's API: the corpus ships one hop, and past that the content is
 * Wikipedia's and so is the CDN that serves it best. A failure here is not an
 * error state worth dwelling on — the chip keeps its link out, which is what it
 * would have been anyway.
 */
function NeighbourChip({ neighbour }: { neighbour: NormalizedEntityNeighbour }) {
  const [state, setState] = useState<"closed" | "loading" | "open" | "failed">("closed");
  const [summary, setSummary] = useState<{ extract: string; url: string } | null>(null);

  async function toggle() {
    if (state === "open") {
      setState("closed");
      return;
    }

    if (summary) {
      setState("open");
      return;
    }

    setState("loading");

    try {
      const response = await fetch(
        `https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(neighbour.label.replaceAll(" ", "_"))}`,
      );

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }

      const payload = await response.json();

      if (payload.type !== "standard" || !payload.extract) {
        throw new Error("not a plain article");
      }

      setSummary({
        extract: payload.extract,
        url: payload.content_urls?.desktop?.page ?? `https://en.wikipedia.org/wiki/${neighbour.label}`,
      });
      setState("open");
    } catch {
      setState("failed");
    }
  }

  if (state === "failed") {
    return (
      <a
        href={`https://en.wikipedia.org/wiki/${encodeURIComponent(neighbour.label.replaceAll(" ", "_"))}`}
        target="_blank"
        rel="noreferrer"
        className="inline-block rounded-full bg-white px-2.5 py-1 text-[11px] font-medium text-[#764a55] underline decoration-[#e2d8ca] underline-offset-2"
      >
        {neighbour.label}
      </a>
    );
  }

  return (
    <>
      <button
        type="button"
        onClick={toggle}
        aria-expanded={state === "open"}
        title={neighbour.relation}
        className={`inline-block rounded-full px-2.5 py-1 text-[11px] font-medium transition ${
          state === "open" ? "bg-[#f1d7dd] text-[#681429]" : "bg-white text-[#764a55] hover:bg-[#f9eaee]"
        }`}
      >
        {neighbour.label}
        {state === "loading" ? <span className="ml-1 text-[#a09488]">…</span> : null}
      </button>

      {state === "open" && summary ? (
        <div className="mt-1.5 w-full rounded-[12px] border border-black/6 bg-white/70 px-2.5 py-2">
          <p className="text-[11px] leading-4 text-[#6f6458]">
            {summary.extract.length > 260 ? `${summary.extract.slice(0, 260).trimEnd()}…` : summary.extract}
          </p>
          <a
            href={summary.url}
            target="_blank"
            rel="noreferrer"
            className="mt-1 inline-block text-[11px] font-medium text-[#892a42] underline decoration-[#e2d8ca] underline-offset-2"
          >
            Wikipedia
          </a>
        </div>
      ) : null}
    </>
  );
}

function formatRetrieved(timestamp: string): string {
  const parsed = new Date(timestamp);

  if (Number.isNaN(parsed.getTime())) {
    return timestamp;
  }

  return parsed.toLocaleDateString("en-GB", { year: "numeric", month: "short", day: "numeric" });
}
