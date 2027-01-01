// The timetable by the clock: what's on now, what's next, and the lessons of a
// date. Lessons are kept by the day of the cycle (timetable.csv); which day a
// date is comes from the school's calendar (schoolDays.ts).

import { addDays, minutesOf, weekdayOf } from "./dates";
import { SchoolDay, nextSchoolDay, schoolDay } from "./schoolDays";
import { ClassInfo, SchoolCalendar, TimetableEntry } from "./types";

const isTime = (time: string): boolean => /^\d\d:\d\d$/.test(time);
/** Whether its times can be used. (Someone may have typed others in the file.) */
export const hasTimes = (e: { start: string; end: string }): boolean => isTime(e.start) && isTime(e.end) && e.start < e.end;

export const inTimeOrder = (entries: TimetableEntry[]): TimetableEntry[] =>
  [...entries].sort((a, b) => a.day - b.day || a.start.localeCompare(b.start) || a.end.localeCompare(b.end) || a.className.localeCompare(b.className));

/** The lessons of a day of the cycle, the first one first. */
export const lessonsOfDay = (day: number | null, timetable: TimetableEntry[]): TimetableEntry[] => inTimeOrder(timetable.filter((e) => e.day === day && hasTimes(e)));

/** One class's time at a stretch: a double lesson is one. */
export interface Block {
  lessons: TimetableEntry[];
  start: string;
  end: string;
}

/** Lessons of the same class right after one another are one block, if no more than a few minutes are between them. */
export function blocksOf(lessons: TimetableEntry[]): Block[] {
  const blocks: Block[] = [];
  for (const e of lessons) {
    const last = blocks[blocks.length - 1];
    const gap = last ? minutesOf(e.start) - minutesOf(last.end) : 0;
    if (last && last.lessons[0].className === e.className && last.lessons[0].name === e.name && gap >= 0 && gap <= 5) {
      last.lessons.push(e);
      last.end = e.end;
    } else blocks.push({ lessons: [e], start: e.start, end: e.end });
  }
  return blocks;
}

export interface NowAndNext {
  today: SchoolDay;
  /** The lesson that's on; null between lessons. */
  now: Block | null;
  /** The next one, and its date: today, or the next day with lessons. Null if it isn't known. */
  next: { block: Block; on: SchoolDay } | null;
}

/** What's on at a moment (by the teacher's own clock), and what's next. */
export function nowAndNext(date: string, time: string, timetable: TimetableEntry[], cal: SchoolCalendar): NowAndNext {
  const today = schoolDay(date, cal);
  const blocks = blocksOf(lessonsOfDay(today.day, timetable));
  // (Where two are at the same time, the one that began last is on.)
  const now = [...blocks].reverse().find((b) => b.start <= time && time < b.end) ?? null;
  const later = blocks.find((b) => b !== now && b.start > time);
  if (later) return { today, now, next: { block: later, on: today } };
  // Somewhere in the cycle there are lessons, so it's in the next one that comes round, if any.
  const days = new Set(timetable.filter(hasTimes).map((e) => e.day));
  for (let on = nextSchoolDay(date, cal), n = 0; on && n < cal.cycleDays * 2; on = nextSchoolDay(on.date, cal), n++) {
    if (days.has(on.day!)) return { today, now, next: { block: blocksOf(lessonsOfDay(on.day, timetable))[0], on } };
  }
  return { today, now, next: null };
}

/** Lessons at the same time stand side by side: which place each one has, and out of how many. */
export function sideBySide(lessons: TimetableEntry[]): Array<{ entry: TimetableEntry; place: number; of: number }> {
  const placed: Array<{ entry: TimetableEntry; place: number; of: number }> = [];
  // Those that touch one another, one after the other.
  let group: typeof placed = [];
  let until = "";
  for (const entry of lessons) {
    if (entry.start >= until) group = [];
    const taken = group.filter((g) => g.entry.end > entry.start).map((g) => g.place);
    let place = 0;
    while (taken.includes(place)) place++;
    const one = { entry, place, of: 1 };
    group.push(one);
    placed.push(one);
    const of = Math.max(...group.map((g) => g.place)) + 1;
    for (const g of group) g.of = of;
    until = group.reduce((last, g) => (g.entry.end > last ? g.entry.end : last), "");
  }
  return placed;
}

/** The class that a lesson is of, if it's one that's in use. */
export const classOf = (e: TimetableEntry, classes: ClassInfo[]): ClassInfo | undefined => (e.className ? classes.find((c) => c.name === e.className && !c.archived) : undefined);

/** What a lesson is called. */
export const lessonName = (e: TimetableEntry): string => e.className || e.name || "Lesson";

/** "25 min", "1 h 10 min", "2 h". */
export function lengthInWords(minutes: number): string {
  const [h, m] = [Math.floor(minutes / 60), minutes % 60];
  return [h > 0 && `${h} h`, (m > 0 || h === 0) && `${m} min`].filter(Boolean).join(" ");
}

const WEEKDAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
export const weekdayName = (date: string): string => WEEKDAYS[weekdayOf(date)];

/** A date as somebody would say it: "today", "tomorrow", "on Thursday", "on Tuesday 6 April". */
export function whenInWords(date: string, today: string, dayAndMonth: (date: string) => string): string {
  if (date === today) return "today";
  if (date === addDays(today, 1)) return "tomorrow";
  return date > today && date < addDays(today, 7) ? `on ${weekdayName(date)}` : `on ${weekdayName(date)} ${dayAndMonth(date)}`;
}

/** The periods of a block: "Period 3", "Periods 3–4"; "" if none is known. */
export function periodsOf({ lessons }: Block): string {
  const periods = lessons.map((e) => e.period.trim()).filter(Boolean);
  if (periods.length === 0) return "";
  const text = periods.length === 1 ? periods[0] : `${periods[0]}–${periods[periods.length - 1]}`;
  return /^\d/.test(text) ? `Period${/^\d+$/.test(text) ? "" : "s"} ${text}` : text;
}
/** Its room, or rooms. */
export const roomOf = ({ lessons }: Block): string => [...new Set(lessons.map((e) => e.room.trim()).filter(Boolean))].join(", ");

/** What's wrong with a lesson as it's typed, for the teacher to put right: "" if nothing is. */
export function lessonProblem(e: TimetableEntry): string {
  if (!e.className && !e.name.trim()) return "Choose the class, or type what it is.";
  if (!isTime(e.start) || !isTime(e.end)) return "Fill in when it starts and ends.";
  return e.start < e.end ? "" : "It ends before it starts.";
}

/** Another lesson at the same time; undefined if there's none. */
export const clashWith = (e: TimetableEntry, timetable: TimetableEntry[]): TimetableEntry | undefined =>
  hasTimes(e) ? timetable.find((x) => x !== e && x.day === e.day && hasTimes(x) && x.start < e.end && e.start < x.end) : undefined;

/** The times that lessons are at, which is what a new one is likely to have. Most used first, then by the clock. */
export function usualTimes(timetable: TimetableEntry[]): Array<{ start: string; end: string; period: string }> {
  const times = new Map<string, { start: string; end: string; period: string; n: number }>();
  for (const e of timetable.filter(hasTimes)) {
    const key = `${e.start}–${e.end}`;
    const one = times.get(key) ?? { start: e.start, end: e.end, period: "", n: 0 };
    times.set(key, { ...one, period: one.period || e.period, n: one.n + 1 });
  }
  return [...times.values()]
    .sort((a, b) => b.n - a.n)
    .slice(0, 12)
    .sort((a, b) => a.start.localeCompare(b.start) || a.end.localeCompare(b.end))
    .map(({ start, end, period }) => ({ start, end, period }));
}
