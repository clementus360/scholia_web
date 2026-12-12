/**
 * Places each analysis token against the English translation the reader sees.
 *
 * The analysis stream is in original-language order, which for Hebrew and Greek
 * routinely disagrees with English. John 3:16 opens `ἠγάπησεν ὁ θεός` - "loved"
 * before "God" - so a lexicon list ordered by the Greek runs out of step with
 * the sentence printed above it, even though that order is the correct one for
 * the Greek.
 *
 * The only bridge between the two is the interlinear gloss each token carries,
 * so alignment is a matching problem: find where a token's gloss lands in the
 * translation. Glosses are inflected and carry morpheme markup ("and/ he went
 * down", "[which was] about to go", "in <the>/ it"), so matching is done on
 * stemmed word forms rather than the string as written.
 *
 * Nothing here is authoritative - a gloss may have no counterpart in a given
 * translation at all. Tokens that cannot be placed keep their original-language
 * neighbourhood rather than being pushed to the end, so the result degrades
 * into the Greek/Hebrew order instead of into noise.
 */

import type { NormalizedAnalysisToken, NormalizedVerse, VerseWordTag } from "@/lib/types";

/**
 * Ignored when choosing which word of a gloss to match on. A gloss made only of
 * these is still matched - "with" is the whole meaning of `עִם` - but content
 * words are tried first, because a bare "and" would otherwise claim whichever
 * "and" happens to come first in the verse.
 */
const LOW_INFORMATION_WORDS = new Set([
  "the", "a", "an", "of", "to", "in", "on", "and", "or", "with", "for", "at", "by",
  "as", "is", "are", "was", "were", "be", "it", "its", "that", "this", "these", "those",
  "he", "she", "they", "them", "his", "her", "their", "him", "i", "we", "us", "our",
  "you", "your", "my", "me", "not", "but", "so", "from", "into", "unto", "upon",
]);

/** A word of the translation, with the position the lexicon list is ordered by. */
type TranslationWord = {
  index: number;
  word: string;
  stem: string;
};

/**
 * Crude suffix stripping, enough to meet an inflected gloss with the
 * translation's own wording: "loved"/"love", "ships"/"ship", "believing"/
 * "believe". Deliberately the same shape as the lexicon ranker's stemmer -
 * both are matching English surface forms, not doing morphology.
 */
function stem(word: string): string {
  return word
    .replace(/(?:edly|ings?|eth|est|ed|es|s)$/, "")
    .replace(/e$/, "")
    .replace(/i$/, "y");
}

function normalizeWord(value: string): string {
  return value.replace(/[^A-Za-z]/g, "").toLowerCase();
}

function tokenizeTranslation(text: string): TranslationWord[] {
  const words: TranslationWord[] = [];

  for (const raw of text.split(/\s+/)) {
    const word = normalizeWord(raw);

    if (!word) {
      continue;
    }

    words.push({ index: words.length, word, stem: stem(word) });
  }

  return words;
}

/**
 * The words of a gloss worth matching on, content words first.
 *
 * Slashes separate morphemes ("and/ he went down") and brackets mark what the
 * interlinear supplies rather than translates ("[which was] about to go"), so
 * both are treated as separators - the words inside are still the gloss.
 */
function glossCandidates(gloss: string): string[] {
  const words = gloss
    .split(/[\s/[\]<>(){}|,;.]+/)
    .map((part) => normalizeWord(part))
    .filter(Boolean);

  const content: string[] = [];
  const functional: string[] = [];

  for (const word of words) {
    if (LOW_INFORMATION_WORDS.has(word)) {
      functional.push(word);
      continue;
    }

    content.push(word);
  }

  return [...content, ...functional];
}

/**
 * Finds the position of a gloss in the verse, claiming it so a word repeated in
 * the translation is not handed to every token that glosses it.
 *
 * The scan is left to right rather than forward from the previous match: the
 * whole reason for aligning is that the two languages order the same words
 * differently, so a token often belongs earlier in the English than the one
 * before it.
 */
function locateGloss(
  gloss: string,
  words: TranslationWord[],
  claimed: Set<number>,
): number | null {
  for (const candidate of glossCandidates(gloss)) {
    const candidateStem = stem(candidate);

    for (const word of words) {
      if (claimed.has(word.index)) {
        continue;
      }

      if (word.word === candidate || word.stem === candidateStem) {
        claimed.add(word.index);

        return word.index;
      }
    }
  }

  return null;
}

/**
 * Orders one verse's tokens by where their glosses land in its translation.
 *
 * A token whose gloss is nowhere in the translation - a particle the version
 * renders as word order or punctuation, say - is kept just after the last token
 * that did place, which is where the original language put it. Sorting those to
 * the end instead would scatter them away from the words they belong with.
 */
function alignVerseTokens(tokens: NormalizedAnalysisToken[], text: string): NormalizedAnalysisToken[] {
  const words = tokenizeTranslation(text);

  if (words.length === 0) {
    return tokens;
  }

  const claimed = new Set<number>();
  const placed: Array<{ token: NormalizedAnalysisToken; position: number; order: number }> = [];

  // Fractional offsets keep an unplaced token between its placed neighbours
  // without colliding with the next real position.
  let lastPosition = -1;
  let unplacedRun = 0;

  tokens.forEach((token, order) => {
    const located = token.englishGloss ? locateGloss(token.englishGloss, words, claimed) : null;

    if (located === null) {
      unplacedRun += 1;
      placed.push({ token, position: lastPosition + unplacedRun / (tokens.length + 1), order });

      return;
    }

    lastPosition = located;
    unplacedRun = 0;
    placed.push({ token, position: located, order });
  });

  return placed
    .sort((left, right) => {
      if (left.position !== right.position) {
        return left.position - right.position;
      }

      return left.order - right.order;
    })
    .map((entry) => entry.token);
}

/**
 * Stamps every token with its position in the English reading order of the
 * passage: verses in display order, and within a verse the order its glosses
 * appear in the translation.
 *
 * Returns a new array in that order. Tokens of a verse that has no text in the
 * payload keep their original-language order, which is the best available.
 */
export function alignTokensToTranslation(
  tokens: NormalizedAnalysisToken[],
  verses: NormalizedVerse[],
): NormalizedAnalysisToken[] {
  const textByVerseId = new Map(verses.map((verse) => [verse.id, verse.text]));
  const byVerse = new Map<string, NormalizedAnalysisToken[]>();

  for (const token of tokens) {
    const existing = byVerse.get(token.verseId);

    if (existing) {
      existing.push(token);
      continue;
    }

    byVerse.set(token.verseId, [token]);
  }

  // Verses first in the order they are printed, then any verse the analysis
  // mentions but the payload did not send text for.
  const verseIds = [
    ...verses.map((verse) => verse.id).filter((id) => byVerse.has(id)),
    ...[...byVerse.keys()].filter((id) => !textByVerseId.has(id)),
  ];

  const aligned: NormalizedAnalysisToken[] = [];

  for (const verseId of verseIds) {
    const verseTokens = byVerse.get(verseId) ?? [];
    const text = textByVerseId.get(verseId);
    const ordered = text ? alignVerseTokens(verseTokens, text) : verseTokens;

    for (const token of ordered) {
      aligned.push({ ...token, translationOrder: aligned.length });
    }
  }

  return aligned;
}

/** A run of verse text, either a word linked to an analysis token or plain text. */
export type VerseSegment = {
  text: string;
  token: NormalizedAnalysisToken | null;
};

/**
 * Splits a verse's translation into its words, each linked to the analysis
 * token whose gloss lands on it, so the printed English can be hovered for the
 * original word behind it. Uses the same matching and claiming as the reading
 * order above, so a word is linked exactly where the lexicon list places it.
 *
 * Whitespace and punctuation are kept as written; joining every segment's text
 * gives back the verse unchanged.
 */
export function segmentVerseByTokens(text: string, tokens: NormalizedAnalysisToken[]): VerseSegment[] {
  const words = tokenizeTranslation(text);
  const claimed = new Set<number>();
  const tokenByWordIndex = new Map<number, NormalizedAnalysisToken>();

  for (const token of tokens) {
    if (!token.englishGloss || !token.strongsId) {
      continue;
    }

    const located = locateGloss(token.englishGloss, words, claimed);

    if (located !== null) {
      tokenByWordIndex.set(located, token);
    }
  }

  const segments: VerseSegment[] = [];
  let wordIndex = 0;

  // Same split as `tokenizeTranslation`, keeping the separators, so word
  // indices line up with the ones the gloss matching claimed.
  for (const part of text.split(/(\s+)/)) {
    if (!part) {
      continue;
    }

    if (/^\s+$/.test(part) || !normalizeWord(part)) {
      segments.push({ text: part, token: null });
      continue;
    }

    const token = tokenByWordIndex.get(wordIndex) ?? null;
    wordIndex += 1;

    if (!token) {
      segments.push({ text: part, token: null });
      continue;
    }

    // Keep surrounding punctuation outside the hover target: `"God,"` links
    // only `God`.
    const match = /^([^A-Za-z]*)(.*?[A-Za-z])([^A-Za-z]*)$/.exec(part);

    if (!match) {
      segments.push({ text: part, token });
      continue;
    }

    const [, leading, core, trailing] = match;

    if (leading) segments.push({ text: leading, token: null });
    segments.push({ text: core, token });
    if (trailing) segments.push({ text: trailing, token: null });
  }

  return segments;
}

/**
 * Splits a non-BSB verse into segments from the word tags the API sends, each
 * tagged word linked to the analysis token with its Strong's number. A number
 * the original uses twice is handed out in order, so "demeure ... demeure"
 * opens both occurrences; once they run out, the first is reused.
 *
 * Tags whose number has no token here (the lexicon knows nothing of it) stay
 * plain text. Joining every segment's text gives back the verse unchanged.
 */
export function segmentVerseByTags(
  text: string,
  tags: VerseWordTag[],
  tokens: NormalizedAnalysisToken[],
): VerseSegment[] {
  const byStrongs = new Map<string, NormalizedAnalysisToken[]>();
  for (const token of tokens) {
    const key = strongsKey(token.strongsId);
    if (!key) continue;
    const existing = byStrongs.get(key);
    if (existing) existing.push(token);
    else byStrongs.set(key, [token]);
  }

  const handedOut = new Map<string, number>();
  const segments: VerseSegment[] = [];
  let cursor = 0;

  for (const tag of tags) {
    const candidates = byStrongs.get(strongsKey(tag.strongsId));
    if (!candidates || tag.start < cursor || tag.end > text.length) continue;

    const used = handedOut.get(strongsKey(tag.strongsId)) ?? 0;
    handedOut.set(strongsKey(tag.strongsId), used + 1);
    const token = candidates[used] ?? candidates[0];

    if (tag.start > cursor) segments.push({ text: text.slice(cursor, tag.start), token: null });
    segments.push({ text: text.slice(tag.start, tag.end), token });
    cursor = tag.end;
  }

  if (cursor < text.length) segments.push({ text: text.slice(cursor), token: null });
  return segments;
}

/** "G0288", "g288" and "G288" are the same number. */
function strongsKey(id: string): string {
  const match = /^([GH])0*(\d+)/i.exec(id.trim());
  return match ? `${match[1].toUpperCase()}${match[2]}` : "";
}
