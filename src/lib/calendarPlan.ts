// What reading a calendar would do: the timetable that comes out of it, and the
// term dates and days off. Nothing is changed here. The teacher sees the plan
// first, and settles what the calendar doesn't say (`CalendarChoices`).

import { CalendarGroup, Chosen, cycleIn, dayMarks, firstDayBy, groupsIn, timetableFrom } from "./calendarLessons";
import { FoundTerms, termsIn } from "./calendarTerms";
import { addDays, minutesOf, weekdayOf } from "./dates";
import { CalendarEvent } from "./ics";
import { countedFrom, inOrder, isMakeshift, keepsToWeek, schoolDay, termOn, usualFirstDay } from "./schoolDays";
import { ClassInfo, DayOff, SchoolCalendar, Term, TimetableEntry } from "./types";

/** What ClassKernel has now. */
export interface Now {
  classes: ClassInfo[];
  timetable: TimetableEntry[];
  calendar: SchoolCalendar;
}

/** What's in the calendars, before anybody has chosen anything. */
export interface Reading {
  events: CalendarEvent[];
  groups: CalendarGroup[];
  /** Dates that the calendar gives the day of the cycle of. */
  marks: Map<string, number>;
  found: FoundTerms;
}

export function readingOf(events: CalendarEvent[], now: Now, today: string): Reading {
  const groups = groupsIn(events, now.classes, now.timetable, today);
  return { events, groups, marks: dayMarks(events, groups), found: termsIn(events) };
}

/** What the teacher settled. The rest is as the calendar has it. */
export interface CalendarChoices {
  /** What a group is, by its key: a class, "" for something without one, null for what's left out. */
  groups: Record<string, string | null>;
  /** The terms and the days off that were found, put right. A term's `day` is 0 as long as nobody has chosen it. */
  terms?: Term[];
  daysOff?: DayOff[];
  /** Whether those aren't used. */
  isWithoutDates?: boolean;
  /** The day of the cycle that a date is: the first one of a term, or the one that was asked about. */
  days: Record<string, number>;
  /** Whether lessons that were typed go as well. */
  isWithoutTyped?: boolean;
}
export const NO_CALENDAR_CHOICES: CalendarChoices = { groups: {}, days: {} };

export interface GroupPlan {
  group: CalendarGroup;
  /** As in `CalendarChoices.groups`. */
  choice: string | null;
  /** How many lessons of the timetable are its. */
  perCycle: number;
}

export interface TermPlan {
  term: Term;
  /** Whether it's from this calendar. */
  isFound: boolean;
  /** The day that it starts on by the lessons in the calendar, if that's another one. */
  says: number | null;
  /** Whether nothing says which day it starts on: it's the usual one, for the teacher to check. */
  isGuess: boolean;
}

export interface CalendarPlan {
  groups: GroupPlan[];
  /** The terms that the lessons are in, and those that were found. */
  terms: TermPlan[];
  daysOff: DayOff[];
  /** Without term dates: a date with lessons, and which day of the cycle it is, for the teacher to say. */
  ask: { date: string; day: number } | null;
  /** Everything as it'll be. */
  calendar: SchoolCalendar;
  timetable: TimetableEntry[];
  /** How many of those come from the calendar. */
  lessons: number;
  /** The lessons typed by hand that stay, or would. */
  typed: TimetableEntry[];
  /** How much of the lessons comes back every cycle, from 0 to 1. */
  regular: number;
  /** The date of the last lesson, if that's in the past: this may be an old calendar. */
  lastLesson: string;
}

/** The weeks in a row with lessons around a date: from a Monday to a Sunday. A week without any is a holiday, or exams. */
function stretchAround(date: string, taught: string[]): { from: string; to: string } {
  const monday = (d: string) => addDays(d, -weekdayOf(d));
  const weeks = new Set(taught.map(monday));
  let [from, to] = [monday(date), monday(date)];
  while (weeks.has(addDays(from, -7))) from = addDays(from, -7);
  while (weeks.has(addDays(to, 7))) to = addDays(to, 7);
  return { from, to: addDays(to, 6) };
}

const isAtSameTime = (a: { from: string; to: string }, b: { from: string; to: string }): boolean => a.from <= (b.to || b.from) && b.from <= (a.to || a.from);
const overlaps = (a: TimetableEntry, b: TimetableEntry): boolean => a.day === b.day && minutesOf(a.start) < minutesOf(b.end) && minutesOf(b.start) < minutesOf(a.end);

export function planCalendar({ groups, marks, found }: Reading, now: Now, choices: CalendarChoices, today: string): CalendarPlan {
  const base: SchoolCalendar = { ...now.calendar, cycleDays: cycleIn(marks) || now.calendar.cycleDays };
  const choiceOf = (g: CalendarGroup) => (choices.groups[g.key] !== undefined ? choices.groups[g.key] : g.isLesson ? g.className : null);
  const chosen = groups.flatMap((group): Chosen[] => (choiceOf(group) === null ? [] : [{ group, className: choiceOf(group)! }]));
  const taught = [...new Set(chosen.flatMap((c) => c.group.events.map((e) => e.date)))].sort();
  const firstTaught = taught.find((d) => d >= today) ?? taught[taught.length - 1] ?? "";

  // The terms: those of this calendar, with the others that there are. Those of
  // an earlier year are only of use if the lessons are as old, or there's nothing newer.
  const isOld = ({ from, to }: Term | DayOff) => (to || from) < `${today.slice(0, 4)}-01-01`;
  const inUse = <T extends Term | DayOff>(all: T[]): T[] => {
    const newer = all.filter((x) => !isOld(x));
    return choices.isWithoutDates ? [] : newer.length === 0 || (firstTaught !== "" && firstTaught < today) ? all : newer;
  };
  const foundTerms = inOrder(inUse(choices.terms ?? found.terms));
  const foundOff = inUse(choices.daysOff ?? found.daysOff);
  const daysOff = [...base.daysOff.filter((d) => !foundOff.some((f) => isAtSameTime(d, f))), ...foundOff].sort((a, b) => a.from.localeCompare(b.from));
  const others = base.terms.filter((t) => foundTerms.length === 0 || (!isMakeshift(t) && !foundTerms.some((f) => isAtSameTime(t, f))));
  let all = inOrder([...others, ...foundTerms]);
  let makeshift: Term | null = null;
  if (firstTaught && !all.some((t) => !isMakeshift(t) && (!t.to || t.to >= firstTaught))) {
    const { from } = stretchAround(firstTaught, taught);
    makeshift = { name: "", from: keepsToWeek(base) ? from : taught.find((d) => d >= from)!, to: "", day: 0 };
    all = inOrder([...all.filter((t) => t.from < makeshift!.from), makeshift]);
  }

  // The number of each one's first day.
  const cal = (terms: Term[]): SchoolCalendar => ({ ...base, daysOff, terms });
  // (Without term dates, it's only known that the count goes on for as long as there are lessons every week.)
  const until = makeshift ? stretchAround(firstTaught, taught).to : "9999";
  const isIn = (date: string, t: Term) => termOn(date, cal(all)) === t && (t !== makeshift || date <= until);
  const before = { ...now.calendar, daysOff };
  /** The number that it would have if the days were counted as until now. A makeshift count says nothing of the terms after its own. */
  const asBefore = (t: Term, isSure: boolean): number | null => {
    if (base.cycleDays !== now.calendar.cycleDays) return null;
    for (let d = t.from; d <= (t.to || t.from); d = addDays(d, 1)) {
      const { day, term } = schoolDay(d, before);
      if (day !== null && term && (!isSure || !isMakeshift(term) || (term.from >= t.from && term.from <= t.to))) return countedFrom(t, d, day, cal([])).day;
    }
    return null;
  };
  const settled = (t: Term): number | null => {
    const isFound = foundTerms.includes(t);
    const said = Object.entries(choices.days).find(([date]) => date === t.from || (t === makeshift && isIn(date, t)));
    if (said) return countedFrom(t, ...said, cal([])).day;
    if (isFound && choices.terms && t.day > 0) return t.day;
    const mark = [...marks].find(([date, day]) => day <= base.cycleDays && isIn(date, t) && schoolDay(date, cal([{ ...t, day: 1 }])).day !== null);
    if (mark) return countedFrom(t, ...mark, cal([])).day;
    return !isFound && t.day > 0 ? t.day : asBefore(t, true);
  };
  const inTerm = (t: Term) => chosen.map((c) => ({ ...c, group: { ...c.group, events: c.group.events.filter((e) => isIn(e.date, t)) } })).filter((c) => c.group.events.length > 0);
  const numbered = new Map<Term, { day: number; says: number | null; isGuess: boolean }>();
  const number = (t: Term, pattern: TimetableEntry[]) => {
    const says = firstDayBy(pattern, inTerm(t), t, cal([]));
    const known = settled(t) ?? says ?? asBefore(t, false);
    const day = known ?? usualFirstDay(t.from, base);
    numbered.set(t, { day, says: says === day ? null : says, isGuess: known === null });
    return { ...t, day };
  };
  // One term's lessons show where they are in the cycle: the others are laid over that one.
  const main = all.find((t) => isIn(firstTaught, t));
  if (main) {
    const counted = cal([number(main, now.timetable)]);
    const { entries } = timetableFrom(inTerm(main), (d) => schoolDay(d, counted).day, today);
    for (const t of all) if (t !== main) number(t, entries);
  } else for (const t of all) number(t, now.timetable);

  const terms = all.map((t) => ({ ...t, day: numbered.get(t)!.day }));
  const calendar = cal(terms);
  const days = new Map<string, number | null>();
  const dayOf = (date: string): number | null => {
    if (!days.has(date)) days.set(date, date > until ? null : schoolDay(date, calendar).day);
    return days.get(date)!;
  };
  // The day to ask about is the first one to come with lessons: today, if there are any.
  const asked = makeshift && taught.find((d) => d >= firstTaught && dayOf(d) !== null);
  const { entries, perGroup, regular } = timetableFrom(chosen, dayOf, today);
  const typed = now.timetable.filter((e) => !e.calendarTitle && !entries.some((x) => overlaps(e, x)));
  const timetable = entries.length === 0 ? now.timetable : [...entries, ...(choices.isWithoutTyped ? [] : typed)].sort((a, b) => a.day - b.day || a.start.localeCompare(b.start));
  // In the week that the lessons start, the days before the first one without the lessons of their number were still a holiday.
  const withStart = (t: Term): Term => {
    const first = taught.find((d) => d >= t.from)!;
    for (let d = t.from; d <= addDays(first, 7); d = addDays(d, 1)) {
      const { day } = schoolDay(d, calendar);
      if (day !== null && (d >= first || !entries.some((e) => e.day === day))) return { ...t, from: d, day };
    }
    return t;
  };
  return {
    groups: groups.map((group) => ({ group, choice: choiceOf(group), perCycle: perGroup.get(group.key) ?? 0 })),
    terms: all.flatMap((t, i): TermPlan[] => {
      const isFound = foundTerms.includes(t);
      const { says, isGuess } = numbered.get(t)!;
      return isFound || (!makeshift && inTerm(t).length > 0) ? [{ term: terms[i], isFound, says, isGuess }] : [];
    }),
    daysOff: foundOff,
    ask: asked ? { date: asked, day: dayOf(asked)! } : null,
    calendar: makeshift ? cal(terms.map((t, i) => (all[i] === makeshift ? withStart(t) : t))) : calendar,
    timetable,
    lessons: entries.length,
    typed: entries.length > 0 ? typed : [],
    regular,
    lastLesson: taught.length > 0 && taught[taught.length - 1] < today ? taught[taught.length - 1] : "",
  };
}
