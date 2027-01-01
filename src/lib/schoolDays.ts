// Which day of the cycle a date is, and when there's no school. Every term has
// its own first day, with the number that the school gives it. From there the
// days are counted, in one of two ways:
//   week: they keep to the week, so in a cycle of 10 every second Monday is
//         Day 1, and a public holiday takes its own day with it;
//   on:   the count goes on after a day off, where it stopped.

import { addDays, dayNumber, isDate, weekdayOf } from "./dates";
import { publicHolidayOn } from "./publicHolidays";
import { DayOff, SchoolCalendar, Term } from "./types";

/** The longest cycle that can be set: four weeks. */
export const MAX_CYCLE_DAYS = 20;

/** Why there's no school: a weekend, a public holiday, another day off, the holidays, or no term dates to go by. */
export type OffWhy = "weekend" | "public" | "off" | "holidays" | "unknown";

export interface SchoolDay {
  date: string;
  /** The day of the cycle; null if there's no school. */
  day: number | null;
  /** "" on a school day. */
  why: OffWhy | "";
  /** What the day off is called: "Freedom Day". */
  name: string;
  /** The term that it's in, days off too. */
  term: Term | null;
}

const isWeekend = (date: string): boolean => weekdayOf(date) > 4;

/** Terms that can be counted with, the first one first. */
export const inOrder = (terms: Term[]): Term[] => terms.filter((t) => isDate(t.from)).sort((a, b) => a.from.localeCompare(b.from));

/** The term that a date is in. Where two are, it's the one that started last. */
export function termOn(date: string, { terms }: SchoolCalendar): Term | null {
  return inOrder(terms).reduce<Term | null>((found, t) => {
    if (t.from > date) return found;
    // (One without a last day goes on until another one starts.)
    return !t.to || date <= t.to ? t : found && found.to ? found : null;
  }, null);
}

/** What a day off within a term is called; "" if it isn't one. */
function offOn(date: string, { daysOff, publicHolidays }: SchoolCalendar): { why: OffWhy; name: string } | null {
  const holiday = publicHolidays ? publicHolidayOn(date) : "";
  if (holiday) return { why: "public", name: holiday };
  const off = daysOff.find((d) => d.from <= date && date <= (d.to || d.from));
  return off ? { why: "off", name: off.name || "No school" } : null;
}

/** What a date is at school. */
export function schoolDay(date: string, cal: SchoolCalendar): SchoolDay {
  const term = termOn(date, cal);
  const off = (why: OffWhy, name: string): SchoolDay => ({ date, day: null, why, name, term });
  if (isWeekend(date)) return off("weekend", "Weekend");
  const free = offOn(date, cal);
  if (free) return off(free.why, free.name);
  if (!term) return cal.terms.some((t) => t.from > date) ? off("holidays", "School holidays") : off("unknown", "");
  // The days before this one that count.
  let before = 0;
  for (let d = term.from; d < date; d = addDays(d, 1)) if (!isWeekend(d) && (cal.cycleKind === "week" || !offOn(d, cal))) before++;
  return { date, day: ((term.day - 1 + before) % cal.cycleDays) + 1, why: "", name: "", term };
}

/** The next day with school after a date, if it's known. */
export function nextSchoolDay(date: string, cal: SchoolCalendar): SchoolDay | null {
  const last = inOrder(cal.terms).reduce((to, t) => (t.to && to ? (t.to > to ? t.to : to) : ""), "0");
  const until = last || addDays(date, 400);
  for (let d = addDays(date, 1); d <= until; d = addDays(d, 1)) {
    const day = schoolDay(d, cal);
    if (day.day !== null) return day;
  }
  return null;
}

/** Whether the days of the cycle always fall on the same days of the week. */
export const keepsToWeek = ({ cycleDays, cycleKind }: SchoolCalendar): boolean => cycleKind === "week" && cycleDays % 5 === 0;

/** What a term's first day is as long as nobody says otherwise: where the days keep to the week, a Wednesday is Day 3. */
export const usualFirstDay = (from: string, cal: SchoolCalendar): number => (keepsToWeek(cal) && isDate(from) && !isWeekend(from) ? weekdayOf(from) + 1 : 1);

/** The days of the cycle that Mondays are in a term: [1, 6]. Null where they aren't always the same. */
export function mondaysOf(term: Term, cal: SchoolCalendar): number[] | null {
  if (!keepsToWeek(cal) || !isDate(term.from)) return null;
  const first = isWeekend(term.from) ? 0 : weekdayOf(term.from);
  const monday = (((term.day - 1 - first) % 5) + 5) % 5;
  return Array.from({ length: cal.cycleDays / 5 }, (_, i) => monday + 1 + i * 5);
}

/** The day of the week ("Mon" is 0) of each day of the cycle as it is on a date; null where that isn't always the same. */
export function weekdayOfDay(day: number, term: Term | null, cal: SchoolCalendar): number | null {
  const mondays = term && mondaysOf(term, cal);
  return mondays && ((((day - mondays[0]) % 5) + 5) % 5);
}

/**
 * The calendar with another number for a date: its term's days are all counted
 * from there. Without a term, one starts on that date, or on that week's
 * Monday, and goes on until the term dates are typed.
 */
export function withDayOn(date: string, day: number, cal: SchoolCalendar): SchoolCalendar {
  const around = (n: number) => (((n - 1) % cal.cycleDays) + cal.cycleDays) % cal.cycleDays + 1;
  const term = termOn(date, cal);
  if (!term) {
    const isKept = cal.cycleKind === "week" && !isWeekend(date);
    const from = isKept ? addDays(date, -weekdayOf(date)) : date;
    return { ...cal, terms: inOrder([...cal.terms, { name: "", from, to: "", day: around(day - (isKept ? weekdayOf(date) : 0)) }]) };
  }
  const now = schoolDay(date, cal).day;
  if (now === null) return cal;
  return { ...cal, terms: cal.terms.map((t) => (t === term ? { ...t, day: around(t.day + day - now) } : t)) };
}

/** What's wrong with the dates of a term, or of days off, for the teacher to put right: "" if nothing is. */
export function datesProblem(one: Term | DayOff, all: Array<Term | DayOff>): string {
  if (!one.from) return "Choose the first day.";
  if (one.to && one.to < one.from) return "The last day is before the first.";
  const other = all.find((x) => x !== one && x.from && x.from <= (one.to || one.from) && (x.to || x.from) >= one.from);
  return other ? `These dates are also in ${other.name || "another one"}.` : "";
}

/** How many school days there are from one date to another, both of them included. */
export function countSchoolDays(from: string, to: string, cal: SchoolCalendar): number {
  let n = 0;
  for (let d = dayNumber(from); d <= dayNumber(to); d++) if (schoolDay(addDays(from, d - dayNumber(from)), cal).day !== null) n++;
  return n;
}
