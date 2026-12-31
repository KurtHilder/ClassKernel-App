// What the columns of a class list hold: by their headings, which can have
// many names, and by what's in them.

import { gradeIn, plain } from "./classTitles";
import { NameOrder, orderOfColumns, orderOfNames, tidyName } from "./names";

/** What a column holds, as far as ClassKernel keeps it. */
export type Field = "last" | "first" | "name" | "adam" | "gender" | "class" | "flags" | "notes" | "id";

/** What a heading can say. Those that aren't a `Field` help to tell what the others are. */
type Kind = Field | "number" | "called" | "names" | "initials" | "register" | "grade" | "subject" | "room" | "other";

const WHO = "(?:pupil|learner|student|leerder|leerling)s?";
const NO = "(?:no|nr|num|number|nommer|id|code|#)";
const KINDS: Array<[Kind, string]> = [
  ["last", `(?:${WHO} )?(?:surnames?|sur name|last ?names?|family ?names?|van|familienaam|agternaam|sname|lname|last)`],
  ["name", `${WHO}(?: (?:full )?names?)?|names? of ${WHO}|naam van ${WHO}|(?:${WHO} )?(?:(?:sur|last) ?names?(?: and| en)? (?:first |full )?(?:names?|initials)|(?:first |full )?names?(?: and| en)? (?:sur|last) ?names?)|naam en van|van en (?:voor)?(?:naam|name|letters)`],
  ["called", `(?:${WHO} )?(?:preferred(?: (?:first )?names?)?|known as|call(?:ed|ing)?(?: name)?|nick ?names?|noem ?naam|roep ?naam|goes by|firstname)`],
  ["first", `(?:${WHO} )?(?:first ?names?|fore ?names?|given ?names?|fname|voor ?na(?:am|me)|naam|names?|first)`],
  ["names", `(?:${WHO} )?(?:full ?names?|full ?first(?: ?names?)?|all (?:first )?names|christian names?|second ?names?|middle ?names?|legal (?:first )?names?|volle name)`],
  ["initials", `(?:${WHO} )?(?:initials?|init|voorletters?)`],
  ["id", "student id"],
  ["adam", `adam(?: ${NO})?|(?:adm|admin|admission|administration|accession|acc|toelatings?)(?: ${NO})?|(?:${WHO}|school|access) ${NO}|${WHO} (?:adm|admin|admission|administration)(?: ${NO})?|id|toelatingsnommer|leerdernommer`],
  ["number", "#|no|nr|num|number|nommer|count|s n"],
  ["gender", "gender|sex|m f|b g|geslag|boy girl|male female"],
  ["register", "(?:reg|regis\\w*|home ?(?:room|class|form)|mentor|tutor|form class)(?: (?:class|cl|klas|group|gr|grp))?"],
  ["class", "class(?: ?(?:name|code|group|list|set))?|grade class|class grade|set|group|section|klas|(?:teaching|subject) (?:group|class|set)|course|division|div"],
  ["grade", "grade|gr|graad|year(?: group)?|std|form|level"],
  ["subject", "subjects?|vak|learning area"],
  ["room", "room|venue|lokaal|kamer"],
  ["flags", "flags?"],
  ["notes", "notes?|notas?"],
  [
    "other",
    "d ?o ?b|date of birth|birth ?da(?:te|y)|geboortedatum|age|ouderdom|e ?mail(?: address)?|(?:cell|(?:tele)?phone|tel|mobile)(?: ?(?:phone|no|number))?|contact(?: .*)?|address|adres|id (?:no|nr|number|nommer)|identity(?: number)?|exam(?:ination)? (?:no|nr|number)|lurits.*|" +
      "house|huis|race|ethnicity|(?:home )?language|(?:huis)?taal|religion|medical|allergies|mother|father|parents?|guardian|(?:.* )?(?:teacher|educator)|onderwyser|comments?|remarks?|opmerkings?|signature|signed|handtekening|marks?(?: \\d+)?|punt|total|totaal|average|percentage|symbol|rank|position|" +
      "present|absent|photo|status|pupil final|final year|(?:test|task|term|exam|week|cycle|quiz|prac(?:tical)?|assignment|toets) ?\\d+.*",
  ],
];
const IS_KIND = KINDS.map(([kind, words]): [Kind, RegExp] => [kind, new RegExp(`^(?:${words})$`)]);

/** What a heading says a column holds. */
export function kindOf(heading: string): Kind | null {
  // ("*" and "#" in front mark what has to be filled in, or can't be changed.)
  const known = (words: string) => (words.length < 45 ? IS_KIND.find(([, is]) => is.test(words))?.[0] : undefined) ?? null;
  const text = heading.replace(/^[*#]+(?=\w)/, "");
  // In two languages: "Surname / Van".
  return known(plain(text)) ?? text.split("/").map((t) => known(plain(t))).find((k) => k !== null) ?? null;
}

const isNameKind = (k: Kind | null): boolean => k === "last" || k === "first" || k === "name" || k === "called" || k === "names";

/**
 * Whether a row holds the headings of a list of students. Below others it has
 * to be plainer (`above`: those): some words that are headings are names too,
 * as Mark House's are.
 */
export function isHeadingRow(cells: string[], above: string[] = []): boolean {
  const filled = cells.filter(Boolean);
  const kinds = filled.map(kindOf);
  const known = kinds.filter((k) => k !== null).length;
  const isAgain = filled.filter((c) => above.some((a) => plain(a) === plain(c))).length > filled.length / 2;
  if (above.some(Boolean) && !isAgain && !(kinds.some(isNameKind) && known > 1)) return false;
  if (kinds.some(isNameKind)) return known === filled.length || (filled.length > 2 && known >= 2 && known >= filled.length / 4);
  // None that says where the names are, but this many others aren't a coincidence.
  return filled.length > 2 && known >= 2 && known >= filled.length / 2;
}

/** Whether a row of two has one heading that's known, over names: "Name", "Phys". */
export const isHalfHeading = (cells: string[]): boolean => {
  const filled = cells.filter(Boolean);
  return filled.length === 2 && filled.map(kindOf).some(isNameKind);
};

/** Where the names are, by the headings: the surname, and the first name or names. */
export const nameColumns = (headings: string[]): { last: number; first: number[] } => {
  const kinds = headings.map(kindOf);
  return { last: kinds.indexOf("last"), first: kinds.flatMap((k, i) => (k === "called" || k === "first" || k === "names" || k === "initials" ? [i] : [])) };
};

/** Whether a row holds the headings of a list of classes, without students. */
export const isClassHeadings = (cells: string[]): boolean => {
  const kinds = cells.filter(Boolean).map(kindOf);
  return kinds.length < 6 && kinds.includes("class") && kinds.some((k) => k === "grade" || k === "subject" || k === "room") && kinds.every((k) => k === "class" || k === "grade" || k === "subject" || k === "room");
};

// ---------- what a cell holds ----------

const GENDERS: Record<string, string> = { m: "M", male: "M", boy: "M", b: "M", manlik: "M", seun: "M", f: "F", female: "F", girl: "F", g: "F", vroulik: "F", meisie: "F", v: "F" };

/** "Male" and "boy" as "M", as ClassKernel writes it; anything else as it is. */
export const genderOf = (text: string): string => GENDERS[text.trim().toLowerCase()] ?? text.trim();

export const isYear = (t: string): boolean => /^(?:19|20)\d\d$/.test(t);
/** A number that a school gives a student: not a row's number, a year or an ID number. */
export const isSchoolNumber = (t: string): boolean => /^[A-Za-z]{0,3}[-/ ]?\d{3,9}$/.test(t) && !isYear(t);
/** What ClassKernel doesn't keep: ID numbers, phone numbers and e-mail addresses. */
export const isPrivate = (t: string): boolean => /^\d{13}$/.test(t.replace(/\s/g, "")) || /@/.test(t) || /^(?:\+27|0)[\d\s()-]{8,}$/.test(t);
export const isDate = (t: string): boolean => /^\d{1,4}[-/.]\d{1,2}[-/.]\d{1,4}$/.test(t) || /^\d{1,2} \p{L}{3,9} \d{2,4}$/u.test(t);

/** Words that stand on a list, but in no student's name. (Some that could: Page, Best and Adam aren't here.) */
const NOT_NAMES =
  /^(?:mr|mrs|ms|miss|mnr|mev|mej|dr|prof|dear|hi|hello|good (?:morning|afternoon|day)|regards|(?:kind|warm|best|many) (?:regards|wishes|thanks)|thanks?|thank you|beste|groete|dankie)\b|\b(?:bladsy|total|totals|totaal|teacher|educator|onderwyser|printed|generated|exported|report|list|lys|learners|pupils|students|leerders|boys|girls|class|klas|classes|grade|graad|register|subject|vak|school|skool|college|kollege|high|academy|department|term|kwartaal|sciences?|wetenskappe?|physics|chemistry|mathematics|maths?|biology|geography|english|afrikaans|average|gemiddeld|signature|date|datum|year|jaar|room|copyright|male|female|period|week|unknown|none|absent|present)\b/i;
const LABELS = /^(?:total|totals|totaal|mean|median|maximum|minimum|highest|lowest|teacher|educator|onderwyser|class|klas|grade|graad|subject|vak|school|skool|term|date|datum|printed|generated|signature|average|gemiddeld|boys|girls|learners|pupils|students|leerders|room|venue|dear|hi|hello|regards|(?:kind|warm|best|many) (?:regards|wishes|thanks))$/i;
/** Whether it says something about the list itself, in place of a surname: "Teacher", "Total". */
export const isLabel = (text: string): boolean => LABELS.test(tidyName(text));

/** "Mr Reed" isn't a first name. */
const TITLED = /^(?:mr|mrs|ms|miss|mnr|mev|mej|dr|prof)\b\.? /i;

/** Whether some text can be a name. */
export function isName(text: string): boolean {
  const t = tidyName(text);
  return /^[\p{L}\p{M}.'’`´\-, ()"]+$/u.test(t) && (t.match(/\p{L}/gu)?.length ?? 0) >= 2 && t.length <= 60 && t.split(" ").length <= 7;
}

/** Whether these are the surname and the first name (or the initials) of a student: "Page" and "English" can be then. */
export const areNames = (last: string, first: string): boolean => isName(last) && (isName(first) || /^\p{L}\.?$/u.test(first.trim())) && !isLabel(last) && !TITLED.test(first.trim());

/** The same for a line with nothing else on it, where it can also be a title. */
export const isNameAlone = (text: string): boolean => {
  const [last, first, ...more] = tidyName(text).split(",");
  return first !== undefined && more.length === 0 ? areNames(last, first) : isName(text) && !NOT_NAMES.test(text);
};

/** How many of the cells that are filled in are like this, from 0 to 1. */
export const share = (cells: string[], is: (cell: string) => boolean): number => {
  const filled = cells.filter(Boolean);
  return filled.length === 0 ? 0 : filled.filter(is).length / filled.length;
};

// ---------- what a column holds ----------

export interface Columns {
  /** What each column holds; "" is left out. */
  fields: Array<Field | "">;
  /** Columns that have a first name for a student with none in the column for it: all of the first names, say, where only some have a preferred one. */
  spare: number[];
  /** Whether whole names have the surname in front. */
  order: NameOrder;
  /** Whether it's plain which are the names, and which way round; it's a guess if not. */
  isSure: boolean;
  /** Where the class that they're registered in is, their grade and their subject: -1 if it isn't on the list. */
  register: number;
  grade: number;
  subject: number;
}

/**
 * What each column holds. `known` has the names (`fullKey`) and `ids` the ids
 * of the students who are in ClassKernel already.
 */
export function guessColumns(headings: string[], rows: string[][], known: Set<string>, ids: Set<string>): Columns {
  const width = Math.max(headings.length, ...rows.map((r) => r.length));
  const cells = Array.from({ length: width }, (_, k) => rows.map((r) => r[k] ?? ""));
  const filled = cells.map((c) => c.filter(Boolean));
  const kinds = cells.map((_, k) => kindOf(headings[k] ?? ""));
  const fields: Array<Field | ""> = cells.map(() => "");
  const spare: number[] = [];
  const take = (field: Field, k: number | undefined) => {
    if (k !== undefined && k >= 0 && !fields.includes(field) && !fields[k]) fields[k] = field;
  };
  const isFree = (k: number) => kinds[k] === null && !fields[k];
  const find = (is: (k: number) => boolean) => cells.findIndex((_, k) => is(k));
  /** The first column with this heading that has something in it. */
  const headed = (kind: Kind) => find((k) => kinds[k] === kind && filled[k].length > 0);
  const holdsNames = (k: number) => share(cells[k], isName) >= 0.7;

  // Names: what the headings say.
  const first = (["called", "first", "names", "initials"] as const).map(headed).filter((k) => k >= 0);
  if (headed("last") >= 0) {
    take("last", headed("last"));
    // What a student is called, before all of the first names. ("Surname" and "Learner": the other one.)
    take("first", first[0] ?? find((k) => kinds[k] === "name" && holdsNames(k)));
    spare.push(...first.slice(1));
  } else if (headed("name") >= 0) take("name", headed("name"));
  else if (first.length > 0) {
    // One column with the whole name; or the first name, with the surname under a heading that says nothing next to it.
    const beside = [first[0] + 1, first[0] - 1].find((k) => k in cells && isFree(k) && holdsNames(k));
    const isWhole = beside === undefined || share(cells[first[0]], (c) => c.includes(",")) > 0.5;
    take(isWhole ? "name" : "first", first[0]);
    if (!isWhole) take("last", beside);
  }
  const saysNames = fields.some(Boolean);

  // The number that the school gives, and ClassKernel's own id.
  const areNumbers = (k: number) => share(cells[k], isSchoolNumber) >= 0.8;
  const isUnique = (k: number) => new Set(filled[k]).size >= filled[k].length * 0.95;
  const id = headed("id");
  if (id >= 0) take(filled[id].some((c) => ids.has(c) || /^s-\w+$/.test(c)) ? "id" : "adam", id);
  take("adam", find((k) => kinds[k] === "adam" && filled[k].length > 0 && share(cells[k], isPrivate) < 0.5));
  if (!kinds.includes("adam")) take("adam", find((k) => (kinds[k] === "number" || (isFree(k) && (!saysNames || !headings[k]))) && areNumbers(k) && isUnique(k)));

  take("gender", headed("gender"));
  take("gender", find((k) => isFree(k) && filled[k].length > 1 && share(cells[k], (t) => /^(?:m|f|male|female|boy|girl)$/i.test(t)) >= 0.95));
  take("class", headed("class"));
  if (headed("register") < 0) {
    // Without a heading: short, and the same for many.
    const isShort = (t: string) => /^(?:g|gr\.?\s?)?\d{1,2}\s?[-.]?\s?[A-Za-z]{1,2}\d?$/i.test(t) && gradeIn(t) !== "";
    take("class", find((k) => isFree(k) && filled[k].length > 1 && share(cells[k], isShort) >= 0.9 && new Set(filled[k]).size <= Math.max(1, filled[k].length / 2)));
  }
  take("flags", headed("flags"));
  take("notes", headed("notes"));

  let isSure = saysNames;
  if (!saysNames) {
    // No heading says where the names are: the first two columns that have some. (Not the ones that say the same for many, unless there are no others: houses, say.)
    const all = cells.map((_, k) => k).filter((k) => isFree(k) && holdsNames(k) && filled[k].length > rows.length / 2);
    const varied = all.filter((k) => rows.length < 4 || new Set(filled[k]).size > rows.length / 3);
    const [a, b] = varied.length > 0 ? varied : all;
    if (a !== undefined && b !== undefined && share(cells[a], (c) => c.includes(",")) <= 0.5) {
      const score = orderOfColumns(cells[a], cells[b], known);
      isSure = Math.abs(score) >= 2;
      take(score >= 0 ? "last" : "first", a);
      take(score >= 0 ? "first" : "last", b);
    } else take("name", a);
  }
  let order: NameOrder = "last-first";
  const whole = fields.indexOf("name");
  if (whole >= 0) {
    const heading = plain(headings[whole] ?? "");
    const says = /(?:surname|last ?name|van)\b.*\b(?:names?|naam|initials|voorletters)$/.test(heading) ? 1 : /^(?:.* )?(?:names?|naam)\b.*\b(?:surnames?|last ?names?|van)$/.test(heading) ? -1 : 0;
    // Where most have a comma behind the surname, it's in front in the others as well.
    const commas = share(cells[whole], (c) => c.includes(",")) > 0.5 ? 2 : 0;
    const score = says * filled[whole].length * 4 + commas + orderOfNames(filled[whole], known);
    order = score > 0 ? "last-first" : "first-last";
    // (Somebody typed on their own is written as they're called: "Ben Baker".)
    isSure = Math.abs(score) >= 2 || (score < 0 && filled[whole].length === 1) || filled[whole].every((c) => c.includes(",") || !tidyName(c).includes(" "));
  }
  return { fields, spare, order, isSure, register: headed("register"), grade: headed("grade"), subject: headed("subject") };
}

// ---------- putting it right ----------

const isNameField = (f: Field | ""): boolean => f === "last" || f === "first" || f === "name";

/** The same columns, with surnames and first names the other way round. */
export const swapped = ({ fields, order }: Columns): Pick<Columns, "fields" | "order" | "isSure"> => ({
  fields: fields.map((f) => (f === "last" ? "first" : f === "first" ? "last" : f)),
  order: order === "last-first" ? "first-last" : "last-first",
  isSure: true,
});

/** The same columns, where one holds something else. A column that held that until now takes over from this one. */
export function withField({ fields, spare, isSure }: Columns, k: number, field: Field | ""): Pick<Columns, "fields" | "spare" | "isSure"> {
  const was = fields[k];
  const next = fields.map((f, i) => {
    if (i === k) return field;
    if (field && f === field) return was;
    // A name is in one column, or in two.
    return (field === "name" && (f === "last" || f === "first")) || ((field === "last" || field === "first") && f === "name") ? "" : f;
  });
  return { fields: next, spare: field === "name" ? [] : spare.filter((s) => s !== k), isSure: isSure || isNameField(was) || isNameField(field) };
}
