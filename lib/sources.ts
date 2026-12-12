/**
 * Every dataset Scholia is built on, with the licence it arrives under and the
 * part of the app it feeds. The credits page renders this list, so adding a
 * dataset to the corpus means adding a row here - attribution is a data change,
 * not a prose edit.
 *
 * Licence wording is taken from the headers shipped inside the data files
 * themselves and from each publisher's stated terms.
 */

export type LicenseId =
  | "public-domain"
  | "cc-by"
  | "cc-by-4"
  | "cc-by-sa-4"
  | "odbl"
  | "mixed-cc"
  | "permissive-oss";

export type License = {
  /** Short label shown on the badge. */
  label: string;
  /** Where the licence itself can be read. */
  href?: string;
  /** What the licence permits and demands, in plain English. */
  blurb: string;
};

export const LICENSES: Record<LicenseId, License> = {
  "public-domain": {
    label: "Public domain",
    blurb:
      "No copyright is claimed. Anyone may copy, change and republish the work for any purpose, including commercially, with no permission and no conditions.",
  },
  "cc-by": {
    label: "CC BY",
    href: "https://creativecommons.org/licenses/by/4.0/",
    blurb:
      "Creative Commons Attribution. Free to use, reshape and redistribute for any purpose, as long as the original maker is credited.",
  },
  "cc-by-4": {
    label: "CC BY 4.0",
    href: "https://creativecommons.org/licenses/by/4.0/",
    blurb:
      "Creative Commons Attribution 4.0 International. Free to use, reshape and redistribute for any purpose, as long as the original maker is credited and any changes are noted.",
  },
  "cc-by-sa-4": {
    label: "CC BY-SA 4.0",
    href: "https://creativecommons.org/licenses/by-sa/4.0/",
    blurb:
      "Creative Commons Attribution-ShareAlike 4.0. Same freedoms as CC BY, with one extra condition: anything built on top of the data has to be shared under the same licence.",
  },
  odbl: {
    label: "ODbL 1.0",
    href: "https://opendatacommons.org/licenses/odbl/1-0/",
    blurb:
      "Open Database Licence. The database is free to use and adapt with credit, and databases derived from it must be offered under the same licence.",
  },
  "mixed-cc": {
    label: "Various open licences",
    blurb:
      "A collection where each item carries its own licence - mostly Creative Commons, occasionally public domain. Credit is shown next to each item rather than in one blanket statement.",
  },
  "permissive-oss": {
    label: "MIT / Apache 2.0",
    blurb:
      "Standard permissive open-source licences. Free to use and modify, including in commercial products, with the copyright notice preserved.",
  },
};

export type SourceEntry = {
  id: string;
  /** Dataset name, as its publisher writes it. */
  name: string;
  /** Who made and maintains it. */
  steward: string;
  stewardHref: string;
  license: LicenseId;
  /** Where the data surfaces in Scholia. */
  usedFor: string;
  /** Anything a reuser genuinely needs to know beyond the licence label. */
  note?: string;
};

export type SourceGroup = {
  id: string;
  title: string;
  blurb: string;
  entries: SourceEntry[];
};

export const SOURCE_GROUPS: SourceGroup[] = [
  {
    id: "bible-text",
    title: "The biblical text",
    blurb: "The text of every verse Scholia shows, quotes and searches, in each translation offered.",
    entries: [
      {
        id: "bsb",
        name: "Berean Standard Bible (BSB)",
        steward: "Bible Hub / Berean Bible",
        stewardHref: "https://berean.bible/",
        license: "public-domain",
        usedFor:
          "Every verse shown in the reader, every verse quoted into a note, and the full-text search index.",
        note: "The Berean Bible texts were placed into the public domain on 30 April 2023, which is why a free project can carry a modern, readable translation at all. The Hebrew and Greek word study is aligned to it.",
      },
      {
        id: "kjv",
        name: "King James Version (KJV, 1769 text)",
        steward: "scrollmapper/bible_databases",
        stewardHref: "https://github.com/scrollmapper/bible_databases",
        license: "public-domain",
        usedFor: "Reading and quoting when the KJV is the chosen translation.",
        note: "Public domain everywhere except the United Kingdom, where the text is under Crown patent.",
      },
      {
        id: "web",
        name: "World English Bible (WEB)",
        steward: "eBible.org",
        stewardHref: "https://ebible.org/web/",
        license: "public-domain",
        usedFor: "Reading and quoting when the WEB is the chosen translation.",
        note: "The text is public domain; \"World English Bible\" is a trademark, and the text is shown unchanged.",
      },
      {
        id: "asv",
        name: "American Standard Version (ASV, 1901)",
        steward: "scrollmapper/bible_databases",
        stewardHref: "https://github.com/scrollmapper/bible_databases",
        license: "public-domain",
        usedFor: "Reading and quoting when the ASV is the chosen translation.",
      },
      {
        id: "lsg",
        name: "Louis Segond (LSG, 1910)",
        steward: "eBible.org",
        stewardHref: "https://ebible.org/",
        license: "public-domain",
        usedFor: "Reading and quoting in French.",
        note: "Its verse numbering differs from English Bibles in places (Psalm titles, some chapter breaks). Scholia realigns it to the BSB numbering; a few chapters where that cannot be done reliably are left out.",
      },
    ],
  },
  {
    id: "original-languages",
    title: "Hebrew, Greek and the lexicons",
    blurb:
      "Word-by-word original-language data behind the Lexicon tab: the underlying word, its dictionary entry, its grammar, and how references line up across traditions.",
    entries: [
      {
        id: "tahot",
        name: "TAHOT - Translators Amalgamated Hebrew Old Testament",
        steward: "STEP Bible, based on work at Tyndale House, Cambridge",
        stewardHref: "https://www.stepbible.org/",
        license: "cc-by-4",
        usedFor:
          "The Hebrew text of the Old Testament word by word, with prefixes and suffixes separated, disambiguated Strong's tags and ETCBC morphology.",
        note: "Based on the Leningrad Codex, with variants and translator-followed readings marked in the data.",
      },
      {
        id: "tagnt",
        name: "TAGNT - Translators Amalgamated Greek New Testament",
        steward: "STEP Bible, based on work at Tyndale House, Cambridge",
        stewardHref: "https://www.stepbible.org/",
        license: "cc-by-4",
        usedFor:
          "The Greek text of the New Testament word by word, with Strong's tagging and morphology.",
      },
      {
        id: "tbesh-tbesg",
        name: "TBESH & TBESG - Brief lexicons of Extended Strong's for Hebrew and Greek",
        steward: "STEP Bible, based on work at Tyndale House, Cambridge",
        stewardHref: "https://www.stepbible.org/",
        license: "cc-by-4",
        usedFor: "The short gloss and grammatical summary shown for each tagged word.",
        note: "The Hebrew brief lexicon is based on the Abridged BDB from Online Bible; its own header asks that permission be sought from Online Bible before those definitions are relied on in a project, and describes them as guidance only.",
      },
      {
        id: "tflsj",
        name: "TFLSJ - Translators Formatted full LSJ Bible lexicon",
        steward: "STEP Bible, based on work at Tyndale House, Cambridge",
        stewardHref: "https://www.stepbible.org/",
        license: "cc-by-4",
        usedFor:
          "The longer Greek dictionary entries, edited from Liddell-Scott-Jones by Tyndale House scholars.",
      },
      {
        id: "morphology",
        name: "TEHMC & TEGMC - Expansions of Hebrew and Greek morphology codes",
        steward: "STEP Bible, based on work at Tyndale House, Cambridge",
        stewardHref: "https://www.stepbible.org/",
        license: "cc-by-4",
        usedFor:
          "Turning terse morphology codes into readable grammar, so a parsing reads as words rather than letters.",
      },
      {
        id: "tvtms",
        name: "TVTMS - Translators Versification Traditions",
        steward: "STEP Bible, based on work at Tyndale House, Cambridge",
        stewardHref: "https://www.stepbible.org/",
        license: "cc-by-4",
        usedFor:
          "Reconciling chapter and verse numbers between the English, Hebrew, Latin and Greek traditions so a reference lands on the right verse.",
      },
    ],
  },
  {
    id: "cross-references",
    title: "Cross references",
    blurb: "The connections between one passage and another in the Cross references tab.",
    entries: [
      {
        id: "openbible-xrefs",
        name: "Cross references dataset",
        steward: "OpenBible.info",
        stewardHref: "https://www.openbible.info/labs/cross-references/",
        license: "cc-by",
        usedFor:
          "Every suggested cross reference, ordered by the community votes that come with the dataset.",
        note: "The votes are readers' opinions about how useful a link is, not a scholarly ranking.",
      },
    ],
  },
  {
    id: "geography",
    title: "Places and maps",
    blurb:
      "Identifying where a biblical place actually is, drawing it on a map, and illustrating it.",
    entries: [
      {
        id: "openbible-geo",
        name: "Bible geography data (ancient and modern places)",
        steward: "OpenBible.info",
        stewardHref: "https://www.openbible.info/geo/",
        license: "cc-by",
        usedFor:
          "Matching biblical place names to real locations, their coordinates, alternative identifications and the verses they appear in.",
        note: "Many identifications are disputed among scholars; the data records competing proposals and a confidence score rather than a single settled answer.",
      },
      {
        id: "osm",
        name: "OpenStreetMap",
        steward: "OpenStreetMap contributors",
        stewardHref: "https://www.openstreetmap.org/copyright",
        license: "odbl",
        usedFor:
          "The outlines of rivers, regions and settlements attached to many places, and the map tiles the Geography tab renders.",
      },
      {
        id: "wikimedia",
        name: "Photographs of biblical sites",
        steward: "Wikimedia Commons contributors",
        stewardHref: "https://commons.wikimedia.org/",
        license: "mixed-cc",
        usedFor: "The site photographs shown alongside places.",
        note: "Each photograph carries its own photographer credit and licence, shown with the image and linked back to its page on Wikimedia Commons.",
      },
    ],
  },
  {
    id: "people-events",
    title: "People, events and the timeline",
    blurb:
      "Who appears in a passage, when it happened, and the reference and background articles behind the History tab.",
    entries: [
      {
        id: "theographic",
        name: "Theographic Bible Metadata",
        steward: "Robert Rouse",
        stewardHref: "https://github.com/robertrouse/theographic-bible-metadata",
        license: "cc-by-sa-4",
        usedFor:
          "People, people groups, events, dates, the verse-by-verse links between them, and the timeline in the People, Events and History tabs.",
        note: "A ShareAlike dataset: anything built on it has to be shared under CC BY-SA 4.0 - see the note below on what that means here. The quoted Wikipedia articles carry the same condition.",
      },
      {
        id: "world-context",
        name: "Historical world context",
        steward: "Compiled for Scholia, with regnal dates checked against Wikidata",
        stewardHref: "https://www.wikidata.org/",
        license: "public-domain",
        usedFor:
          "The foreign rulers, world events and era background pieces in the History tab — who ruled Rome, Assyria, Babylon and Persia while a passage was unfolding.",
        note: "Names and dates are facts and carry no licence; the background prose was written for Scholia. Dates follow conventional scholarly chronology, which differs from the traditional chronology the verse dates use — which is why this material is attached to a whole era rather than pinned to a single verse.",
      },
      {
        id: "eastons",
        name: "Easton's Bible Dictionary (1897)",
        steward: "Matthew George Easton, via the Theographic dataset",
        stewardHref: "https://github.com/robertrouse/theographic-bible-metadata",
        license: "public-domain",
        usedFor: "The dictionary articles shown for people, places and terms.",
        note: "A nineteenth-century work. It is out of copyright, and also out of date in places - read it as a historical reference, not as current scholarship.",
      },
      {
        id: "wikipedia",
        name: "Wikipedia",
        steward: "Wikipedia contributors",
        stewardHref: "https://en.wikipedia.org/",
        license: "cc-by-sa-4",
        usedFor:
          "The quoted articles under “Outside the text” and “Texts from the same world” in the History tab - the empires, foreign rulers, cities, inscriptions and archaeology surrounding a passage.",
        note: "Each card quotes the opening of its article word for word and links back to the page and the revision quoted, so nothing here is a paraphrase. Which article is attached to which passage was decided by an automated process rather than by an editor: a language model proposed candidates and filtered them, but every candidate had to resolve to a real Wikidata entity with a real article or it was dropped, and the model wrote none of the text shown.",
      },
      {
        id: "wikidata",
        name: "Wikidata",
        steward: "Wikidata contributors",
        stewardHref: "https://www.wikidata.org/",
        license: "public-domain",
        usedFor:
          "Resolving a proposed article title to an actual entity before anything is quoted, and checking regnal dates for the world context.",
        note: "Wikidata releases its statements under CC0, which waives copyright entirely. It is used here as the check that turns a suggested search term into a citation: a term that names no real entity never reaches a reader.",
      },
    ],
  },
  {
    id: "software",
    title: "The software",
    blurb: "Scholia itself is built on open-source software.",
    entries: [
      {
        id: "oss",
        name: "Next.js, React, Tailwind CSS, Tiptap, Leaflet and Supabase's client libraries",
        steward: "Their respective maintainers and communities",
        stewardHref: "https://github.com/vercel/next.js",
        license: "permissive-oss",
        usedFor: "The website, the note editor and the maps.",
      },
    ],
  },
];
