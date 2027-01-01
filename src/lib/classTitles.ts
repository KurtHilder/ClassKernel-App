// The names that lists give to classes: "Class list: 10A PHSC (Mr P. Reed)",
// "Grade 10 A Physical Sciences 2027", "PHSC 10A".

import { ClassInfo } from "./types";

/** Words in small letters without accents or signs, one space between them: how headings and names of classes are compared. */
export const plain = (text: string): string =>
  text
    .normalize("NFKD")
    .replace(/[\p{M}'’`´]/gu, "")
    .replace(/\(s\)/gi, "s")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}#]+/gu, " ")
    .trim();

/** The names that a program gives a tab or a file itself, which say nothing about the class. */
export const isNoTitle = (text: string): boolean =>
  /^(?:sheet|blad|tab|table|worksheet|page|csv|data|book|untitled|export|students?|learners?|pupils?|class ?lists?|lists?|all|report|download|document|doc|file|scan|print|output|classes(?: and students)?)?[\s_()-]*\d*\)?$/i.test(text.trim());

/** The class that a title names: "Class list: 10A PHSC (Mr P. Reed)" → "10A PHSC". "" if it names none. */
export function classIn(title: string): string {
  let t = title.replace(/\s+/g, " ").trim();
  // "Class: Key L" says it's one, whatever it's called.
  const label = /(?:^|\b)(?:class ?(?:list|name|register)?|klas(?:lys)?|students|learners|pupils|group|set)\s*(?:for|of|:|-|–|vir)\s*:?\s*/i.exec(t);
  if (label) t = t.slice(label.index + label[0].length);
  t = t
    .replace(/^(?:class|klas) ?(?:list|lys)\s+/i, "")
    .replace(/\b\d{1,4}[-/.]\d{1,2}[-/.]\d{1,4}\b/g, "")
    .replace(/\s*[([](?:mr|mrs|ms|miss|dr|prof|mnr|mev|me|mej|teacher|educator)\b[^)\]]*[)\]]/i, "")
    .replace(/\s*[-–|,:]?\s*(?:\b(?:mr|mrs|ms|miss|dr|prof|mnr|mev|mej)\b\.? .*|\b(?:teacher|educator|onderwyser|room|venue|pupils|learners|students|total)\b\s*[:=-].*)$/i, "")
    .replace(/\s*(?:[([]\d+[)\]]|[([]?\b\d+\s*(?:pupils|learners|students|boys|girls|leerders)[)\]]?)\s*$/i, "")
    .replace(/^(?:(?:19|20)\d\d)\s*[-–:]\s*/, "")
    .replace(/^[\s\-–:|]+|[\s\-–:|]+$/g, "");
  if (!t || t.length > 45 || /\d{1,2}:\d\d|\d{5}|https?:|www\.|[;=]/.test(t)) return "";
  if (/\b(?:page|bladsy|term|kwartaal|test|toets|exam|printed|generated|total|totaal|week|cycle|period|of \d+|average|teacher|educator|date|january|february|march|april|may|june|july|august|september|october|november|december)\b/i.test(t)) return "";
  // A number by itself, "Boys 12", and the number of a page: "3 / 4".
  if (/^\d+$|^(?:boys|girls|males?|females?|count|number|seuns|meisies|aantal)\b\D*\d+$|^\d+ ?(?:\/|of|van) ?\d+$/i.test(t)) return "";
  return label || gradeIn(t) ? t : "";
}

/** The grade that the name of a class gives: "10A" → "10", "G08 - Key C" → "8". */
export function gradeIn(name: string): string {
  for (const m of name.matchAll(/\d+/g)) {
    const grade = Number(m[0]);
    // (Not the number of a set, nor what's behind a decimal point.)
    if (m[0].length <= 2 && grade >= 1 && grade <= 12 && !/(?:\b(?:set|group|block|line|class|section)\s*|\d[.,])$/i.test(name.slice(0, m.index))) return String(grade);
  }
  return /\bmatric/i.test(name) ? "12" : "";
}

/** The subjects, by how schools write them for short. */
const SUBJECTS: Array<[string, string]> = [
  ["Physical Sciences", "phsc|phys(?:ical)? ?sc(?:i(?:ences?)?)?|fisiese wetenskap(?:pe)?"],
  ["Natural Sciences", "ns|nsc|natsci|nat(?:ural)? ?sc(?:i(?:ences?)?)?|natuurwetenskap(?:pe)?"],
  ["Life Sciences", "lfsc|lisc|life ?sc(?:i(?:ences?)?)?|lewenswetenskap(?:pe)?"],
  ["Mathematical Literacy", "mlit|math(?:s|ematical)? ?lit(?:eracy)?"],
  ["Mathematics", "maths?|mathematics|wiskunde"],
];

export interface AboutClass {
  /** Without the subject, "Grade" and the year, where something's left then: "10A". */
  name: string;
  grade: string;
  subject: string;
  /** The year that it's a class of: "2027". */
  forYear: string;
  /** Whether it names all of a grade, not one of its classes: "Grade 10", "10 PHSC". */
  isGrade: boolean;
}

/** The patterns for each: whether a name has the subject in it, and where it can be left out ("10PHSC1" says nothing without it). */
const SUBJECT_IN = SUBJECTS.map(([called, codes]) => ({ called, has: new RegExp(`(?<!\\p{L})(?:${codes})(?!\\p{L})`, "iu"), whole: new RegExp(`(?<![\\p{L}\\d])(?:${codes})(?![\\p{L}\\d])`, "giu") }));

const known = new Map<string, AboutClass>();
/** What the name of a class says: "Grade 10A Physical Sciences 2027" is 10A, of 2027, with that subject. */
export function aboutClass(title: string): AboutClass {
  let about = known.get(title);
  if (!about) known.set(title, (about = read(title)));
  return about;
}
function read(title: string): AboutClass {
  const tidy = (t: string) => t.replace(/\(\s*\)/g, " ").replace(/\s+/g, " ").replace(/^[\s\-–:|,./]+|[\s\-–:|,./]+$/g, "");
  const forYear = /(?<!\d)20\d\d(?!\d)/.exec(title)?.[0] ?? "";
  const whole = tidy(title.replace(forYear || /$^/, " ").replace(/\b(?:class|klas) ?(?:list|lys)\b/gi, " "));
  const subject = SUBJECT_IN.find(({ has }) => has.test(whole));
  // "Grade 10 A" is 10A; "Grade 12 Physics" stays as it is.
  const short = (subject ? tidy(whole.replace(subject.whole, " ")) : whole).replace(/\b(?:grade|graad|gr)\b\.? ?(?=\d{1,2}(?: ?[A-Za-z]{1,2}\d?|[-.]\d)(?!\p{L}))/iu, "").replace(/\bgr(?=\d)/i, "").replace(/^(G?\d{1,2}) (?=[A-Za-z]$)/i, "$1");
  const isGrade = /^(?:g|gr|grade|graad|form)?\.? ?\d{1,2}s?$/i.test(short);
  return { name: short && !isGrade ? short : whole, grade: gradeIn(whole), subject: subject?.called ?? "", forYear, isGrade };
}

/** The names of classes as they're compared, whatever the subject and the year: "Grade 10 A" and "10a PHSC 2027" are one. */
export const classKey = (name: string): string =>
  plain(aboutClass(name).name)
    .replace(/ /g, "")
    .replace(/^(?:grade|graad|gr|g)(?=\d)/, "")
    .replace(/^0+(?=\d)/, "");

/** The year that a class made now is for: from November on, it's the next one. */
export const schoolYear = (today: string): string => {
  const [year, month] = today.split("-").map(Number);
  return String(month >= 11 ? year + 1 : year);
};

/** What a class in ClassKernel says of itself: its details first, and then its name. */
export const gradeOf = (c: ClassInfo): string => aboutClass(c.year).grade || aboutClass(c.name).grade;
export const subjectOf = (c: ClassInfo): string => aboutClass(c.name).subject || aboutClass(c.subject).subject;
export const yearOf = (c: ClassInfo): string => aboutClass(c.name).forYear;

/** Whether two of these can be the same as far as both are known. */
export const agree = (a: string, b: string): boolean => !a || !b || a === b;

/** A grade and a letter: "7B", "Grade 10 A". Not "10A/B", which is two classes. */
const GRADE_AND_LETTER = /(?:grade|graad|gr|g)?[ .]*0?(\d{1,2} ?[a-z]\d?)(?![\p{L}\d]| ?[^\p{L}\d ] ?\p{L}(?!\p{L}))/iu.source;
const AT_START = new RegExp(`^${GRADE_AND_LETTER}`, "iu");
const ANYWHERE = new RegExp(`(?<![\\p{L}\\d.,:/])${GRADE_AND_LETTER}`, "giu");
const short = (letter: string | undefined): string => letter?.replace(" ", "").toLowerCase() ?? "";

/** The grade and the letter that a name starts with: "7b" for "7B-Science", "" for "Key L" and "10A/B". */
export const letterOf = (name: string): string => short(AT_START.exec(aboutClass(name).name)?.[1]);
/** Whether two names can't be of one class: "10A" and "10B", but not "10A" and "Key L". */
export const isOtherClass = (a: string, b: string): boolean => letterOf(a) !== letterOf(b) && letterOf(a) !== "" && letterOf(b) !== "";

/** The first grade and letter anywhere in a text: "10a" for "PHSC10A (Lab 2)". */
export function letterIn(text: string): string {
  for (const m of text.replace(/(\p{L}{2})(?=\d)/gu, "$1 ").matchAll(ANYWHERE)) if (Number.parseInt(m[1], 10) >= 1 && Number.parseInt(m[1], 10) <= 12) return short(m[1]);
  return "";
}
