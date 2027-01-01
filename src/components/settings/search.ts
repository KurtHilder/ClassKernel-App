import { fold } from "../../tools/find";
import { CATALOGUE, ELSEWHERE, ElsewhereId, SECTIONS, Setting, SettingId, sectionOf, settingIds } from "./catalogue";

/** Settings that were found in one section, or what's on other pages, the best one first. */
export interface Found {
  title: string;
  settings: SettingId[];
  pages: ElsewhereId[];
}

/** "Levels (7 to 1)" is level, 7, to and 1: one or more of a thing is the same word. */
const wordsOf = (text: string) =>
  fold(text)
    .replace(/['’]/g, "")
    .split(/[^a-z0-9]+/)
    .filter(Boolean)
    .map((word) => word.replace(/(..)s$/, "$1"));

/** What may be typed with it, but doesn't say which setting is meant. */
const SAYS_NOTHING = new Set(wordsOf("how do I can a an the to is where change set setting add edit turn"));

/** An entry's texts, each with what a word is worth there. */
type Places = Array<readonly [text: string, worth: number]>;

const placesOf = (s: Setting): Places => [
  [s.name, 8],
  [s.words, 4],
  [(s.options ?? []).map(([, label]) => label).join(" "), 4],
  [sectionOf(s.in).name, 3],
  [s.line, 2],
  [s.more ?? "", 1],
];

/** How many of the words that were typed are in an entry, or are the start of a word of it, and what that's worth. A whole word is worth more: "sen" is a flag first, and only then "Sending". */
function fit(asked: string[], places: Places) {
  const texts = places.map(([text, worth]) => [wordsOf(text), worth] as const);
  const best = asked.map((word) =>
    Math.max(...texts.map(([words, worth]) => (words.includes(word) ? 2 * worth + 1 : words.some((w) => w.startsWith(word)) ? worth : 0))),
  );
  return { words: best.filter(Boolean).length, worth: best.reduce((sum, n) => sum + n, 0) };
}

/** The settings that every word fits, the group with the best one first. If there are none ("text size on the board"), then those that fit best. Nothing typed finds nothing. */
export function findSettings(query: string): Found[] {
  const typed = wordsOf(query);
  const telling = typed.filter((word) => !SAYS_NOTHING.has(word));
  const asked = telling.length > 0 ? telling : typed;
  const settings = settingIds().map((id) => ({ id, ...fit(asked, placesOf(CATALOGUE[id])) }));
  const pages = (Object.keys(ELSEWHERE) as ElsewhereId[]).map((id) => {
    const { name, where, words } = ELSEWHERE[id];
    return { id, ...fit(asked, [[name, 8], [words, 4], [where, 2]]) };
  });
  const all = [...settings, ...pages];
  const isWhole = all.some((e) => e.words === asked.length);
  const enough = Math.max(...all.map((e) => e.worth)) / 2;
  const bestFirst = <E extends { words: number; worth: number }>(from: E[]) =>
    from.filter((e) => e.worth > 0 && (isWhole ? e.words === asked.length : e.worth >= enough)).sort((a, b) => b.worth - a.worth);

  const groups = SECTIONS.map((section) => {
    const hits = bestFirst(settings.filter((e) => CATALOGUE[e.id].in === section.id));
    return { title: section.name as string, settings: hits.map((e) => e.id), pages: [] as ElsewhereId[], worth: hits[0]?.worth ?? 0 };
  });
  const away = bestFirst(pages);
  groups.push({ title: "On other pages", settings: [], pages: away.map((e) => e.id), worth: away[0]?.worth ?? 0 });
  return groups.filter((g) => g.worth > 0).sort((a, b) => b.worth - a.worth);
}
