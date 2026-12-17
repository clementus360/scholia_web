/**
 * Turns a raw lexicon definition into a readable meaning for the sidebar.
 *
 * The dataset carries two reference works with very different conventions, and
 * neither is free prose:
 *
 *   Hebrew (Strong's / BDB) uses a numbered outline, with sub-senses grouped
 *   under verb stems:
 *     ": come/go_in 1) to go in, enter, come 1a) (Qal) 1a1) to enter ..."
 *
 *   Greek (Abbott-Smith) opens with the headword and its inflections, an
 *   "[in LXX ...]" block, then senses marked with a double underscore:
 *     "κόσμος, -ου, ὁ [in LXX: Gen.2:1 ...] __1. order (Hom., Plat., al.)
 *      __2. ornament, adornment ... __3. the world or universe ..."
 *
 *   Proper nouns in both use an etymology marker:
 *     "... § Joppa or Japho = \"beautiful\" a town on the southwest coast ..."
 *
 * Both are written for print: dense with scripture citations, scholar
 * abbreviations and grammatical apparatus that must come out before anything
 * reads as a definition. The parser below is structure-aware per format rather
 * than trying to treat all of it as sentences.
 *
 * Candidate senses are then ranked against how the word is actually glossed in
 * the passage, so the sense a reader needs surfaces first even when it is not
 * the lexicon's opening one (κόσμος leads with "order", but in John 3:16 it is
 * "world").
 */

export type MeaningConfidence = "high" | "medium" | "low";

export type LexiconMeaning = {
  label: string;
  confidence: MeaningConfidence;
  headline: string;
  senses: string[];
  /** Present for proper nouns, e.g. `Joppa = "beautiful"`. */
  etymology: string | null;
};

export type UsageGloss = {
  label: string;
  count: number;
};

const MAX_SENSES = 6;
const MAX_GLOSS_LENGTH = 72;
const MIN_GLOSS_LENGTH = 2;

// ---------------------------------------------------------------------------
// Cleaning
// ---------------------------------------------------------------------------

/** The Greek block alone, for telling the two reference works apart. */
const GREEK_SCRIPT = /[\u0370-\u03FF\u1F00-\u1FFF]/;

/** Greek, Hebrew and their diacritic blocks: the original-language script. */
const NON_LATIN_SCRIPT = /[Ͱ-Ͽἀ-῿֐-׿יִ-ﭏ̀-ͯ]+/g;

/**
 * Scholar names, cited works and reference-work shorthand. These appear both
 * inside parentheses and bare in the text.
 */
const APPARATUS_WORDS = [
  "al", "mult", "freq", "cf", "cl", "esp", "exc", "ib", "ibid", "sc", "viz", "etc", "seq",
  "Hom", "Plat", "Aristot", "Xen", "Thuc", "Hdt", "Trag", "Od", "Il",
  "LXX", "NT", "MT", "Heb", "Aram", "Gk", "Lat", "Eng", "Sept", "Aq", "Sym", "Vg",
  "WM", "Bl", "Pr", "Thayer", "Deiss", "BS", "DCG", "LS", "Tdf", "App", "Ellic", "Field",
  "Notes", "Dalman", "Words", "WH", "Rec", "Tr", "MM", "Lft", "ICC", "EGT", "AV", "RV",
  "Kennedy", "Abbott", "JV", "Vau", "Grimm", "Milligan", "Moulton", "Swete", "Burton",
  "Wis", "Sir", "Bar", "Mac", "Ep", "Ion", "Att", "Dor", "Ep̣", "Papyri", "Pap",
  "Homer", "Iliad", "Odyssey", "Hesiod", "Aesch", "Æsch", "Soph", "Eur", "Pind",
  "Dem", "Isoc", "Polyb", "Diod", "Joseph", "Philo", "Plut", "Luc", "Strab", "Paus",
  "TWOT", "BDB", "ML", "AS", "Jannaris", "HGG", "Cremer", "eccl", "Xenophon", "Historicus",
  // Cited for etymology or commentary in Abbott-Smith ("see Boisacq").
  "Boisacq", "Prellwitz", "Zorell", "Westc", "Westcott", "Veitch", "Mayor", "Hort", "McNeile", "Lightfoot", "VGT",
];

const APPARATUS_PATTERN = new RegExp(`\\b(?:${APPARATUS_WORDS.join("|")})\\b\\.?`, "g");

/**
 * Grammatical terms. A clause built around one of these describes how the word
 * behaves rather than what it means, so it is not a gloss.
 */
const GRAMMAR_TERMS = [
  "prep", "prepositive", "pron", "pronoun", "particle", "article", "adv", "adverb",
  "conj", "conjunction", "adj", "adjective", "subst", "substantive", "noun", "verb",
  "genitive", "dative", "accusative", "nominative", "vocative", "ablative",
  "nom", "gen", "dat", "acc", "voc", "masc", "fem", "neut", "sing", "plur", "pl", "sg",
  "indic", "indicative", "subjc", "subjunctive", "optative", "imperative", "impv",
  "infinitive", "inf", "participle", "ptcp", "aorist", "perfect", "imperfect", "pluperfect",
  "present", "future", "passive", "active", "middle", "transitive", "intransitive",
  "trans", "intrans", "absol", "absolute", "absolutely", "enclitic", "proclitic",
  "interrog", "interrogative", "demonstr", "demonstrative", "relative", "reflexive",
  "correlative", "determinative", "negative", "affirmative", "comparative", "superlative",
  "indecl", "indeclinable", "declension", "conjugation", "conjunct", "conjunctive", "hellenistic", "aktionsart", "construction", "constructions",
  "dialect", "doric", "epic", "attic", "ionic", "poetical", "metaphorical", "metaph",
  "figuratively", "literally", "elliptical", "distributive", "correl", "anarth", "arth",
  "sense", "senses", "usage", "context", "form", "forms", "stem", "root", "suffix", "prefix",
];

const GRAMMAR_PATTERN = new RegExp(`\\b(?:${GRAMMAR_TERMS.join("|")})\\b`, "i");

/** Hebrew verb stems, which head a section rather than glossing anything. */
const BINYAN_PATTERN =
  /^\(?\s*(?:Qal|Niphal|Piel|Pual|Hiphil|Hophal|Hithpael|Hithpalpel|Polel|Poel|Pilpel|Pealal|Palel|Hishtaphel|Nithpael|Aphel|Ithpeal|Peal|Pael|Shaphel)\s*\)?$/i;

/**
 * Removes scripture citations. Handles book-qualified refs ("Mat.10:37",
 * "2Ki.14.25", "Php 2:29"), the comma-separated run-ons that follow them
 * ("Mat.16:14, 15:38"), and the bare "4:3" left once the book is gone.
 *
 * A run-on may repeat the chapter as well as the verse ("Act.11:28, 21:10").
 * Matching only the bare number there consumed "21" and left ":10" behind, and
 * a surviving digit disqualifies the whole clause - which is what hid the
 * one-word gloss of some fifty Abbott-Smith entries, `Ἄγαβος` ("Agabus") among
 * them. "ff." is dropped for the same reason: the citation it trailed is gone
 * by the time the bare-number rule would have caught it.
 */
function stripCitations(value: string): string {
  return value
    .replace(/\b(?:[1-4]\s*)?[A-Z][A-Za-z]{1,4}\.?\s*\d+[:.]\d+(?:\s*[-,]\s*\d+(?:[:.]\d+)?)*/g, " ")
    .replace(/\b\d+[:.]\d+(?:\s*[-,]\s*\d+(?:[:.]\d+)?)*/g, " ")
    .replace(/§\s*\d+[^\s,;]*/g, " ")
    .replace(/\b\d+\s*ff?\b\.?/g, " ")
    .replace(/\bff?\./g, " ");
}

/** True when a parenthetical is a source note rather than part of the sense. */
function isSourceParenthetical(inner: string): boolean {
  if (/\d/.test(inner)) {
    return true;
  }

  if (new RegExp(`\\b(?:${APPARATUS_WORDS.join("|")})\\b`).test(inner)) {
    return true;
  }

  // "(Xenophon Historicus)", "(Æsch.)" - only proper nouns, so an attribution.
  const words = inner.split(/[\s.,]+/).filter(Boolean);

  return words.length > 0 && words.every((word) => /^[A-Z\u00C0-\u00DE]/.test(word));
}

function stripSourceParentheticals(value: string): string {
  return value.replace(/\(([^()]*)\)/g, (match, inner: string) => {
    return isSourceParenthetical(inner) ? " " : match;
  });
}

function collapse(value: string): string {
  return value.replace(/\s+/g, " ").trim();
}

/**
 * Shared first pass: removes the bracketed LXX block, original-language script,
 * citations, source parentheticals and apparatus shorthand, then tidies the
 * punctuation those removals leave behind.
 */
function cleanDefinitionText(value: string): string {
  let text = value.replace(/\[[^\]]*]/g, " ");

  text = stripSourceParentheticals(text);
  text = stripCitations(text);
  // Where-used scaffolding, "in NT, simply dust", "in cl., dust stirred up",
  // "as in LXX": once "NT" goes as apparatus it leaves a bare "in" or "as",
  // which then reads as the gloss.
  text = text.replace(/\b(?:as\s+)?in\s+(?:NT|LXX|cl|late\s+writers|Attic|FlJ)\b\.?,?/g, " ; ");
  // "see ἐσθίω", "which see", "see s.v. ...": pointers to another entry. Taken
  // out while the word they point at is still there to recognise them by;
  // once the script is gone they read as the bare verb "see", which headlined
  // about a hundred entries. A real "see" (`רָאָה`, `διοράω` "see clearly") is
  // not followed by original-language script, so it survives.
  text = text.replace(/\b(?:which\s+see|see\s+(?:also\s+)?(?:s\.\s*v\.\s*)?[:,]?\s*(?=[Ͱ-Ͽἀ-῿֐-׿יִ-ﭏ]))/gi, " ; ");
  // "for cl. διάταξις", "Rec. for ὅριον": used in place of another word. Like
  // "see", it reads as a bare "for" once the word it names is gone.
  text = text.replace(/\bfor\s+(?:cl\.\s*)?(?=[Ͱ-Ͽἀ-῿֐-׿יִ-ﭏ])/g, " ; ");
  // The same pointer aimed at a scholar or reference work: "see MM", "see word", "see:".
  text = text.replace(/\bsee\s+(?:word\b|[A-Z][A-Za-z]*\.?)|\bsee\s*:/g, " ; ");
  text = text.replace(NON_LATIN_SCRIPT, " ");
  text = text.replace(APPARATUS_PATTERN, " ");
  text = text.replace(/["“”]/g, '"');

  // Editorial daggers and asterisks mark the end of an entry.
  text = text.replace(/[†‡*]/g, " ");

  // Removing the original-language script can hollow out a parenthetical that
  // only existed to point at it: "(opposite to τυφλὸς)" becomes "(opposite
  // to )", and "(which see)" never carried a sense to begin with.
  text = text.replace(/\(([^()]*)\)/g, (match, inner: string) => {
    const words = inner.split(/\W+/).filter(Boolean);

    if (words.length === 0) {
      return " ";
    }

    const isPointer = words.every((word) => {
      return /^(?:see|which|opposite|contrast|to|of|the|an?|and|or|in|on|with|for)$/i.test(word);
    });

    return isPointer ? " " : match;
  });

  // Drop the restatement an "i.e."/"e.g." introduces before the dotted-
  // transliteration rule below would chew the marker itself into punctuation.
  text = text.replace(/\((?:i\.e\.|e\.g\.)[^)]*\)/g, " ");
  text = text.replace(/\b(?:i\.e\.|e\.g\.)/g, " ");

  // Dotted transliterations of the headword ("ye.ho.vah", "ba.rach").
  text = text.replace(/\b[a-z]{1,5}(?:\.[a-z]{1,5}){1,4}\b/g, " ");

  // Some entries number senses as a bare "1." rather than "1)" or "__1.";
  // turning those into separators keeps the gloss but drops the digit that
  // would otherwise disqualify it.
  text = text.replace(/(?:^|\s)\d+\.(?=\s)/g, " ; ");

  // Grammatical shorthand, recognised by the period that abbreviates it. Only
  // the abbreviated form is dropped, because several of these words are also
  // ordinary English: "pass." is the passive voice, but "to pass over" is one
  // of the commonest glosses in the corpus, and "fig." is figurative while a
  // "fig" is a fig.
  text = text.replace(/\b(?:pass|mid|act|fig|lit|syn|reflex|dimin|impers|constr|prop|imperat)\./gi, " ");

  // Editorial lead-ins that introduce a definition without being one.
  text = text.replace(/\bThis (?:name|word) means\b/gi, " ");

  // Tidy the debris: stranded separators, doubled punctuation, empty parens.
  text = text
    .replace(/\(\s*\)/g, " ")
    .replace(/\s*,(?:\s*,)+/g, ",")
    .replace(/\s*;(?:\s*;)+/g, ";")
    .replace(/[,;]\s*([.;])/g, "$1")
    .replace(/\s+([,;.:])/g, "$1")
    .replace(/^[\s,;.:]+/, "");

  return collapse(text);
}

// ---------------------------------------------------------------------------
// Gloss acceptance
// ---------------------------------------------------------------------------

/**
 * Abbreviation debris. Kept separate from the stop words below because a
 * preposition or conjunction IS the gloss for words like `עִם` ("with"), `γάρ`
 * ("for") and `ἀλλά` ("but") - filtering those as noise is what previously
 * pushed such entries onto a wrong secondary sense.
 */
const ABBREVIATION_DEBRIS = new Set([
  "al", "mult", "freq", "esp", "cf", "cl", "exc", "ib", "ibid", "sc", "viz", "etc", "seq",
  "bef", "aft", "foll", "opp", "sim", "id", "eq", "sq", "prop", "constr", "infr", "supr",
  // "pass", "fig", "lit" and "syn" are deliberately absent: as bare words they
  // are ordinary English, and rejecting a clause for containing one cost the
  // corpus every "to pass over", "fig cake" and "first-ripe fig" it has. They
  // are still removed in their abbreviated form during cleaning.
  "contr", "art", "cp", "dim", "abs", "impers",
  "aor", "pf", "impf", "plpf", "fut", "perf", "subj", "mid",
  "v", "s", "f", "ff", "p", "pp", "e", "g", "i", "ii", "iii", "iv", "vi", "vii",
]);

/**
 * Words too common to carry meaning when scoring a multi-word gloss. Bare
 * prepositions stay eligible as a headline through the single-word path, since
 * for `עִם` or `פָּנֶה` the preposition is the definition.
 */
const SCORING_STOP_WORDS = new Set([
  "the", "a", "an", "of", "to", "in", "on", "and", "or", "with", "for", "at", "by",
  "as", "is", "it", "be", "that", "this", "one", "some", "any", "who", "which",
  "from", "into", "upon", "not", "but", "so", "his", "her", "its", "their",
  "before", "after", "against", "toward", "towards", "through", "between", "among",
  // Directional particles are deliberately absent: "down" is what separates
  // "to go down" from "to go", and dropping it loses the match to usage.
]);

/** A gloss made only of these is an artefact of splitting, not a definition. */
const EMPTY_GLOSS_WORDS = new Set(["the", "a", "an", "of", "and", "or", "that", "this"]);

/** Frequency and register notes that qualify a sense without stating one. */
const QUALIFIER_PATTERN =
  /\b(?:rarely|frequently|commonly|usually|always|sometimes|often|chiefly|generally|especially|occasionally|later|earlier|mainly|properly|strictly|loosely|hence|similarly|likewise|in late|late Gk|pleonastically|emphatic|emphatically)\b/i;

/** Editorial shorthand that marks a cross-reference rather than a meaning. */
const CROSS_REFERENCE_PATTERN =
  /\b(?:see\s+(?:also|above|below|under|s\.v\.)|see\s+[A-Z]|cf|compare|so also|the same|as above|bef|foll|opp|infr|supr|quotations|referring|resuming|preceded|followed)\b/i;

/**
 * "of bodily sight", "with reference to time" - a clause that narrows where a
 * sense applies instead of stating the sense.
 */
const DOMAIN_RESTRICTION_PATTERN = /^(?:of|with|in|on|as|when|after|before)\b/i;

/** Parentheses left unclosed mean the clause was cut mid-phrase by a split. */
function hasBalancedParentheses(value: string): boolean {
  let depth = 0;

  for (const character of value) {
    if (character === "(") {
      depth += 1;
    } else if (character === ")") {
      depth -= 1;

      if (depth < 0) {
        return false;
      }
    }
  }

  return depth === 0;
}

/**
 * English words of one letter that are whole glosses: "I" for `ἐγώ` and the
 * vocative "O" for `ὦ`. Every other single letter is abbreviation debris.
 */
const ONE_LETTER_GLOSSES = new Set(["I", "O"]);

/**
 * Decides whether a fragment reads as a dictionary gloss. There is deliberately
 * no list of known-good phrases: a word the author never looked at is judged
 * exactly like one they did.
 */
function isGloss(value: string): boolean {
  const text = collapse(value);

  if (ONE_LETTER_GLOSSES.has(text)) {
    return true;
  }

  if (text.length < MIN_GLOSS_LENGTH || text.length > MAX_GLOSS_LENGTH) {
    return false;
  }

  // Digits only ever survive from citations or outline markers.
  if (/\d/.test(text) || /[§_[\]{}]/.test(text)) {
    return false;
  }

  if (!/[a-z]{2}/.test(text)) {
    return false;
  }

  if (CROSS_REFERENCE_PATTERN.test(text) || QUALIFIER_PATTERN.test(text)) {
    return false;
  }

  if (!hasBalancedParentheses(text)) {
    return false;
  }

  // Hollowed out by removing the Greek: "The interchange of ἐγώ and ἡμεῖς"
  // reads "The interchange of and".
  // "of or from Athens" and "to die with or together" are real glosses, so
  // only the pairs that never occur in English prose count.
  if (/\b(?:of|between)\s+and\b/i.test(text)) {
    return false;
  }

  // Describing grammar, not meaning.
  if (GRAMMAR_PATTERN.test(text) || BINYAN_PATTERN.test(text)) {
    return false;
  }

  const tokens = text
    .split(/\s+/)
    .map((word) => word.replace(/[^A-Za-z]/g, ""))
    .filter(Boolean);
  const words = tokens.map((word) => word.toLowerCase());

  if (words.length === 0) {
    return false;
  }

  // A capital "I" standing alone is the pronoun ("even I", "I was") or a
  // regnal numeral ("Herod Agrippa I"), not the debris of an abbreviation.
  // Longer clauses with "I" in them are LSJ's translated examples ("I planted
  // the sword having wrapt it well with earth"), which illustrate a sense
  // rather than state one.
  const oneLetterAt = tokens.findIndex((token) => ONE_LETTER_GLOSSES.has(token));

  if (oneLetterAt !== -1) {
    const isRegnal = oneLetterAt === tokens.length - 1 && /^[A-Z]/.test(tokens[oneLetterAt - 1] ?? "");

    if (tokens.length > 2 && !isRegnal) {
      return false;
    }
  }

  // "John (I)": a numeral that tells homonyms apart. And the pointers whose
  // target was a scholar or another word: "see Zorell", "see word", "see:".
  if (/\(\s*[IVX]+\s*\)/.test(text) || /^see(?:\s+(?:word|also|above|below|under)\b|\s*[:.(]|\s+[A-Z])/.test(text)) {
    return false;
  }

  if (tokens.some((token) => !ONE_LETTER_GLOSSES.has(token) && ABBREVIATION_DEBRIS.has(token.toLowerCase()))) {
    return false;
  }

  if (words.every((word) => EMPTY_GLOSS_WORDS.has(word))) {
    return false;
  }

  // A lone one-letter remnant is debris, not a gloss.
  return text.replace(/[^A-Za-z]/g, "").length >= 2;
}

/** Trims a clause down to the part that actually glosses the word. */
function tidyGloss(value: string): string {
  return collapse(
    value
      // Everything after "i.e."/"e.g." restates or narrows; the head is enough.
      .replace(/\b(?:i\.e\.|e\.g\.|viz\.|namely)\b.*$/i, "")
      // A colon ends the gloss and starts its citations or scope: "royal:
      // 1Pe.2:9" leaves "royal:. royal" once the reference is gone, and "to
      // lose heart: Co" keeps a book abbreviation.
      .replace(/\s*:(?:[\s.;,].*)?$/, "")
      // Inline list markers: "(a) to hold", "(1) self", "(i) of place".
      .replace(/^\s*\((?:[a-z]|[ivx]+|\d+|with)\)\s*/i, "")
      .replace(/^\s*(?:later|earlier|hence|also|and|or)\b[\s,:-]*/i, "")
      // A gloss quoted by the source ("God") reads better unquoted.
      .replace(/^"([^"]+)"$/, "$1")
      .replace(/^[\s,;.:_"-]+|[\s,;.:_"-]+$/g, "")
      // A stray initial left behind by a stripped abbreviation ("..., i"),
      // but not the pronoun in "even I".
      .replace(/[\s,]+([a-z])$/i, (match, letter: string) => (ONE_LETTER_GLOSSES.has(letter) ? match : ""))
      .replace(/\s*[=:]\s*$/, "")
      // A clause left dangling on a preposition once its citation was removed
      // ("first mentioned at").
      .replace(/\s+(?:at|in|on|to|of|for|with|from|by)$/i, ""),
  );
}

/**
 * Splits a sense body into individual gloss items, preserving order.
 *
 * Dashes matter as much as commas: Abbott-Smith brackets an aside with em
 * dashes ("to give—in various senses—bestow, grant"), so splitting on commas
 * alone fuses the leading gloss to the aside and loses it.
 */
function toGlossItems(body: string): string[] {
  return body
    .split(/[;,—–]/)
    .map((part) => tidyGloss(part))
    .filter((part) => isGloss(part));
}

// ---------------------------------------------------------------------------
// Format-specific extraction
// ---------------------------------------------------------------------------

/** `1)`, `1a)`, `1a1)` - the Strong's / BDB outline. */
const HEBREW_OUTLINE = /(?:^|\s)(\d+(?:[a-z]+\d*)*)\)/g;

/** `__1.`, `__I.`, `__(a)` - Abbott-Smith sense markers. */
const GREEK_MARKER = /__\s*(?:\(([^)]{1,8})\)|([IVXLC]+)\.|(\d+)\.)/g;

type OutlineNode = { label: string; body: string };

/**
 * Splits text at outline markers. The text before the first marker is returned
 * as a node with an empty label - for Greek entries that preamble holds the
 * primary gloss, and dropping it was silently losing the definition.
 */
function splitOnMarkers(text: string, pattern: RegExp, labelOf: (m: RegExpExecArray) => string): OutlineNode[] {
  const matches = [...text.matchAll(pattern)];

  if (matches.length === 0) {
    return [{ label: "", body: text }];
  }

  const nodes: OutlineNode[] = [{ label: "", body: text.slice(0, matches[0].index ?? 0) }];

  for (let index = 0; index < matches.length; index += 1) {
    const match = matches[index];
    const start = (match.index ?? 0) + match[0].length;
    const end = index + 1 < matches.length ? matches[index + 1].index ?? text.length : text.length;

    nodes.push({ label: labelOf(match as RegExpExecArray), body: text.slice(start, end) });
  }

  return nodes;
}

/**
 * Hebrew entries: top-level senses are the bare-numbered nodes ("1)", "2)").
 * Sub-senses ("1a)", "1a1)") mostly restate the parent under a verb stem, so
 * they are used only when the parent carries no gloss of its own.
 *
 * An entry with no bare-numbered node at all has no parent to restate, so its
 * sub-senses are its senses. Treating them as subordinate there kept only the
 * first - `שַׁבָּת` came back as "sabbath" alone, losing "day of atonement",
 * "sabbath year" and "week".
 */
function extractHebrewSenses(raw: string): string[] {
  const nodes = splitOnMarkers(raw, HEBREW_OUTLINE, (m) => m[1]);
  const glosses: string[] = [];
  const hasNumberedLevel = nodes.some((node) => /^\d+$/.test(node.label));

  for (const node of nodes) {
    if (!node.label) {
      continue;
    }

    const isTopLevel = hasNumberedLevel ? /^\d+$/.test(node.label) : true;
    const items = toGlossItems(cleanDefinitionText(node.body));

    if (isTopLevel) {
      glosses.push(...items);
    } else if (glosses.length === 0) {
      // The top level was only a stem label; fall through to its children.
      glosses.push(...items);
    }
  }

  if (glosses.length > 0) {
    return glosses;
  }

  return nodes.flatMap((node) => toGlossItems(cleanDefinitionText(node.body)));
}

/**
 * The compact gloss some Hebrew entries carry before the outline:
 * ": come/go_in" or ": give/deliver/send/produce".
 */
function extractHebrewPrefixGlosses(raw: string): string[] {
  const match = raw.match(/^\s*:\s*([^\s]+(?:\s+[^\s]+)?)\s*(?=\d+\))/);

  if (!match) {
    return [];
  }

  return match[1]
    .split("/")
    .map((part) => tidyGloss(part.replace(/_/g, " ")))
    .filter((part) => isGloss(part));
}

/**
 * A sense that opens with a sentence is a note on usage, not a meaning:
 * "(a) The nom. is usually emphatic, when expressed as subjc, as in ..." or
 * "(b) The enclitic forms are used with nouns, adjectives, verbs ...".
 * Splitting such a note on its commas turned its debris into "senses" - the
 * pronoun `ἐγώ` was headlined "as", with "adjectives" and "verbs" beneath.
 * Real senses open with the gloss or a short label ("metaph.", "c. gen."),
 * never with a subject and a finite verb.
 */
// "In pres., to set against" is a real sense, so only these openings count:
// they start a sentence about the word, never a gloss of it.
const USAGE_NOTE_OPENING = /^(?:The|This|These|Those|It|Its)\s/;
const FINITE_VERB = /\b(?:is|are|was|were|used|occurs?|appears?|stands?|takes?|has|have|denotes?)\b/;

function isUsageNote(body: string): boolean {
  const text = collapse(cleanDefinitionText(body).replace(/\([^()]*\)/g, " "));

  if (!USAGE_NOTE_OPENING.test(text)) {
    return false;
  }

  // Judged on the opening clause only: "The bosom or fold of a garment, used
  // as a pocket" is a real sense of `κόλπος` even though "used" follows.
  const opening = text.split(/[,;:]/)[0];

  return FINITE_VERB.test(opening) || !isGloss(tidyGloss(opening));
}

/**
 * Greek entries: the numbered nodes are the senses. Roman-numeral nodes are
 * grammatical divisions ("I. As adj.", "II. As pron.") whose own text is not a
 * gloss, but whose numbered children are.
 */
function extractGreekSenses(raw: string): string[] {
  return splitOnMarkers(raw, GREEK_MARKER, (m) => m[1] ?? m[2] ?? m[3] ?? "")
    .filter((node) => node.label !== "" && !isUsageNote(node.body))
    .flatMap((node) => toGlossItems(cleanDefinitionText(node.body)));
}

/**
 * The gloss Abbott-Smith gives before the first sense marker, after the
 * headword and its inflections ("υἱός, -οῦ, ὁ, [in LXX ...], a son;").
 *
 * The preamble mixes grammatical description with the gloss, so the longest
 * unbroken run of non-grammatical clauses is taken as the definition.
 */
function extractGreekPreamble(raw: string): string[] {
  const firstMarker = raw.search(/__/);
  const preamble = cleanDefinitionText(firstMarker === -1 ? raw : raw.slice(0, firstMarker));

  if (!preamble) {
    return [];
  }

  // Every non-grammatical clause is kept rather than only the longest run:
  // the gloss is often split by a descriptor, as in "expressing entrance,
  // direction, limit, into, unto, to" or "... explanation, for, the usage ...".
  const items = toGlossItems(preamble);

  if (items.length > 0) {
    return items;
  }

  // Nothing else in the preamble reads as a gloss. A clause that labels the
  // part of speech and then glosses it, as `ἐγώ` does ("of person(s) pron.
  // I."), was rejected whole for naming grammar, though the words after the
  // label are the definition. Only a plain gloss is taken from it: not an
  // aside in parentheses, and not a restriction such as "of place".
  return preamble
    .split(/[;,—–]/)
    .map((clause) => tidyGloss(clause.match(PART_OF_SPEECH_LABEL)?.[1] ?? ""))
    .filter((clause) => clause && !clause.includes("(") && !DOMAIN_RESTRICTION_PATTERN.test(clause) && isGloss(clause));
}

/** "pers. pron. I", "interj. O": the gloss that follows a part-of-speech label. */
const PART_OF_SPEECH_LABEL = /\b(?:pron|prep|conj|adv|adj|interj|part)\.\s+([^.]+?)\.?$/;

/** `Joppa or Japho = "beautiful"` - the etymology proper nouns carry. */
function extractEtymology(raw: string): string | null {
  const match = raw.match(/([A-Z][\w'-]*(?:[\s-][A-Z][\w'-]*)*(?:\s+or\s+[A-Z][\w'-]*)?)\s*=\s*"([^"]{2,60})"/);

  if (!match) {
    return null;
  }

  return `${collapse(match[1])} = "${collapse(match[2])}"`;
}

/**
 * The descriptive clause proper nouns open with ("A prophet living at the time
 * of Divided Monarchy") and the biography that follows the etymology.
 */
function extractProperNounDescription(raw: string): string[] {
  const withoutEtymology = raw
    .replace(/§/g, " ")
    // "Jonah or Jona = "dove"" - drop the etymology, it is already the headline.
    .replace(/[A-Z][\w'-]*(?:[\s-][A-Z][\w'-]*)*(?:\s+or\s+[A-Z][\w'-]*)?\s*=\s*"[^"]*"/g, " ")
    // Cross-reference apparatus that reads as a fragment once stripped.
    .replace(/\b(?:Also named|Also called|Also known as|first mentioned at)\b\s*:?/gi, " ")
    .replace(/\b(?:son|daughter|brother|sister|father|mother|wife|husband) of\s*:/gi, " ")
    .replace(/\bH\d{4}[A-Z]?\b|\bG\d{4}[A-Z]?\b/g, " ");

  return cleanDefinitionText(withoutEtymology)
    .split(/[;.]/)
    .map((part) => tidyGloss(part))
    .filter((part) => {
      if (part.length < 12 || part.length > 120 || /\d/.test(part)) {
        return false;
      }

      if (!hasBalancedParentheses(part) || part.includes('"')) {
        return false;
      }

      // Needs to read as a phrase, not a residue of stripped names.
      const words = part.split(/\s+/).filter((word) => /[A-Za-z]{2}/.test(word));

      return words.length >= 3;
    })
    .slice(0, 3);
}

// ---------------------------------------------------------------------------
// Ranking against observed usage
// ---------------------------------------------------------------------------

/**
 * Interlinear glosses are inflected and carry morpheme separators
 * ("and/ he went down", "[which was] about to go", "in <the>/ it"). They are
 * useful for deciding which dictionary sense applies, but are never shown as
 * the word's meaning - the passage tokens are displayed separately for that.
 */
function usageKeywords(glosses: UsageGloss[]): Set<string> {
  const keywords = new Set<string>();

  for (const gloss of glosses) {
    const words = gloss.label
      .replace(/[[\]<>()]/g, " ")
      .split(/[/\s]+/)
      .filter((word) => word.replace(/[^A-Za-z]/g, "").length > 1 || ONE_LETTER_GLOSSES.has(word.replace(/[^A-Za-z]/g, "")))
      .map((word) => word.replace(/[^A-Za-z]/g, "").toLowerCase());

    // Function words are kept here even though they are ignored when scoring a
    // multi-word gloss, because a single-word gloss like "with" needs them.
    for (const word of words) {
      keywords.add(word);
      keywords.add(stem(word));
    }
  }

  return keywords;
}

/**
 * Crude suffix stripping, enough to match "loved"/"love", "ships"/"ship" and
 * "believing"/"believe". The trailing-vowel trim is what lets an -ing form and
 * its bare stem meet in the middle.
 */
function stem(word: string): string {
  return word
    .replace(/(?:edly|ings?|eth|est|ed|es|s)$/, "")
    .replace(/e$/, "")
    .replace(/i$/, "y");
}

function glossScore(gloss: string, keywords: Set<string>): number {
  if (keywords.size === 0) {
    return 0;
  }

  const words = gloss
    .split(/\s+/)
    .map((word) => word.replace(/[^A-Za-z]/g, "").toLowerCase())
    .filter((word) => word.length > 1 && !SCORING_STOP_WORDS.has(word));

  // A gloss that is nothing but function words ("with", "for") still has to be
  // matchable, since for a preposition that IS the meaning.
  if (words.length === 0) {
    const bare = gloss.replace(/[^A-Za-z]/g, "").toLowerCase();

    return bare && keywords.has(bare) ? 1 : 0;
  }

  let hits = 0;

  for (const word of words) {
    if (keywords.has(word) || keywords.has(stem(word))) {
      hits += 1;
    }
  }

  return hits === 0 ? 0 : hits / words.length;
}

function dedupeGlosses(values: string[]): string[] {
  const seen = new Set<string>();
  const result: string[] = [];

  for (const value of values) {
    const cleaned = collapse(value);
    const key = cleaned.toLowerCase().replace(/^to\s+/, "");

    if (!cleaned || seen.has(key)) {
      continue;
    }

    seen.add(key);
    result.push(cleaned);
  }

  return result;
}

// ---------------------------------------------------------------------------
// Entry point
// ---------------------------------------------------------------------------

/**
 * Counts how the word is glossed in the passage. Used only to rank dictionary
 * senses, never rendered as the meaning itself.
 */
export function collectUsageGlosses(items: Array<{ englishGloss: string }>): UsageGloss[] {
  const counts = new Map<string, UsageGloss>();

  for (const item of items) {
    const gloss = collapse(item.englishGloss);

    if (!gloss) {
      continue;
    }

    const key = gloss.toLowerCase();
    const existing = counts.get(key);

    if (existing) {
      existing.count += 1;
      continue;
    }

    counts.set(key, { label: gloss, count: 1 });
  }

  return Array.from(counts.values()).sort((left, right) => {
    if (left.count !== right.count) {
      return right.count - left.count;
    }

    return left.label.localeCompare(right.label);
  });
}

/** Pulls the ordered gloss candidates out of a definition, whatever its format. */
/**
 * A real Strong's outline starts at "1)" and is not inside a parenthetical.
 * Without this check a source note such as "(DCG, ii, 281)" reads as an
 * outline marker, and everything before it - including the actual gloss - is
 * discarded as preamble.
 *
 * Some entries have no top-level sense to number and open straight at "1a)",
 * as `שַׁבָּת` does ("Sabbath 1a) sabbath 1b) day of atonement 1c) sabbath
 * year ..."). Requiring a bare "1)" sent those down the plain-prose path,
 * where the whole undivided outline reads as one over-long candidate full of
 * digits and is rejected - the entry then showed as unparsed despite listing
 * five perfectly good senses. Abbott-Smith entries are excluded because their
 * own "__" markers already parse, and letting the Hebrew outline loose on them
 * prepends debris to the senses they were getting.
 */
function hasHebrewOutline(raw: string): boolean {
  const text = stripSourceParentheticals(raw);

  if (/(?:^|\s)1\)/.test(text)) {
    return true;
  }

  return !raw.includes("__") && /(?:^|\s)1[a-z]+\d*\)/.test(text);
}

/**
 * Abbott-Smith entries too short to carry `__` sense markers, which is most of
 * the shorter ones: "ἀλίσγημα, -τος, τό (late ἀλισγέω, to pollute) pollution:
 * Act.15:20." The layout is always headword, inflections, an optional
 * etymology, an optional "[in LXX ...]" block, then the gloss, then a colon and
 * the citations - so the gloss is what is left of the head once the bracketed
 * apparatus is removed.
 *
 * Reading it as prose instead stranded the gloss: the comma inside "(late
 * ἀλισγέω, to pollute)" split the clause and left both halves behind an
 * unbalanced parenthesis.
 */
function extractAbbottSmithHeadGloss(raw: string): string[] {
  // Only Abbott-Smith is laid out this way. Without the script check the same
  // reading strips a Hebrew grammatical note down to its opening words -
  // "Verbal vav: joined to verb with no intervening prefix" became "Verbal vav".
  if (raw.includes("__") || !GREEK_SCRIPT.test(raw)) {
    return [];
  }

  // The first colon that is not inside a bracket group. Both the LXX block and
  // the etymology carry colons of their own, which is why depth is tracked.
  // Square brackets are tracked apart from parentheses, because LXX blocks
  // carry stray ")" ("[in LXX: Est.4:24 , Sir.33:27 ), 2Ma.5:25 ;]"); with one
  // shared count that stray closed the block early and `ἀργέω` was cut in the
  // middle of it, leaving "I" as its gloss. The colon of a "see:" pointer is
  // not the gloss's either.
  let parens = 0;
  let brackets = 0;
  let colonIndex = -1;

  for (let index = 0; index < raw.length; index += 1) {
    const character = raw[index];

    if (character === "[") {
      brackets += 1;
    } else if (character === "]") {
      brackets = Math.max(0, brackets - 1);
      parens = 0;
    } else if (character === "(") {
      parens += 1;
    } else if (character === ")") {
      parens = Math.max(0, parens - 1);
    } else if (character === ":" && parens === 0 && brackets === 0 && !/\bsee\s*$/i.test(raw.slice(Math.max(0, index - 6), index))) {
      colonIndex = index;
      break;
    }
  }

  if (colonIndex <= 0) {
    return [];
  }

  let head = raw.slice(0, colonIndex);

  // Innermost first: an LXX block can contain a parenthetical, so one pass
  // cannot see the outer brackets whole.
  for (let pass = 0; pass < 3; pass += 1) {
    const next = head.replace(/\([^()]*\)|\[[^\][]*]/g, " ");

    if (next === head) {
      break;
    }

    head = next;
  }

  return toGlossItems(cleanDefinitionText(head));
}

/**
 * The compact slash gloss STEPBible gives a sub-meaning row, which has no
 * outline for `extractHebrewPrefixGlosses` to anchor itself against:
 *
 *   ": calf/lamb/young(ANIMAL) A sub-meaning of ben (בֵּן ": child" H1121)
 *    § : descendant"
 *
 * Each "§" opens a further sub-meaning with a gloss of its own, so all of them
 * are collected rather than only the leading one.
 */
function extractCompactSlashGlosses(raw: string): string[] {
  const glosses: string[] = [];

  for (const match of raw.matchAll(/(?:^|§)\s*:\s*(\S+)/g)) {
    const token = match[1]
      // A trailing tag categorises the gloss without being part of it:
      // "young(ANIMAL)", "son(Belial)".
      .replace(/\([^)]*\)$/, "")
      .replace(/_/g, " ");

    for (const part of token.split("/")) {
      const gloss = tidyGloss(part);

      if (isGloss(gloss)) {
        glosses.push(gloss);
      }
    }
  }

  return glosses;
}

export function extractLexiconSenses(definition: string | null | undefined): string[] {
  if (typeof definition !== "string" || !definition.trim()) {
    return [];
  }

  const raw = definition;
  const candidates: string[] = [];

  if (hasHebrewOutline(raw)) {
    candidates.push(...extractHebrewPrefixGlosses(raw), ...extractHebrewSenses(raw));
  }

  if (raw.includes("__")) {
    candidates.push(...extractGreekPreamble(raw), ...extractGreekSenses(raw));
  }

  if (candidates.length === 0) {
    // A short Abbott-Smith entry is read by its layout first ("headword,
    // inflections, gloss: citations"), so its gloss leads: read only as plain
    // prose, a parenthetical such as "(form of ἐπιλήθω, to cause to forget)"
    // swallows the gloss after it, and `ἐπιλανθάνομαι` lost "to forget". The
    // prose reading still follows, for the further senses after the colon.
    candidates.push(...extractAbbottSmithHeadGloss(raw), ...toGlossItems(cleanDefinitionText(raw)));
  }

  // Formats the prose reading cannot see. Deliberately tried last: an entry
  // that already yields a sense never reaches here, so these cannot displace a
  // gloss that was working.
  if (candidates.length === 0) {
    candidates.push(...extractAbbottSmithHeadGloss(raw), ...extractCompactSlashGlosses(raw));
  }

  return dedupeGlosses(candidates);
}

/**
 * Some entries define a grammatical form rather than a word - pronominal
 * suffixes, articles, particles. They have no gloss to extract, but the entry
 * itself is the useful information, so it is shown as written.
 */
function describeGrammaticalEntry(raw: string): string | null {
  const cleaned = cleanDefinitionText(raw);

  if (!cleaned || cleaned.length > 200 || !GRAMMAR_PATTERN.test(cleaned)) {
    return null;
  }

  return cleaned.replace(/\s*[-–]\s*/g, " — ");
}

/**
 * STEPBible's brief gloss, tidied for display. It is written for translators:
 * alternatives joined by a slash ("I/we", "to praise/bless"), and on some
 * Hebrew rows the root's gloss, then the meaning of this particular form after
 * a colon ("eye: before(the eyes)"). The root's gloss leads; a form meaning
 * that says something different becomes a further sense.
 */
function formatBriefGloss(value: string | null | undefined): { headline: string; extra: string[] } | null {
  const text = collapse((value ?? "").replace(/_/g, " ").replace(/(\S)\(/g, "$1 ("));

  if (!text) {
    return null;
  }

  const [head, ...rest] = text.split(/:\s+/);
  const headline = head.trim();
  const form = rest.join(": ").trim();
  const bare = (gloss: string) => gloss.toLowerCase().replace(/^to\s+/, "");
  const extra = form && !bare(headline).includes(bare(form)) ? [form] : [];

  return headline ? { headline, extra } : null;
}

/** A secondary sense made only of function words ("with", "for") says nothing. */
function carriesMeaning(sense: string): boolean {
  return sense
    .split(/\s+/)
    .map((word) => word.replace(/[^A-Za-z]/g, "").toLowerCase())
    .some((word) => word.length > 1 && !SCORING_STOP_WORDS.has(word));
}

/**
 * Chooses what to show as the word's meaning, and how much to trust it.
 *
 * - `high`   a sense that the passage's own glosses agree with
 * - `medium` the word's general meaning, not checked against this passage
 * - `low`    nothing parsed cleanly; the entry is shown raw instead
 *
 * The order of preference: a parsed sense the passage corroborates (the
 * sense that applies here, which may not be the lexicon's first); then the
 * brief gloss, which STEPBible curates for every word and which is the only
 * reliable meaning for pronouns and particles, whose lexicon articles are
 * mostly notes on usage; then the parser's best guess.
 */
export function buildLexiconMeaning(
  definition: string | null | undefined,
  usageGlosses: UsageGloss[],
  briefGloss?: string | null,
): LexiconMeaning {
  const raw = typeof definition === "string" ? definition : "";
  const etymology = extractEtymology(raw);
  const senses = extractLexiconSenses(raw);
  const keywords = usageKeywords(usageGlosses);
  const brief = formatBriefGloss(briefGloss);

  // Proper nouns are named, not defined; the etymology is the meaning.
  if (etymology) {
    const description = extractProperNounDescription(raw);

    return {
      label: "Name",
      confidence: "high",
      headline: etymology,
      senses: dedupeGlosses(description).slice(0, MAX_SENSES),
      etymology,
    };
  }

  // When the passage uses one of the brief gloss's alternatives ("I/we" read
  // as "I"), that alternative is the meaning here.
  const briefInPassage = brief
    ? (brief.headline.split("/").map((part) => part.trim()).find((part) => part && glossScore(part, keywords) > 0) ?? null)
    : null;

  // The brief gloss as the headline, with the parsed senses beneath it.
  const fromBrief = (gloss: NonNullable<typeof brief>, others: string[]): LexiconMeaning => {
    const isCorroborated = briefInPassage !== null;
    const headline = briefInPassage ?? gloss.headline;
    const headlineKey = headline.toLowerCase().replace(/^to\s+/, "");

    return {
      label: isCorroborated ? "Meaning here" : "Core meaning",
      confidence: isCorroborated ? "high" : "medium",
      headline,
      senses: dedupeGlosses([...gloss.extra, ...others])
        .filter((sense) => sense.toLowerCase().replace(/^to\s+/, "") !== headlineKey)
        .slice(0, MAX_SENSES),
      etymology: null,
    };
  };

  if (senses.length === 0) {
    const grammatical = describeGrammaticalEntry(raw);

    if (brief) {
      return fromBrief(brief, grammatical ? [grammatical] : []);
    }

    if (grammatical) {
      return {
        label: "Grammatical form",
        confidence: "medium",
        headline: grammatical,
        senses: [],
        etymology: null,
      };
    }

    return {
      label: "Raw lexical entry",
      confidence: "low",
      headline: "No plain-language definition could be read from this entry.",
      senses: [],
      etymology: null,
    };
  }

  // Rank by agreement with usage, keeping document order as the tie-break so
  // the lexicon's own ordering still shows through when nothing corroborates.
  const ranked = senses
    .map((sense, order) => ({
      sense,
      order,
      score: glossScore(sense, keywords),
      // Only a multi-word clause can be a restriction; a bare preposition is
      // the definition itself, as for `פָּנֶה` ("before").
      isRestriction:
        DOMAIN_RESTRICTION_PATTERN.test(sense) && sense.trim().split(/\s+/).length > 1,
    }))
    .sort((left, right) => {
      if (left.score !== right.score) {
        return right.score - left.score;
      }

      // "of bodily sight" scopes the sense that follows it rather than being
      // one, so it yields to a real gloss such as "to see".
      if (left.isRestriction !== right.isRestriction) {
        return left.isRestriction ? 1 : -1;
      }

      return left.order - right.order;
    });

  const best = ranked[0];
  const isCorroborated = best.score > 0;

  // The brief gloss leads unless the passage confirms a parsed sense and not
  // the brief one: then the sense that applies here may be a later one.
  if (brief && (briefInPassage !== null || !isCorroborated)) {
    return fromBrief(brief, senses.filter(carriesMeaning));
  }

  // A bare function word earns the headline when usage corroborates it (`עִם`
  // really does mean "with"), but as a secondary sense it says nothing, so it
  // is dropped from the list.
  const secondary = senses.filter((sense) => sense !== best.sense && carriesMeaning(sense));

  return {
    label: isCorroborated ? "Meaning here" : "Core meaning",
    confidence: isCorroborated ? "high" : "medium",
    headline: best.sense,
    senses: secondary.slice(0, MAX_SENSES),
    etymology: null,
  };
}
