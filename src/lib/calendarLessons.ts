// From a calendar to a timetable: which of the things in it are lessons, of
// which class, and on which day of the cycle they come back. A calendar can
// have anything in it, from a staff meeting to the dentist: what isn't plainly
// a lesson is left out until the teacher says otherwise, and is never kept.

import { aboutClass, agree, classKey, gradeOf, letterIn, plain, schoolYear, subjectOf, yearOf } from "./classTitles";
import { addDays, minutesOf, weekdayOf } from "./dates";
import { CalendarEvent } from "./ics";
import { schoolDay } from "./schoolDays";
import { ClassInfo, SchoolCalendar, Term, TimetableEntry } from "./types";

// ---------- what an event says ----------

const PERIOD = /(?<![\p{L}\d])(?:period|periode|per|p)\.? ?[:#-]? ?(\d{1,2})(?:(?: ?[-–&+] ?| (?:and|to|en|tot) )p? ?(\d{1,2}))?(?![\p{L}\d]|[:.]\d)/iu;
const DAY = /(?<![\p{L}\d])(?:cycle ?)?(?:day|dag) ?[:#-]? ?(\d{1,2})(?![\p{L}\d]|[:.]\d)/iu;
const TIMES = /(?<!\d)\d{1,2}[:h.]\d\d(?: ?[ap]m)?(?: ?(?:-|–|to) ?\d{1,2}[:h.]\d\d(?: ?[ap]m)?)?(?!\d)/giu;

/** A title without the period, the day and the times in it, which change from one lesson to the next: "P3 - 10A PHSC (Day 5)" → "10A PHSC". */
export const tidyTitle = (title: string): string =>
  title
    .replace(TIMES, " ")
    .replace(PERIOD, " ")
    .replace(DAY, " ")
    .replace(/\( *\)|\[ *\]/g, " ")
    .replace(/\s+/g, " ")
    .replace(/^[\s\-–:|,./•·]+|[\s\-–:|,./•·]+$/g, "") || title.trim();

/** The period that it's in: "3", or "3–4"; "" if it doesn't say. */
export function periodIn({ title, notes, place }: CalendarEvent): string {
  const m = PERIOD.exec(title) ?? PERIOD.exec(notes) ?? PERIOD.exec(place);
  return m ? [m[1], m[2]].filter(Boolean).map(Number).join("–") : "";
}

/** The room; "" for a link to a meeting. */
export function roomIn({ place, notes }: CalendarEvent): string {
  const room = (place || /(?:^|\n)[ \t]*(?:room|venue|location|classroom|lokaal)[ \t]*[:=-][ \t]*([^\n;]+)/i.exec(notes)?.[1] || "").trim();
  return room.length > 40 || /https?:|www\.|\b(?:teams|zoom|online|google meet)\b/i.test(room) ? "" : room;
}

/** What it says of the class: its title. If no class is in that, one may be named elsewhere: "Class: 10A". */
function classTextOf({ title, notes, place }: CalendarEvent, isClass: (text: string) => boolean): string {
  const name = tidyTitle(title);
  if (letterIn(name) || isClass(name)) return name;
  const said = /(?:^|\n)[ \t]*(?:class|klas|(?:teaching )?group|groep|set)[ \t]*[:=-][ \t]*([^\n;]{1,60})/i.exec(notes)?.[1] ?? [place, ...notes.split("\n")].find((line) => line.length < 60 && isClass(tidyTitle(line)));
  return said ? `${name} ${tidyTitle(said)}` : name;
}

/** The class in ClassKernel that a text means: "" if it's none of them, or if it isn't plain which. */
export function classMeant(text: string, classes: ClassInfo[], today: string): string {
  const said = aboutClass(text);
  const letter = letterIn(text);
  const grade = letter ? String(Number.parseInt(letter, 10)) : said.grade;
  const possible = classes.filter(
    (c) => !c.archived && agree(gradeOf(c), grade) && agree(subjectOf(c), said.subject) && agree(yearOf(c), said.forYear) && (yearOf(c) || "9999") >= today.slice(0, 4),
  );
  const words = ` ${plain(text)} `;
  const ways: Array<(c: ClassInfo) => boolean> = [
    (c) => plain(c.name) === plain(text),
    (c) => (letter ? letterIn(c.name) === letter : classKey(c.name) === classKey(text)),
    (c) => plain(c.name).length > 1 && words.includes(` ${plain(c.name)} `),
    // "Grade 10 Physical Sciences" will do where there's only one of those.
    (c) => letter === "" && grade !== "" && gradeOf(c) === grade && (said.subject !== "" || said.isGrade),
  ];
  for (const isIt of ways) {
    const found = possible.filter(isIt);
    const better = [(c: ClassInfo) => yearOf(c) === schoolYear(today), (c: ClassInfo) => said.subject !== "" && subjectOf(c) === said.subject].reduce((all, is) => (all.some(is) ? all.filter(is) : all), found);
    if (better.length > 0) return better.length === 1 ? better[0].name : "";
  }
  return "";
}

// ---------- which of them are lessons ----------

/** Things in a calendar that are called the same. */
export interface CalendarGroup {
  key: string;
  /** What the calendar calls them. */
  title: string;
  /** How many other titles there are for the same: "10A: Forces", "10A: Energy". */
  others: number;
  events: CalendarEvent[];
  /** The class that it is; "" if that isn't plain. */
  className: string;
  /** Whether it's a lesson, going by its name: of a class that ClassKernel may not have. */
  isLesson: boolean;
}

/** What comes back every week, and has a class's name in it, without being one of its lessons. */
const NO_LESSON =
  /\b(?:mentor\w*|tutor\w*|regist\w*|roll ?call|assembly|chapel|mass|breaks?|duty|duties|detention|extra|support|clinic|workshop|meetings?|parents?|evening|practi[cs]e|training|match|fixtures?|coaching|rehearsal|invigilat\w*|exams?|examinations?|deadline|due|marks|marking|reports?|lunch)\b/i;

/** What a lesson can be: at a time of a school day, and not all day long. */
export const canBeLesson = (e: CalendarEvent): boolean => e.start !== "" && e.date === e.lastDate && weekdayOf(e.date) < 5 && lengthOf(e) > 0 && lengthOf(e) <= 240;

/**
 * The things in a calendar that can be lessons, by what they're called. A
 * teacher may have a title of its own for every lesson, with what it's about:
 * those are one group, by the class in them.
 */
export function groupsIn(events: CalendarEvent[], classes: ClassInfo[], known: TimetableEntry[], today: string): CalendarGroup[] {
  const meant = new Map<string, string>();
  const classOf = (text: string): string => {
    let name = meant.get(text);
    if (name === undefined) meant.set(text, (name = classMeant(text, classes, today)));
    return name;
  };
  // What the teacher linked before stays linked, as long as the class is there.
  const linked = new Map(known.filter((e) => e.calendarTitle && e.className && classes.some((c) => c.name === e.className && !c.archived)).map((e) => [plain(e.calendarTitle), e.className]));

  const named = new Map<string, { title: string; events: CalendarEvent[] }>();
  for (const e of events.filter(canBeLesson)) {
    const title = classTextOf(e, (text) => classOf(text) !== "");
    const key = plain(title);
    const same = named.get(key);
    if (same) same.events.push(e);
    else named.set(key, { title, events: [e] });
  }

  const groups = new Map<string, CalendarGroup>();
  for (const [name, { title, events: its }] of [...named].sort(([, a], [, b]) => b.events.length - a.events.length)) {
    const letter = letterIn(title);
    const { subject, grade } = aboutClass(title);
    const isOften = its.length > 2;
    const key = isOften || !letter ? name : `${letter} ${subject}`;
    const same = groups.get(key);
    if (same) {
      same.others++;
      same.events.push(...its);
      continue;
    }
    const className = linked.get(name) ?? classOf(title);
    const isOfClass = className !== "" || letter !== "" || (grade !== "" && subject !== "");
    groups.set(key, { key, title, others: 0, events: [...its], className, isLesson: linked.has(name) || (isOfClass && !(isOften && NO_LESSON.test(title))) });
  }
  return [...groups.values()];
}

/** Whether a calendar was saved without what's in it: only when its owner is busy. */
export function isWithoutDetails(events: CalendarEvent[]): boolean {
  const timed = events.filter(canBeLesson);
  return timed.length > 4 && timed.filter((e) => /^(?:busy|private|tentative|free|out of office|working elsewhere|bezet|privaat)?$/i.test(e.title.trim())).length > timed.length * 0.9;
}

// ---------- lessons without their class ----------

/** A name in the timetable that no class in use goes with. */
export interface Loose {
  title: string;
  /** How many lessons of a cycle have it. */
  lessons: number;
  /** The class that it seems to be; "" if that isn't plain. */
  className: string;
}

/** Whether something without a class came from a calendar as a lesson: then it's only waiting for one. */
export const isWaiting = (e: TimetableEntry): boolean => !e.className && e.calendarTitle !== "" && !NO_LESSON.test(e.name);

/** The lessons of a class that's gone (archived, say), and of one that only came to ClassKernel after the timetable. */
export function looseLessons(timetable: TimetableEntry[], classes: ClassInfo[], today: string): Loose[] {
  const names = new Map<string, Loose>();
  for (const e of timetable) {
    if (e.className ? classes.some((c) => c.name === e.className && !c.archived) : !e.name || NO_LESSON.test(e.name)) continue;
    const title = e.className || e.name;
    const one = names.get(title) ?? { title, lessons: 0, className: classMeant(title, classes, today) };
    names.set(title, { ...one, lessons: one.lessons + 1 });
  }
  return [...names.values()].filter((l) => l.className !== "" || timetable.some((e) => e.className === l.title));
}

/** The timetable with names linked to classes; "" for what isn't of a class. */
export const linkLessons = (timetable: TimetableEntry[], links: Map<string, string>): TimetableEntry[] =>
  timetable.map((e) => {
    const title = e.className || e.name;
    const className = links.get(title);
    return className === undefined ? e : { ...e, className, name: className ? "" : title };
  });

// ---------- on which day of the cycle ----------

/** What goes into the timetable: things of a class, or without one ("Break duty"). */
export interface Chosen {
  group: CalendarGroup;
  className: string;
}

interface Lesson extends Chosen {
  e: CalendarEvent;
}
const whatOf = ({ group, className }: Chosen): string => (className ? `class ${className}` : plain(group.title));

export interface FoundTimetable {
  entries: TimetableEntry[];
  /** How many of the lessons in a cycle are each group's, by its key. */
  perGroup: Map<string, number>;
  /** How much of what was looked at comes back every cycle, from 0 to 1. Little: then the cycle may be another. */
  regular: number;
}

/** The one that there are most of; the first one of those, and not "". */
function most(texts: string[]): string {
  const counts = new Map<string, number>();
  for (const t of texts) if (t) counts.set(t, (counts.get(t) ?? 0) + 1);
  return [...counts].sort((a, b) => b[1] - a[1])[0]?.[0] ?? "";
}

const lengthOf = (e: CalendarEvent): number => minutesOf(e.end) - minutesOf(e.start);
/** How much of the shorter one is at the same time as the other, from 0 to 1. */
const overlap = (a: CalendarEvent, b: CalendarEvent): number =>
  (Math.min(minutesOf(a.end), minutesOf(b.end)) - Math.max(minutesOf(a.start), minutesOf(b.start))) / Math.min(lengthOf(a), lengthOf(b));

/** The next dates, no more than so many; with the last ones before them if there are too few of those. */
function closest(dates: string[], today: string, most: number, least: number): string[] {
  const next = dates.filter((d) => d >= today).slice(0, most);
  const short = Math.max(0, least - next.length);
  return [...(short > 0 ? dates.filter((d) => d < today).slice(-short) : []), ...next];
}

/**
 * The lessons of each day of the cycle: those on at least half of its dates.
 * What was moved or added once isn't in the timetable, then. Where the times
 * are others on some dates, the usual ones count.
 */
export function timetableFrom(chosen: Chosen[], dayOf: (date: string) => number | null, today: string): FoundTimetable {
  const lessons = new Map<string, Lesson[]>();
  for (const one of chosen) for (const e of one.group.events) lessons.set(e.date, [...(lessons.get(e.date) ?? []), { ...one, e }]);
  // The dates of each day, whether there are lessons or not: the teacher may have none on a Day 7. Not in weeks without any, such as exams.
  const taught = [...lessons.keys()].sort();
  const days = new Map<number, string[]>();
  for (const monday of new Set(taught.map((d) => addDays(d, -weekdayOf(d))))) {
    for (const date of [0, 1, 2, 3, 4].map((n) => addDays(monday, n))) {
      const day = date < taught[0] || date > taught[taught.length - 1] ? null : dayOf(date);
      if (day !== null) days.set(day, [...(days.get(day) ?? []), date]);
    }
  }
  const entries: TimetableEntry[] = [];
  const perGroup = new Map<string, number>();
  let [all, covered] = [0, 0];
  for (const [day, dates] of days) {
    // A date without any lessons, where there usually are some, was a day off.
    const close = closest(dates, today, 7, 5);
    const some = close.filter((d) => lessons.has(d));
    const near = closest(some.length * 2 >= close.length ? some : close, today, 5, 3);

    const sameTime = new Map<string, Lesson[]>();
    for (const l of near.flatMap((d) => lessons.get(d) ?? [])) {
      const key = [l.e.start, l.e.end, whatOf(l)].join("|");
      sameTime.set(key, [...(sameTime.get(key) ?? []), l]);
    }
    const found: Lesson[][] = [];
    // (Of two that are as frequent, the shorter one is of a day with short lessons.)
    for (const its of [...sameTime.values()].sort((a, b) => b.length - a.length || lengthOf(b[0].e) - lengthOf(a[0].e))) {
      const same = found.find(([f]) => whatOf(f) === whatOf(its[0]) && overlap(f.e, its[0].e) >= 0.5);
      if (same) same.push(...its);
      else found.push([...its]);
      all += its.length;
    }
    for (const its of found) {
      if (new Set(its.map((l) => l.e.date)).size * 2 < near.length) continue;
      covered += its.length;
      const [{ e, className, group }] = its;
      entries.push({
        day,
        start: e.start,
        end: e.end,
        className,
        name: className ? "" : group.title,
        room: most(its.map((l) => roomIn(l.e))),
        period: most(its.map((l) => periodIn(l.e))),
        calendarTitle: group.title,
      });
      for (const key of new Set(its.map((l) => l.group.key))) perGroup.set(key, (perGroup.get(key) ?? 0) + 1);
    }
  }
  entries.sort((a, b) => a.day - b.day || a.start.localeCompare(b.start) || a.end.localeCompare(b.end));
  return { entries, perGroup, regular: all > 0 ? covered / all : 0 };
}

// ---------- which day it is ----------

/** The days of the cycle that a calendar names itself: "Day 3" as something of its own on a date, or in the lessons. */
export function dayMarks(events: CalendarEvent[], groups: CalendarGroup[]): Map<string, number> {
  const said = new Map<string, Set<number>>();
  const mark = (date: string, day: number) => said.set(date, (said.get(date) ?? new Set()).add(day));
  for (const e of events) {
    const m = /^(?:(?:school|cycle|timetable) ?)?(?:day|dag|d) ?[:#-]? ?(\d{1,2})(?: ?(?:\(.*\)|(?:\/|of|van) ?\d+|[-–:,|]? ?(?:week|cycle)\b.*))?$/i.exec(e.title);
    if (m && e.date === e.lastDate) mark(e.date, Number(m[1]));
  }
  for (const e of groups.filter((g) => g.isLesson).flatMap((g) => g.events)) {
    const m = DAY.exec(e.title) ?? DAY.exec(e.notes);
    if (m) mark(e.date, Number(m[1]));
  }
  const plainOnes = [...said].flatMap(([date, days]): Array<[string, number]> => (days.size === 1 && [...days][0] > 0 ? [[date, [...days][0]]] : []));
  return new Map(plainOnes.length > 1 ? plainOnes.sort(([a], [b]) => a.localeCompare(b)) : []);
}

/** How many days the cycle has, going by those marks: 0 if they don't say. */
export function cycleIn(marks: Map<string, number>): number {
  const days = [...marks.values()];
  const max = Math.max(0, ...days);
  // It starts again at 1 after the last day.
  return max > 1 && days.some((d, i) => d === max && days[i + 1] === 1) ? max : 0;
}

/** The day that a term starts on, going by where its lessons are in a timetable: null if they don't say. */
export function firstDayBy(entries: TimetableEntry[], chosen: Chosen[], term: Term, cal: SchoolCalendar): number | null {
  const known = new Set(entries.map((e) => [e.day, e.start, e.className ? `class ${e.className}` : plain(e.name)].join("|")));
  const counted = { ...cal, terms: [{ ...term, day: 1 }] };
  const days = new Map<string, number | null>();
  const dayOf = (date: string) => {
    if (!days.has(date)) days.set(date, schoolDay(date, counted).day);
    return days.get(date)!;
  };
  const lessons = chosen.flatMap((c) => c.group.events.flatMap((e) => (dayOf(e.date) === null ? [] : [{ day: dayOf(e.date), rest: [e.start, whatOf(c)].join("|") }])));
  if (lessons.length < 5) return null;
  const scores = Array.from({ length: cal.cycleDays }, (_, by) => ({ by, n: lessons.filter((l) => known.has([((l.day - 1 + by) % cal.cycleDays) + 1, l.rest].join("|"))).length }));
  const [best, second] = scores.sort((a, b) => b.n - a.n);
  return best.n >= lessons.length * 0.6 && best.n > second.n * 1.2 ? best.by + 1 : null;
}
