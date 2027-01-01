// What an import would do: which class each list goes into, who is new there,
// who is in it already, and who isn't on the list any more. Nothing is changed
// here. The teacher sees the plan first, and settles what can't be known
// (`Choices`); then it's made once more, from the classes as they are by then,
// and carried out (store/importStudents.ts).

import { aboutClass, classKey } from "./classTitles";
import { FoundClass, Listed, flagsOf } from "./classList";
import { classNameTaken, safeClassName } from "./classNames";
import { newId } from "./id";
import { genderOf } from "./listColumns";
import { FullName, fullKey, inOnePiece, mayBeSame, nameKey } from "./names";
import { ClassInfo, Student, adamKey, byName } from "./types";
import { putBack } from "./undo";

/** The classes in ClassKernel, and who is in them: a class whose list can't be read just now has none here. */
export interface Classes {
  classes: ClassInfo[];
  students: Map<string, Student[]>;
}

/** What the teacher settled. The rest is as ClassKernel suggests it. */
export interface Choices {
  /** By the list of a class (`FoundClass.key`). */
  lists: Record<string, ListChoice>;
  /** Students put right, by their line (`Listed.key`), as are all of the following. */
  lines: Record<string, Partial<Listed>>;
  /** Lines that aren't imported. */
  skipped: ReadonlySet<string>;
  /** Who somebody is: a student in the class (their id), or "" for somebody new. */
  who: Record<string, string>;
  /** Who goes by the name on the list from now on. */
  renamed: ReadonlySet<string>;
  /** Who isn't the student with the same name in another class. */
  strangers: ReadonlySet<string>;
  /** Who is taken out of a class (`leaverKey`). */
  leaving: ReadonlySet<string>;
  /** Whether the names of new classes end in the year. */
  withYear?: boolean;
}

export interface ListChoice {
  isOut?: boolean;
  /** The class that it goes into; "" for a new one. */
  into?: string;
  name?: string;
  grade?: string;
  subject?: string;
  room?: string;
}

export const NO_CHOICES: Choices = { lists: {}, lines: {}, skipped: new Set(), who: {}, renamed: new Set(), strangers: new Set(), leaving: new Set() };

export const leaverKey = (className: string, studentId: string): string => `${className}|${studentId}`;

/** Somebody on a list. */
export interface StudentPlan {
  line: Listed;
  /**
   * new: comes into the class; changed: is in it, with details that change;
   * same: is in it, and nothing changes; ask: may be one of `maybe`; twice:
   * is on another list for this class as well; skipped: isn't imported.
   */
  what: "new" | "changed" | "same" | "ask" | "twice" | "skipped";
  /** As they'll be in the class. */
  student: Student;
  /** As they are in it now. */
  now: Student | null;
  /** The details that change. */
  changed: string[];
  /** What the list calls them, if ClassKernel has another name. */
  otherName: string;
  maybe: Student[];
  /** The class that they were in before, and what comes along from there. `isSure`: the number says so, not the name alone. */
  before: { className: string; brought: string[]; isSure: boolean } | null;
  /** Classes of the same grade that they're still in. */
  alsoIn: Array<{ className: string; student: Student }>;
}

/** The list of a class. */
export interface ClassPlan {
  list: FoundClass;
  isOut: boolean;
  /** The class as it'll be. */
  info: ClassInfo;
  isNew: boolean;
  /** Its details that change: "Room". */
  changed: string[];
  students: StudentPlan[];
  /** Who is in the class, and not on the list. */
  missing: Student[];
  /** Nearly everybody is in the class twice, and the list is for one of each: the others are among the `missing`. */
  isTwice: boolean;
  /** Why it can't be imported yet: "" if it can. */
  problem: string;
  /** What is worth a second look. */
  warning: string;
}

const nameOf = (s: Student): FullName => ({ first: s.firstName, last: s.lastName });
export const callName = (name: FullName): string => [name.first, name.last].filter(Boolean).join(" ");

/** What names and numbers are compared by, kept for as long as the student is the same: there can be years of classes. */
interface Keys {
  name: string;
  surname: string;
  number: string;
  inOnePiece: string[];
}
const keys = new WeakMap<Listed | Student, Keys>();
function keyOf(x: Listed | Student): Keys {
  let key = keys.get(x);
  if (!key) {
    const name = "last" in x ? x : nameOf(x);
    keys.set(x, (key = { name: fullKey(name), surname: nameKey(name.last), number: adamKey(x.adamNo), inOnePiece: inOnePiece(name) }));
  }
  return key;
}
const isSameName = (l: Listed, s: Student): boolean => keyOf(l).name === keyOf(s).name && keyOf(l).name !== ",";
/** Whether both have a number from the school, and it isn't the same one. */
const isOtherNumber = (l: Listed, s: Student): boolean => keyOf(l).number !== "" && keyOf(s).number !== "" && keyOf(l).number !== keyOf(s).number;
/** Whether they have the same number. Somebody who has nothing of the name isn't meant, though: then one of the numbers is wrong. */
const isSameNumber = (l: Listed, s: Student): boolean =>
  keyOf(l).number !== "" && keyOf(l).number === keyOf(s).number && (isSameName(l, s) || nameKey(l.last) === nameKey(s.lastName) || nameKey(l.first) === nameKey(s.firstName) || mayBeSame(l, nameOf(s)));
const isSameId = (l: Listed, s: Student): boolean => l.id !== "" && l.id === s.id;

// ---------- which class ----------

/** The year that a class made now is for: from November on, it's the next one. */
export const schoolYear = (today: string): string => {
  const [year, month] = today.split("-").map(Number);
  return String(month >= 11 ? year + 1 : year);
};

const gradeOf = (c: ClassInfo): string => aboutClass(c.year).grade || aboutClass(c.name).grade;
/** Whether two of these can be the same as far as both are known. */
const agree = (a: string, b: string): boolean => !a || !b || a === b;

interface Listing extends FoundClass {
  about: ReturnType<typeof aboutClass>;
  /** The name is exactly the class's: it's ClassKernel's own workbook. */
  isExact: boolean;
}

const gradeOnList = (list: Listing): string => aboutClass(list.grade).grade || list.about.grade;
const subjectOnList = (list: Listing): string => aboutClass(list.subject).subject || list.about.subject;

/** Whether it's plainly the same student. */
const isOne = (l: Listed, s: Student): boolean => isSameId(l, s) || isSameNumber(l, s) || (isSameName(l, s) && !isOtherNumber(l, s));
/** Whether it's the same name, but for which part is the surname: older versions took some lists the wrong way round. */
export const isTurned = (l: Listed, s: Student): boolean => !isSameName(l, s) && keyOf(l).inOnePiece.some((name) => keyOf(s).inOnePiece.includes(name));
/** How many on the list are in the class, or may be: "Matt" and "Matthew" are asked about one by one, but say together which class it is. */
const inCommon = (lines: Listed[], students: Student[]): number =>
  lines.filter((l) => students.some((s) => isOne(l, s) || (!isOtherNumber(l, s) && (isTurned(l, s) || (keyOf(l).surname === keyOf(s).surname && mayBeSame(l, nameOf(s))))))).length;

/** The grade and the letter that a name starts with: "7b" for "7B-Science", "" for "Key L" and "10A/B". */
const letterOf = (name: string): string => /^(?:grade|graad|gr|g)?[ .]*0?(\d{1,2} ?[a-z]\d?)(?![\p{L}\d]| ?[^\p{L}\d ] ?\p{L}(?!\p{L}))/iu.exec(aboutClass(name).name)?.[1].replace(" ", "").toLowerCase() ?? "";
/** Whether two names can't be of one class: "10A" and "10B", but not "10A" and "Key L". */
const isOtherClass = (a: string, b: string): boolean => letterOf(a) !== letterOf(b) && letterOf(a) !== "" && letterOf(b) !== "";

const sameSpaces = (text: string): string => text.replace(/\s+/g, " ").trim();

/** The class that a list goes into, if it's plain from who is in it or from its name; "" for a new one. */
function classFor(list: Listing, now: Classes, today: string, openClass: string | null, isOnly: boolean): string {
  if (list.isExact) return now.classes.find((c) => sameSpaces(c.name).toLowerCase() === (list.title || (openClass ?? "")).toLowerCase())?.name ?? "";
  // (Not the rows that nobody's name is in yet, and nobody twice.)
  const studentsOf = (c: ClassInfo) => {
    const students = (now.students.get(c.name) ?? []).filter((s) => keyOf(s).inOnePiece.length > 0);
    return eachOnce(students) ?? students;
  };
  const yearOf = (c: ClassInfo) => aboutClass(c.name).forYear;
  /** Those that it can be, as far as the names say. */
  const possible = now.classes.filter(
    (c) => !c.archived && agree(gradeOf(c), gradeOnList(list)) && agree(yearOf(c), list.about.forYear) && agree(aboutClass(c.name).subject, list.about.subject) && !isOtherClass(c.name, list.title),
  );
  const year = list.about.forYear || schoolYear(today);
  const isCalled = (c: ClassInfo) => list.title !== "" && classKey(c.name) === classKey(list.title);
  const isNamed = (c: ClassInfo) => isCalled(c) && agree(yearOf(c), year);
  const isSameSubject = (c: ClassInfo) => agree(aboutClass(c.name).subject || aboutClass(c.subject).subject, subjectOnList(list));
  const named = possible.filter((c) => isNamed(c) && isSameSubject(c)).sort((a, b) => yearOf(b).localeCompare(yearOf(a)));

  // It was opened from a class that nobody is in yet: that's the one, unless the list has the name of another.
  const open = isOnly ? possible.find((c) => c.name === openClass) : undefined;
  if (open && studentsOf(open).length === 0 && (isNamed(open) || named.length === 0)) return open.name;

  // Mostly the same students: that's the class, whatever the list calls it. For one that has the class's name, or none, fewer will do.
  // (A few names without one are for the class that's open, though. And a class of a year that's over isn't meant, unless the list has its name.)
  const isShort = isOnly && !!openClass && !list.title;
  const isOver = (c: ClassInfo) => yearOf(c) !== "" && yearOf(c) < today.slice(0, 4);
  const shared = possible
    .filter((c) => !isOver(c) || isCalled(c) || c === open)
    .map((c) => {
      const [common, size] = [inCommon(list.students, studentsOf(c)), studentsOf(c).length];
      const [isMostOfClass, isMostOfList] = [common >= size / 2, common >= list.students.length / 2];
      const isAlike = !list.title || isCalled(c);
      return { of: c, common, share: common / size, isIt: isMostOfClass && isMostOfList ? true : isAlike && (isMostOfClass || (isMostOfList && common > 2 && !isShort)) };
    })
    .filter((c) => c.common > 0 && c.isIt)
    .sort((a, b) => b.common - a.common);
  // (The one that it was opened from, unless another has more of its students on the list.)
  const its = shared.find((c) => c.of === open && c.share >= shared[0].share) ?? shared[0];
  if (its) return its.of.name;

  // The same name: the class that has the year in it as well, or one that's still empty. One with other students in it can be last year's.
  const byName = named.find((c) => yearOf(c) === year || studentsOf(c).length === 0);
  if (byName) return byName.name;
  return open && (list.title === "" || isNamed(open) || (!list.about.grade && !now.classes.some(isNamed))) ? open.name : "";
}

/** What all of these have in common, if they do: the one subject, or room, of a teacher's classes. */
const theOne = (values: string[]): string => {
  const [first = "", ...others] = values.filter(Boolean);
  return others.every((v) => v === first) ? first : "";
};
/** Grades with the same subjects: 8 and 9 (Natural Sciences), and 10 to 12 (Physical Sciences). */
const phaseOf = (grade: string): string => (Number(grade) >= 10 ? "10 to 12" : grade && "up to 9");

/** What a new class for a list is called, as long as the teacher doesn't name it: "" if the list doesn't say. */
function nameFor(list: Listing, year: string, isTaken: (name: string) => boolean): string {
  if (list.isExact || !list.title) return safeClassName(list.title);
  const withYear = (name: string) => safeClassName([name, year].filter(Boolean).join(" "));
  // (With its subject, if it's another one's name without it.)
  const names = [list.about.name, list.title.replace(list.about.forYear, "").replace(/\s+/g, " ").trim()].map(withYear);
  let free = names.find((name) => !isTaken(name));
  for (let n = 2; !free; n++) if (!isTaken(`${names[0]} (${n})`)) free = `${names[0]} (${n})`;
  return free;
}

/** A new class for a list. What it doesn't say is as in the teacher's other classes (`others`), if they all have the same. */
function newClass(list: Listing, choice: ListChoice, others: Array<Pick<ClassInfo, "year" | "subject" | "room">>, name: string): ClassInfo {
  const grade = choice.grade ?? (gradeOnList(list) || aboutClass(name).grade);
  const known = aboutClass(list.subject).subject || list.subject || list.about.subject;
  return {
    name,
    year: grade,
    subject: choice.subject ?? (known || (list.isExact ? "" : theOne(others.filter((c) => phaseOf(c.year) === phaseOf(grade)).map((c) => c.subject)))),
    room: choice.room ?? (list.room || (list.isExact ? "" : theOne(others.map((c) => c.room)))),
    notes: "",
    archived: false,
    color: "",
  };
}

// ---------- who is who ----------

/**
 * The students of a class that has nearly everybody in it twice, each once:
 * the one of the two with more details, or the first. (Older versions did
 * that with a list that was imported again.) Null for any other class.
 */
function eachOnce(present: Student[]): Student[] | null {
  const details = (s: Student) => DETAILS.filter(([key]) => s[key]).length;
  const best = new Map<string, Student>();
  for (const s of present) {
    // (Rows that nobody's name is in yet aren't one student.)
    const name = keyOf(s).inOnePiece.length > 0 ? keyOf(s).name : s.id;
    const known = best.get(name);
    if (!known || details(s) > details(known)) best.set(name, s);
  }
  return present.length > 3 && best.size <= present.length * 0.6 ? [...best.values()] : null;
}

/** Who of a class each line is: a student, those whom it may be, or nobody. */
function whoIsWho(lines: Listed[], present: Student[], who: Choices["who"]): Map<string, { student: Student; isById: boolean } | { maybe: Student[] }> {
  const free = new Set(present);
  const found = new Map<string, { student: Student; isById: boolean } | { maybe: Student[] }>();
  const pass = (is: (l: Listed, s: Student) => boolean, isById = false) => {
    for (const l of lines) {
      const same = found.has(l.key) || who[l.key] === "" ? [] : [...free].filter((s) => is(l, s));
      if (same.length !== 1) continue;
      found.set(l.key, { student: same[0], isById });
      free.delete(same[0]);
    }
  };
  pass((l, s) => who[l.key] === s.id);
  pass(isSameId, true);
  pass(isSameNumber);
  pass((l, s) => isSameName(l, s) && !isOtherNumber(l, s));
  for (const l of lines) {
    if (found.has(l.key) || who[l.key] === "") continue;
    // The same name with another number, the same number with another name, or nearly the same name.
    const maybe = [...free].filter((s) => isSameName(l, s) || (keyOf(l).number !== "" && keyOf(l).number === keyOf(s).number) || (!isOtherNumber(l, s) && mayBeSame(l, nameOf(s))));
    if (maybe.length > 0) found.set(l.key, { maybe });
  }
  return found;
}

type Detail = "lastName" | "firstName" | "adamNo" | "gender" | "flags" | "notes";
export const DETAILS: Array<[Detail, string]> = [
  ["lastName", "Surname"],
  ["firstName", "First name"],
  ["adamNo", "Adam number"],
  ["gender", "Gender"],
  ["flags", "Flags"],
  ["notes", "Notes"],
];

/** A student with what the list says about them; what it leaves out stays as it is. */
function updated(student: Student, line: Listed, withName: boolean): { student: Student; changed: string[] } {
  const says: Record<Detail, string> = {
    lastName: withName ? line.last : "",
    firstName: withName ? line.first : "",
    // (Only written differently: "00123" and "123", "Male" and "M".)
    adamNo: keyOf(line).number === keyOf(student).number ? "" : line.adamNo,
    gender: line.gender === genderOf(student.gender) ? "" : line.gender,
    flags: line.flags === flagsOf(student.flags) ? "" : line.flags,
    notes: line.notes,
  };
  const changes = DETAILS.filter(([key]) => says[key] && says[key] !== sameSpaces(student[key]));
  return { student: { ...student, ...Object.fromEntries(changes.map(([key]) => [key, says[key]])) }, changed: changes.map(([, label]) => label) };
}

interface InClass {
  info: ClassInfo;
  student: Student;
}

/** Finds the same student in the teacher's other classes, the latest class first. `isSure`: not by the name alone. */
function findElsewhere(now: Classes): (line: Listed, into: ClassInfo) => { others: InClass[]; isSure: boolean } {
  const year = (c: ClassInfo) => aboutClass(c.name).forYear;
  const index = new Map<string, InClass[]>();
  const add = (key: string, entry: InClass) => index.set(key, [...(index.get(key) ?? []), entry]);
  for (const info of [...now.classes].sort((a, b) => Number(a.archived) - Number(b.archived) || year(b).localeCompare(year(a)) || b.name.localeCompare(a.name))) {
    for (const student of now.students.get(info.name) ?? []) {
      add(`id ${student.id}`, { info, student });
      add(`number ${keyOf(student).number}`, { info, student });
      add(`name ${keyOf(student).name}`, { info, student });
    }
  }
  return (line, into) => {
    // Nobody goes down a grade.
    const all = (key: string) => (index.get(key) ?? []).filter(({ info }) => info.name !== into.name && !(Number(gradeOf(info)) > Number(gradeOf(into))));
    const sure = [...all(`id ${line.id}`), ...all(`number ${keyOf(line).number}`).filter(({ student: s }) => s.id !== line.id && isSameNumber(line, s))];
    if (sure.length > 0) return { others: sure, isSure: true };
    // By the name, only if there's just one with it.
    const named = all(`name ${keyOf(line).name}`).filter(({ student: s }) => isSameName(line, s) && !isOtherNumber(line, s));
    const numbers = new Set(named.map(({ student }) => keyOf(student).number).filter(Boolean));
    const isOnlyOne = numbers.size <= 1 && new Set(named.map(({ info }) => info.name)).size === named.length;
    return { others: isOnlyOne ? named : [], isSure: false };
  };
}

/** Whether somebody in this class can't be in that one as well: they're of the same grade, year and subject. */
function isInstead(other: ClassInfo, into: ClassInfo, hasStudents: boolean): boolean {
  const [a, b] = [aboutClass(other.name), aboutClass(into.name)];
  const [x, y] = [gradeOf(other), gradeOf(into)];
  return !other.archived && agree(a.forYear, b.forYear) && agree(other.subject.toLowerCase(), into.subject.toLowerCase()) && (x && y ? x === y : hasStudents);
}

// ---------- the plan ----------

const count = (n: number, one: string, many = `${one}s`): string => `${n} ${n === 1 ? one : many}`;

/**
 * What an import of these lists would do. `isExact`: they come from
 * ClassKernel's own workbook. `openClass`: the class whose page it was opened
 * from.
 */
export function planImport(lists: FoundClass[], now: Classes, choices: Choices, today: string, { isExact = false, openClass = null as string | null } = {}): ClassPlan[] {
  const listings = lists.map((l): Listing => ({ ...l, students: l.students.map((s) => (choices.lines[s.key] ? { ...s, ...choices.lines[s.key] } : s)), about: aboutClass(l.title), isExact }));
  const choiceFor = (l: Listing): ListChoice => choices.lists[l.key] ?? {};
  const goesInto = new Map(listings.map((l) => [l, classNameTaken(choiceFor(l).into ?? classFor(l, now, today, openClass, listings.length === 1), now.classes)]));
  const newOnes = listings.filter((l) => !goesInto.get(l) && !choiceFor(l).isOut);

  const withYear = choices.withYear ?? yearByItself(newOnes, now, today);
  const names = [...now.classes.map((c) => c.name), ...newOnes.map((l) => safeClassName(choiceFor(l).name ?? ""))].map((n) => n.toLowerCase());
  // The teacher's other classes, with the new ones as far as they've been filled in.
  const others = [
    ...now.classes.filter((c) => !c.archived).map((c) => ({ of: null, year: gradeOf(c), subject: c.subject, room: c.room })),
    ...newOnes.map((l) => ({ of: l, year: choiceFor(l).grade ?? gradeOnList(l), subject: choiceFor(l).subject ?? "", room: choiceFor(l).room ?? "" })),
  ];
  const infoFor = (l: Listing): ClassInfo => {
    const [existing, choice] = [goesInto.get(l), choiceFor(l)];
    if (existing) return isExact ? { ...existing, year: l.grade || existing.year, subject: l.subject || existing.subject, room: l.room || existing.room } : existing;
    // (10A for physics and 10A for maths are told apart by the subject.)
    const isTwin = newOnes.some((o) => o !== l && classKey(o.title) === classKey(l.title) && o.about.subject !== l.about.subject);
    const about = isTwin ? { ...l.about, name: l.title.replace(l.about.forYear, "").trim() } : l.about;
    const name = nameFor({ ...l, about }, withYear ? l.about.forYear || schoolYear(today) : "", (n) => names.includes(n.toLowerCase()));
    if (choice.name === undefined && !choice.isOut) names.push(name.toLowerCase());
    return newClass(l, choice, others.filter((o) => o.of !== l), safeClassName(choice.name ?? name));
  };

  const elsewhere = findElsewhere(now);
  /** By class, as more than one list can go into it: who comes in, who is on a list, and who may be. */
  const seen = new Map<string, { coming: StudentPlan[]; listed: Set<string>; asked: Set<string> }>();
  const seenIn = (className: string) => {
    const known = seen.get(className.toLowerCase()) ?? { coming: [], listed: new Set(), asked: new Set() };
    seen.set(className.toLowerCase(), known);
    return known;
  };
  const plans = listings.map((list): ClassPlan => {
    const [existing, info, isOut] = [goesInto.get(list), infoFor(list), !!choiceFor(list).isOut];
    const present = existing ? (now.students.get(existing.name) ?? []) : [];
    const here = isOut ? { coming: [], listed: new Set<string>(), asked: new Set<string>() } : seenIn(info.name);
    const once = eachOnce(present);
    const found = whoIsWho(list.students.filter((l) => !choices.skipped.has(l.key)), once ?? present, choices.who);
    const students = list.students.map((line): StudentPlan => {
      const none = { line, now: null, changed: [], otherName: "", maybe: [], before: null, alsoIn: [] };
      const fresh: Student = { id: `new-${line.key}`, firstName: line.first, lastName: line.last, adamNo: line.adamNo, gender: line.gender, flags: line.flags, notes: line.notes };
      if (choices.skipped.has(line.key)) return { ...none, what: "skipped", student: fresh };
      const match = found.get(line.key);
      if (match && "maybe" in match) {
        for (const s of match.maybe) here.asked.add(s.id);
        return { ...none, what: "ask", student: fresh, maybe: match.maybe };
      }
      if (match) {
        const { student, isById } = match;
        if (here.listed.has(student.id)) return { ...none, what: "twice", student, now: student };
        here.listed.add(student.id);
        const next = updated(student, line, isById || choices.renamed.has(line.key));
        const isOther = !isById && !!line.first && !!line.last && !isSameName(line, student);
        return { ...none, what: next.changed.length > 0 ? "changed" : "same", now: student, ...next, otherName: isOther ? callName(line) : "" };
      }
      const twin = here.coming.find((p) => isOne(line, p.student));
      if (twin) return { ...none, what: "twice", student: twin.student };
      // New here: what's known about them from another class comes along.
      const { others, isSure } = choices.strangers.has(line.key) ? { others: [], isSure: false } : elsewhere(line, info);
      const student = { ...fresh };
      const brought: string[] = [];
      for (const [key, label] of DETAILS.slice(2)) {
        const known = others.find((o) => o.student[key])?.student[key];
        if (student[key] || !known) continue;
        student[key] = known;
        brought.push(label);
      }
      const alsoIn = others.filter((o) => isInstead(o.info, info, present.length > 0)).map((o) => ({ className: o.info.name, student: o.student }));
      const plan: StudentPlan = { ...none, what: "new", student, before: others.length > 0 ? { className: others[0].info.name, brought, isSure } : null, alsoIn };
      here.coming.push(plan);
      return plan;
    });

    const taken = existing ? undefined : classNameTaken(info.name, now.classes);
    const problem = !info.name
      ? "This class needs a name."
      : taken
        ? `There is already a class called ${taken.name}${taken.archived ? " (archived)" : ""}. Give this one another name, or choose that one.`
        : existing && !now.students.has(existing.name)
          ? `The students in ${existing.name} can't be read just now. Try again in a moment.`
          : "";
    const known = students.filter((s) => s.now || s.what === "ask").length;
    const isTwice = !!once && known > 0;
    const isStrange = present.length > 2 && students.length >= present.length / 2 && known < present.length / 5;
    const warning = isStrange
      ? `${known === 0 ? "None" : `Only ${known}`} of the ${present.length} students in ${info.name} ${known === 1 ? "is" : "are"} on this list. Is it the right class?`
      : isTwice
        ? `Most students are in ${info.name} twice. This list is for one of each. The others are at the bottom: tick them to take them out, unless the marks are with them.`
        : "";
    const changed = existing ? ([["year", "Grade"], ["subject", "Subject"], ["room", "Room"]] as const).filter(([key]) => info[key] !== existing[key]).map(([, label]) => label) : [];
    return { list, isOut, info, isNew: !existing, changed, students, missing: present, isTwice, problem, warning };
  });

  // Now that every list has been read: who isn't on any for a class (shown with the first of them), or is still on the one for another.
  const shown = new Set<string>();
  return plans.map((p) => {
    const id = p.info.name.toLowerCase();
    const isFirst = !p.isOut && !shown.has(id);
    if (isFirst) shown.add(id);
    const isOn = (className: string, s: Student) => !!seen.get(className.toLowerCase())?.listed.has(s.id);
    return {
      ...p,
      students: p.students.map((s) => (s.alsoIn.some((o) => isOn(o.className, o.student)) ? { ...s, alsoIn: s.alsoIn.filter((o) => !isOn(o.className, o.student)) } : s)),
      missing: isFirst ? p.missing.filter((s) => !isOn(p.info.name, s) && !seen.get(id)?.asked.has(s.id)).sort(byName) : [],
    };
  });
}

/**
 * Whether the names of new classes get the year without being asked: around
 * the start of a school year, where the other classes have it, and where
 * last year's class has the name without it.
 */
function yearByItself(newOnes: Listing[], { classes }: Classes, today: string): boolean {
  const month = Number(today.split("-")[1]);
  const hasYear = (c: ClassInfo) => !!aboutClass(c.name).forYear;
  return (
    month >= 11 ||
    month <= 2 ||
    classes.some((c) => !c.archived && hasYear(c)) ||
    classes.every(hasYear) ||
    newOnes.some((l) => !!l.about.forYear || (!!l.title && !!classNameTaken(safeClassName(l.about.name), classes)))
  );
}

/** Whether two plans do the same, and ask the same. */
export function isSamePlan(a: ClassPlan[], b: ClassPlan[]): boolean {
  const gist = (plan: ClassPlan[]) =>
    plan
      .filter((p) => !p.isOut)
      .map((p) => [p.info, p.isNew, p.problem, p.students.map((s) => [s.line.key, s.what, s.student, s.changed, s.maybe.map((m) => m.id), s.alsoIn.map((o) => o.className)]), p.missing.map((s) => s.id)]);
  return JSON.stringify(gist(a)) === JSON.stringify(gist(b));
}

/** How many students the teacher has to say something about before it can be imported. */
export const questionsIn = (plan: ClassPlan[]): number => plan.filter((p) => !p.isOut).reduce((n, p) => n + p.students.filter((s) => s.what === "ask").length, 0);

// ---------- carrying it out ----------

/** What an import does to one class: enough to do it, and to take it back. */
export interface ClassChange {
  name: string;
  isNew: boolean;
  /** Its details, where they change. */
  info: { before: ClassInfo | null; after: ClassInfo } | null;
  added: Student[];
  changed: Array<{ before: Student; after: Student }>;
  left: Student[];
}

/** What the plan comes to, class by class. */
export function changesOf(plan: ClassPlan[], now: Classes, leaving: Choices["leaving"]): ClassChange[] {
  const changes = new Map<string, ClassChange>();
  const changeOf = (name: string): ClassChange => {
    const known = changes.get(name.toLowerCase()) ?? { name, isNew: false, info: null, added: [], changed: [], left: [] };
    changes.set(name.toLowerCase(), known);
    return known;
  };
  const leave = (className: string, student: Student) => {
    const change = changeOf(className);
    if (leaving.has(leaverKey(className, student.id)) && !change.left.some((s) => s.id === student.id)) change.left.push(student);
  };
  for (const p of plan) {
    if (p.isOut) continue;
    const change = changeOf(p.info.name);
    const before = now.classes.find((c) => c.name === p.info.name) ?? null;
    if ((p.isNew || p.changed.length > 0) && !change.info) change.info = { before, after: p.info };
    change.isNew ||= p.isNew;
    for (const s of p.students) {
      if (s.what === "new") change.added.push({ ...s.student, id: newId("s") });
      if (s.what === "changed" && s.now) change.changed.push({ before: s.now, after: s.student });
      for (const other of s.alsoIn) if (s.what === "new") leave(other.className, other.student);
    }
    for (const s of p.missing) leave(p.info.name, s);
  }
  return [...changes.values()].filter((c) => c.info || c.added.length > 0 || c.changed.length > 0 || c.left.length > 0);
}

/** The students of a class with a change made to them. New ones go where the alphabet has them, if the others are in its order. */
export function withChange(now: Student[], { added, changed, left }: ClassChange): Student[] {
  const isGone = new Set(left.map((s) => s.id));
  const next = now.filter((s) => !isGone.has(s.id)).map((s) => changed.find((c) => c.before.id === s.id)?.after ?? s);
  const isInOrder = now.length > 1 && now.every((s, i) => i === 0 || byName(now[i - 1], s) <= 0);
  return isInOrder ? [...next, ...added].sort(byName) : [...next, ...added];
}

/** The same taken back, from the students as they are now: what was changed since stays as it is. */
export function withoutChange(now: Student[], { added, changed, left }: ClassChange, before: Student[]): Student[] {
  const isNew = new Set(added.map((s) => s.id));
  const kept = now
    .filter((s) => !isNew.has(s.id))
    .map((s) => {
      const c = changed.find((x) => x.before.id === s.id);
      return c ? { ...s, ...Object.fromEntries(DETAILS.filter(([key]) => s[key] === c.after[key]).map(([key]) => [key, c.before[key]])) } : s;
    });
  return left.reduce((list, s) => putBack(list, s, before, (x) => x.id), kept);
}

/** What an import does, or did, in a few words: "3 new classes, 92 new students, 2 taken out". */
export function inWords(changes: ClassChange[]): string {
  const sum = (of: (c: ClassChange) => number) => changes.reduce((n, c) => n + of(c), 0);
  const [classes, added, changed, left] = [sum((c) => Number(c.isNew)), sum((c) => c.added.length), sum((c) => c.changed.length), sum((c) => c.left.length)];
  const details = changes.filter((c) => c.info && !c.isNew).length;
  return [
    classes > 0 && count(classes, "new class", "new classes"),
    added > 0 && count(added, "new student"),
    changed > 0 && `${added > 0 ? changed : count(changed, "student")} changed`,
    left > 0 && `${added > 0 || changed > 0 ? left : count(left, "student")} taken out`,
    details > 0 && `details of ${count(details, "class", "classes")} changed`,
  ]
    .filter(Boolean)
    .join(", ");
}
