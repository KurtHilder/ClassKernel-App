// Which day of the cycle a date is, and when there's no school. Every term has
// its own first day, with the number that the school gives it. From there the
// days are counted, in one of two ways:
//   week: they keep to the week, so in a cycle of 10 every second Monday is
//         Day 1, and a public holiday takes its own day with it;
//   on:   the count goes on after a day off, where it stopped.

import { addDays, dayNumber, isDate, weekdayOf } from "./dates";
import { joinAnd, shortDate } from "./format";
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
  const until = cal.terms.length === 0 ? "" : lastDayOf(cal) || addDays(date, 400);
  for (let d = addDays(date, 1); d <= until; d = addDays(d, 1)) {
    const day = schoolDay(d, cal);
    if (day.day !== null) return day;
  }
  return null;
}

/** The day to look at before or after a date: one with school, or a day off in a term, which has a name. Weekends and holidays are stepped over. */
export function stepDay(date: string, by: 1 | -1, cal: SchoolCalendar): string {
  for (let d = addDays(date, by), n = 0; n < 100; d = addDays(d, by), n++) {
    const { day, why, term } = schoolDay(d, cal);
    if (day !== null || (term && (why === "public" || why === "off"))) return d;
  }
  // No term that way: the next weekday.
  let d = addDays(date, by);
  while (isWeekend(d)) d = addDays(d, by);
  return d;
}

/** A count that only began because a date was given a number, or had lessons, without any term dates. */
export const isMakeshift = (t: Term): boolean => !t.to && !t.name;

/** The last day of the last term that there are dates for; "" if that isn't known. */
export const lastDayOf = ({ terms }: SchoolCalendar): string => (terms.some((t) => !t.to) ? "" : terms.reduce((last, t) => (t.to > last ? t.to : last), ""));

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

/** A term's first Monday, and its day of the cycle (on a day off, the one that it would have been). Null where Mondays aren't always the same. */
export function firstMonday(term: Term, cal: SchoolCalendar): { date: string; day: number } | null {
  if (!keepsToWeek(cal) || !isDate(term.from)) return null;
  const date = addDays(term.from, (7 - weekdayOf(term.from)) % 7);
  return { date, day: schoolDay(date, { ...cal, publicHolidays: false, daysOff: [], terms: [{ ...term, to: "" }] }).day! };
}

/** How often a Monday is Day 1, by the weeks that the cycle takes: "every second Monday". */
export const everyMonday = (weeks: number): string => ["every Monday", "every second Monday", "every third Monday", "every fourth Monday"][weeks - 1];

/** Which Mondays are Day 1 in a term, from a date on: "Monday 25 Jan is Day 1, and every second Monday after it". "" where that can't be said. */
export function mondaysInWords(term: Term, from: string, cal: SchoolCalendar): string {
  const monday = firstMonday(term, cal);
  if (!monday) return "";
  const weeks = cal.cycleDays / 5;
  const days = mondaysOf(term, cal)!;
  if (days[0] !== 1) return `Mondays are ${joinAnd(days.map((d) => `Day ${d}`))}`;
  if (weeks === 1) return `${everyMonday(1)} is Day 1`;
  let one = addDays(monday.date, 7 * (((cal.cycleDays + 1 - monday.day) % cal.cycleDays) / 5));
  while (one < from) one = addDays(one, 7 * weeks);
  return `Monday ${shortDate(one)} is Day 1, and ${everyMonday(weeks)} after it`;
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

/** A term with its first day's number such that a date in it has the number given. */
export function countedFrom(term: Term, date: string, day: number, cal: SchoolCalendar): Term {
  const now = schoolDay(date, { ...cal, terms: [{ ...term, day: 1 }] }).day;
  return now === null ? term : { ...term, day: ((((day - now) % cal.cycleDays) + cal.cycleDays) % cal.cycleDays) + 1 };
}

/** A term with other dates. The dates that stay in it keep their number. */
export function withDates(term: Term, dates: { from: string; to: string }, cal: SchoolCalendar): Term {
  const next = { ...term, ...dates };
  const old = { ...cal, terms: [term] };
  const until = [term.to, dates.to].filter(Boolean).sort()[0] || addDays(dates.from, 30);
  for (let d = term.from > dates.from ? term.from : dates.from; isDate(d) && d <= until; d = addDays(d, 1)) {
    const { day } = schoolDay(d, old);
    if (day !== null) return countedFrom(next, d, day, cal);
  }
  return { ...next, day: usualFirstDay(dates.from, cal) };
}

/**
 * The calendar with a term more. If the days were counted without term dates
 * until now, from a date in this term, they keep their numbers; that count is
 * over with it.
 */
export function withTerm(term: Omit<Term, "day">, cal: SchoolCalendar): SchoolCalendar {
  const count = cal.terms.find((t) => isMakeshift(t) && t.from >= term.from && t.from <= (term.to || term.from));
  const added = count ? { ...withDates(count, term, cal), name: term.name } : { ...term, day: usualFirstDay(term.from, cal) };
  return { ...cal, terms: inOrder([...cal.terms.filter((t) => !isMakeshift(t)), added]) };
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
