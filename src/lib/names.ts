// The names on a class list: which part is the surname, however the list
// writes it ("van der Merwe, Pieter", "VAN DER MERWE Pieter", "Pieter van der
// Merwe"), and whether two names can be the same person's.

export interface FullName {
  first: string;
  last: string;
}

/** The small words that a surname can start with: "van der Merwe", "du Toit". */
const PREFIXES = new Set("van der den de du von zu ter ten la le da das dos di del della el al bin ibn st".split(" "));

export const isPrefix = (word: string): boolean => PREFIXES.has(word.toLowerCase());

/** First names that are common in South African schools: they show which way round a list has its names. */
const FIRST_NAMES = new Set(
  (
    "aaron abdul abigail adam adrian ahmed aidan aiden akhona alex alexander alistair amahle amogelang amy andile andre andrew aneesa angela angus anja anna anthony arno asanda ashley ayanda ayesha bandile ben benjamin bianca blake " +
    "boitumelo bokamoso bongani bradley brandon brendan brian bryan byron caitlin caleb calvin cameron carl carla charl charles charlotte chloe chris christiaan christian christopher clinton cobus cole colin connor craig dale damian " +
    "daniel danielle david declan deon derek desmond devon dineo divan dominic donovan duncan dylan edward elijah ella emily emma emmanuel enrique eric erin ethan eugene evan faith farhan fatima felix franco francois frederick gabriel " +
    "gareth gary gavin geoffrey gerhard gideon giovanni glen grace graeme graham grant greg gregory gugu hamish hannah hannes harry hassan heinrich hendrik henry ian ibrahim imraan isaac isabella ismail itumeleng ivan jack jaco jacob " +
    "jacobus jacques jaden jake james jamie jan jared jarrod jarryd jason jayden jean jenna jeremy jerome jesse jessica joao joel johan johannes john jonathan jonty jordan joseph josh joshua juan julia junaid justin kagiso karabo " +
    "katlego kayla keagan keanu keegan keenan keith kenneth kevin kgosi khanyi kian kiran kyle lance lebo lebogang lerato lesedi lethabo liam lindani lindokuhle lisa lloyd logan louis luca lucas luke lungelo luyanda lwazi lyle mandla " +
    "marcel marco marcus marius mark mathew matthew matthys max mbuso megan melusi mia michael michelle mlungisi mohamed mohammed morne mpho mthokozisi muhammad musa nadia naledi natasha nathan nathaniel neil neo nhlanhla nic nicholas " +
    "nicole nigel njabulo nkosinathi noah nomvula nosipho nqobile ntando nthabiseng oliver olivia onthatile oratile oscar owen palesa patrick paul peter philip phillip phumlani pierre pieter prince quinton rahul reece refilwe reinhard " +
    "reuben rhys riaan ricardo richard riley robert robin rohan ronan rorisang ruan ruben rudolf russell ryan sabelo sam samantha samkelo samuel sandile sanele sarah sbusiso scott sean sebastian sello shane shaun sibusiso sifiso simon " +
    "simphiwe siphamandla siphesihle sipho siyabonga siyanda stefan stephen steven stuart suhail tebogo tendai terrence thabang thabiso thabo thamsanqa thandeka thando thato themba theo theodore thomas tiaan tim timothy toby travis " +
    "trevor tristan troy tshepo tumelo tumi tyler tyrone unathi uzair victor vusi vuyo wade wandile warren wayne wesley wian wihan willem william xander xolani yaseen yolanda yusuf zac zachary zahra zaid zain zandile zanele zayd zinhle " +
    "ziyaad zoe zwelakhe"
  ).split(" "),
);

/** A name as it's compared: "Zoë-Ann O'Brien" and "zoe ann obrien" are the same. */
export const nameKey = (name: string): string =>
  name
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/ß/g, "ss")
    .replace(/ø/g, "o")
    .replace(/[^\p{L}]/gu, "");

const words = (text: string): string[] => text.split(/\s+/).filter(Boolean);

/** Whether a word is all in capitals; initials ("JP") don't say anything. */
const isCapitals = (word: string): boolean => (word.match(/\p{L}/gu)?.length ?? 0) > 2 && word === word.toUpperCase() && word !== word.toLowerCase();

/** One word of a name with its capitals where they belong: "O'REILLY" → "O'Reilly", "SMITH-JONES" → "Smith-Jones". */
function capitalised(word: string): string {
  // "AJ" and "JP" are initials; "BO" and "LI" are names.
  if (/^\p{Lu}{1,2}$/u.test(word) && !/^\p{L}[AEIOUY]$/u.test(word) && !isPrefix(word)) return word;
  return word
    .toLowerCase()
    .replace(/(^|[-'’.])(\p{L})/gu, (_, before: string, letter: string) => before + letter.toUpperCase())
    .replace(/^Mc(\p{L})/u, (_, letter: string) => `Mc${letter.toUpperCase()}`);
}

/** A name that's all in capitals, or has none, with those that it should have: "VAN DER MERWE" → "van der Merwe". */
export function withCapitals(name: string): string {
  if (!/\p{L}/u.test(name) || (name !== name.toUpperCase() && name !== name.toLowerCase())) return name;
  const all = words(name);
  return all.map((w, i) => (i < all.length - 1 && /^(van|der|den|de|du|von|zu|ter|ten|le|la|da|das|dos|di|del|della|bin|ibn)$/i.test(w) ? w.toLowerCase() : capitalised(w))).join(" ");
}

/** A name without what a list writes in front of it (a number, a dot), an e-mail address behind it, and spaces that aren't needed. */
export const tidyName = (text: string): string =>
  text
    .replace(/<[^<>]*@[^<>]*>/g, "")
    .replace(/^\s*(?:\d{1,3}\s*[.):\]-]?|[-–—•·*>])\s+/u, "")
    .replace(/\s+/g, " ")
    .replace(/\s+,/g, ",")
    .replace(/^[\s,;.]+|[\s,;:*#^†–—-]+$/g, "");

/** How many of the words at the start are the surname: "van der Merwe", "Janse van Rensburg", "Smith". */
function surnameWords(all: string[]): number {
  let n = 0;
  while (n < all.length - 2 && isPrefix(all[n])) n++;
  n++;
  // Another small word straight after it: the surname goes on.
  while (n < all.length - 2 && isPrefix(all[n])) {
    while (n < all.length - 2 && isPrefix(all[n])) n++;
    n++;
  }
  return n;
}

/** Whether a list has the surname in front, where it writes the whole name in one: `null` when nothing shows it. */
export type NameOrder = "last-first" | "first-last";

/** What a student is called, where a list says it: "Benjamin (Ben)", 'Benjamin "Ben"', "Johannes (JP)". Not "(SEN)". */
const CALLED = /\(\s*(\p{Lu}{2}|\p{Lu}[\p{L}'’-]*\p{Ll})\s*\)|"\s*(\p{Lu}{2}|\p{Lu}[\p{L}'’-]*\p{Ll})\s*"/u;

/** First names, or what the student is called where they say it. */
export const calledName = (first: string): string => {
  const called = CALLED.exec(first);
  return called?.[1] ?? called?.[2] ?? first;
};

/** A whole name in its two parts. */
export function splitName(text: string, order: NameOrder): FullName {
  let name = tidyName(text);
  const called = CALLED.exec(name);
  if (called) name = tidyName(name.replace(called[0], " "));
  const asCalled = (first: string) => (called ? (called[1] ?? called[2]) : first);

  const comma = name.indexOf(",");
  if (comma >= 0) return { last: name.slice(0, comma).trim(), first: asCalled(name.slice(comma + 1).replace(/,/g, " ").replace(/\s+/g, " ").trim()) };
  const all = words(name);
  if (all.length < 2) return { first: asCalled(called ? "" : name), last: called ? name : "" };
  // "ADAMS Liam", "Liam ADAMS": the capitals are the surname.
  const big = all.map((w) => isCapitals(w) || (isPrefix(w) && w === w.toUpperCase()));
  const from = big.indexOf(true);
  if (from >= 0 && big.includes(false) && all.some(isCapitals)) {
    const to = big.lastIndexOf(true) + 1;
    if (big.slice(from, to).every(Boolean) && (from === 0 || to === all.length)) {
      return { last: all.slice(from, to).join(" "), first: asCalled([...all.slice(0, from), ...all.slice(to)].join(" ")) };
    }
  }
  let n: number;
  if (order === "last-first") n = surnameWords(all);
  else {
    // The surname starts at its first small word, or is the last word. (There's always a first name before it.)
    n = all.findIndex((w, i) => i > 0 && i < all.length - 1 && isPrefix(w));
    if (n < 0) n = all.length - 1;
    // "Janse van Rensburg".
    if (n > 1 && /^jansen?$/i.test(all[n - 1])) n--;
    return { first: asCalled(all.slice(0, n).join(" ")), last: all.slice(n).join(" ") };
  }
  return { last: all.slice(0, n).join(" "), first: asCalled(all.slice(n).join(" ")) };
}

/** How much of a list is in alphabetical order, from 0 to 1. */
export function inOrderShare(keys: string[]): number {
  const all = keys.filter(Boolean);
  if (all.length < 2) return 0;
  return all.slice(1).filter((k, i) => k >= all[i]).length / (all.length - 1);
}

/** 1 for each name with a first name behind the surname, −1 for the other way round, and more where a small word shows it. */
function wayRound(front: string, back: string): number {
  const isFirst = (part: string) => words(part).some((w) => FIRST_NAMES.has(nameKey(w)));
  const starts = (part: string) => words(part).length > 1 && isPrefix(words(part)[0]);
  return (starts(front) ? 3 : 0) - (starts(back) ? 3 : 0) + (isFirst(back) ? 1 : 0) - (isFirst(front) ? 1 : 0);
}

/** What the order of a list says: lists go by surname. */
function sortedBy(front: string[], back: string[]): number {
  const [f, b] = [inOrderShare(front.map(nameKey)), inOrderShare(back.map(nameKey))];
  return front.length < 5 || Math.abs(f - b) < 0.25 || Math.max(f, b) < 0.85 ? 0 : (f > b ? 1 : -1) * front.length;
}

/** Which way round a list has its whole names: above 0 the surname is in front, below 0 the first name, and 0 is unknown. */
export function orderOfNames(names: string[], known: Set<string> = new Set()): number {
  const plain = names.map(tidyName).filter((n) => !n.includes(",") && words(n).length > 1);
  let score = 0;
  for (const n of plain) {
    const all = words(n);
    const [last, first] = [splitName(n, "last-first"), splitName(n, "first-last")];
    score += isPrefix(all[0]) ? 3 : 0;
    // ("Janse van Rensburg Ben" has one in the middle too.)
    score -= all.slice(1, -1).some(isPrefix) && !isPrefix(all[0]) && !/^jansen?$/i.test(all[0]) ? 3 : 0;
    score += wayRound("", all[all.length - 1]) + wayRound(all[0], "");
    score += (known.has(fullKey(last)) ? 3 : 0) - (known.has(fullKey(first)) ? 3 : 0);
  }
  return score + sortedBy(plain, plain.map((n) => splitName(n, "first-last").last));
}

/** The same for a list with the two parts in columns of their own: above 0 the surnames are in the first. */
export function orderOfColumns(front: string[], back: string[], known: Set<string> = new Set()): number {
  let score = 0;
  front.forEach((f, i) => {
    const b = back[i] ?? "";
    if (!f || !b) return;
    score += wayRound(f, b);
    score += (words(f).every(isCapitals) ? 1 : 0) - (words(b).every(isCapitals) ? 1 : 0);
    score += (known.has(fullKey({ last: f, first: b })) ? 3 : 0) - (known.has(fullKey({ last: b, first: f })) ? 3 : 0);
  });
  return score + sortedBy(front, back);
}

/** A whole name as it's compared. */
export const fullKey = ({ first, last }: FullName): string => `${nameKey(last)},${nameKey(first)}`;

/** A whole name without a sign of where the surname starts, with either part in front. */
export const inOnePiece = ({ first, last }: FullName): string[] => [nameKey(last + first), nameKey(first + last)].filter(Boolean);

/** How many letters have to change to make one of the other, as far as it's no more than `most`. */
function lettersApart(a: string, b: string, most: number): number {
  if (Math.abs(a.length - b.length) > most) return most + 1;
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  let before: number[] = [];
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) {
      next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      // Two letters that changed places are one mistake.
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) next[j] = Math.min(next[j], before[j - 2] + 1);
    }
    [before, row] = [row, next];
  }
  return row[b.length];
}

/** Whether two parts of a name are nearly the same: a letter or two apart, by how long they are. */
const isNearly = (a: string, b: string): boolean => {
  const most = Math.min(a.length, b.length) >= 8 ? 2 : Math.min(a.length, b.length) >= 4 ? 1 : 0;
  return a === b || lettersApart(a, b, most) <= most;
};

/** First names that go by a shorter one that isn't just their start. */
const SHORT: Record<string, string> = {
  bill: "william", will: "william", willem: "william", bob: "robert", rob: "robert", mike: "michael", mick: "michael", dick: "richard", rick: "richard", jim: "james", jimmy: "james",
  jack: "john", tony: "anthony", ted: "edward", ned: "edward", harry: "henry", hannes: "johannes", kobus: "jacobus", cobus: "jacobus", koos: "jacobus", piet: "pieter", hennie: "hendrik", hansie: "johannes",
  gert: "gerhard", fanie: "stephanus", tinus: "marthinus", kosie: "jacobus", drew: "andrew", sandy: "alexander", xander: "alexander", lex: "alexander", nick: "nicholas", kate: "katherine", liz: "elizabeth", beth: "elizabeth",
  peggy: "margaret", mo: "mohammed", bongi: "bongani", sbu: "sibusiso", sibu: "sibusiso", thabs: "thabo", siya: "siyabonga",
};

/** Whether two first names can be one person's: "Ben" and "Benjamin", "Jean Pierre" and "Jean", "B" and "Ben". */
function isShortFor(a: string, b: string): boolean {
  const [x, y] = [words(a).map(nameKey), words(b).map(nameKey)].map((w) => w.filter(Boolean));
  if (x.length === 0 || y.length === 0) return false;
  const isOne = (p: string, q: string) => p === q || SHORT[p] === q || SHORT[q] === p || (SHORT[p] !== undefined && SHORT[p] === SHORT[q]) || (Math.min(p.length, q.length) !== 2 && (p.startsWith(q) || q.startsWith(p)));
  // Any name of the one with any of the other: some go by their second name.
  return x.some((p) => y.some((q) => isOne(p, q)));
}

/** Whether two names that aren't the same can still be one person's: worth asking, never sure. */
export function mayBeSame(a: FullName, b: FullName): boolean {
  const [la, lb, fa, fb] = [nameKey(a.last), nameKey(b.last), nameKey(a.first), nameKey(b.first)];
  if (la && lb && isNearly(la, lb) && (isNearly(fa, fb) || isShortFor(a.first, b.first))) return true;
  // The two parts the wrong way round, or split in the wrong place: "Van" and "der Merwe Pieter".
  if (inOnePiece(a).some((name) => inOnePiece(b).includes(name))) return true;
  // Only one part known.
  return (!la || !lb || !fa || !fb) && `${la}${fa}` !== "" && (la + fa === lb || la + fa === fb || lb + fb === la || lb + fb === fa);
}
