import { describe, expect, it } from "vitest";
import { CalendarChoices, NO_CALENDAR_CHOICES, Now, planCalendar, readingOf } from "./calendarPlan";
import { addDays } from "./dates";
import { CalendarEvent } from "./ics";
import { schoolDay } from "./schoolDays";
import { ClassInfo, DEFAULT_SCHOOL_CALENDAR, SchoolCalendar, Term, TimetableEntry } from "./types";

const TODAY = "2027-01-11";
const TERM_1: Term = { name: "Term 1", from: "2027-01-13", to: "2027-03-19", day: 3 };
const TERM_2: Term = { name: "Term 2", from: "2027-04-06", to: "2027-06-25", day: 7 };
/** As the school has it. */
const SCHOOL: SchoolCalendar = { ...DEFAULT_SCHOOL_CALENDAR, terms: [TERM_1, TERM_2] };
const cls = (name: string): ClassInfo => ({ name, year: "", subject: "", room: "", notes: "", archived: false, color: "" });
const event = (date: string, title: string, start = "", end = "", more: Partial<CalendarEvent> = {}): CalendarEvent => ({ title, place: "", notes: "", date, lastDate: date, start, end, ...more });

const WEEKS: Record<number, string[]> = { 1: ["10A 07:45", "11B 08:30"], 2: ["12C 10:00"], 3: ["10A 11:00"], 5: ["11B 07:45"], 6: ["12C 07:45"], 8: ["10A 12:00"], 10: ["11B 08:30"] };
const lessonsOf = (school: SchoolCalendar, from = "2027-01-01", to = "2027-06-30"): CalendarEvent[] => {
  const all: CalendarEvent[] = [];
  for (let d = from; d <= to; d = addDays(d, 1))
    for (const l of WEEKS[schoolDay(d, school).day ?? 0] ?? []) {
      const [title, start] = l.split(" ");
      all.push(event(d, title, start, `${start.slice(0, 2)}:59`));
    }
  return all;
};
const DATES = [event("2027-01-13", "Term 1 begins"), event("2027-02-19", "Half-term", "", "", { lastDate: "2027-02-22" }), event("2027-03-19", "Term 1 ends"), event("2027-04-06", "Term 2 begins"), event("2027-06-25", "Term 2 ends")];

const NOW: Now = { classes: ["10A", "11B", "12C"].map(cls), timetable: [], calendar: DEFAULT_SCHOOL_CALENDAR };
const plan = (events: CalendarEvent[], now: Partial<Now> = {}, choices: Partial<CalendarChoices> = {}, today = TODAY) => {
  const all = { ...NOW, ...now };
  return planCalendar(readingOf(events, all, today), all, { ...NO_CALENDAR_CHOICES, ...choices }, today);
};
const inShort = (entries: TimetableEntry[]) => entries.map((e) => `${e.day} ${e.start} ${e.className || e.name}`);
const TIMETABLE = ["1 07:45 10A", "1 08:30 11B", "2 10:00 12C", "3 11:00 10A", "5 07:45 11B", "6 07:45 12C", "8 12:00 10A", "10 08:30 11B"];

describe("a calendar with lessons, and no term dates yet", () => {
  it("asks which day of the cycle the first one is, and takes the first Monday for Day 1 until then", () => {
    const p = plan(lessonsOf(SCHOOL));
    // (The lessons start on Wednesday the 13th.)
    expect(p.ask).toEqual({ date: "2027-01-13", day: 3 });
    expect(p.calendar.terms).toEqual([{ name: "", from: "2027-01-13", to: "", day: 3 }]);
    // In the middle of the term, it's today.
    expect(plan(lessonsOf(SCHOOL), {}, {}, "2027-02-01").ask).toEqual({ date: "2027-02-01", day: 6 });
    expect(inShort(p.timetable)).toEqual(TIMETABLE);
    expect(p).toMatchObject({ lessons: 8, terms: [], daysOff: [], lastLesson: "" });
  });

  it("has the same lessons on the same dates, whatever the teacher calls that day", () => {
    const p = plan(lessonsOf(SCHOOL, "2027-01-13", "2027-03-19"), {}, { days: { "2027-01-13": 8 } });
    expect(p.ask?.day).toBe(8);
    expect(inShort(p.timetable)[0]).toBe("1 07:45 12C");
    const on = (date: string) => inShort(p.timetable.filter((e) => e.day === schoolDay(date, p.calendar).day)).map((l) => l.replace(/^\d+ /, ""));
    for (const date of ["2027-01-13", "2027-01-18", "2027-01-25", "2027-03-19"]) expect(on(date)).toEqual((WEEKS[schoolDay(date, SCHOOL).day!] ?? []).map((l) => l.split(" ").reverse().join(" ")));
  });

  it("knows it by itself if the calendar says", () => {
    const marked = lessonsOf(SCHOOL).map((e) => ({ ...e, notes: `Day ${schoolDay(e.date, SCHOOL).day}` }));
    expect(plan(marked).ask).toMatchObject({ date: "2027-01-13", day: 3 });
    const six: SchoolCalendar = { ...SCHOOL, cycleDays: 6, cycleKind: "on", terms: [{ ...TERM_1, day: 1 }] };
    const p = plan(lessonsOf(six).map((e) => ({ ...e, title: `${e.title} Day ${schoolDay(e.date, six).day}` })), { calendar: { ...DEFAULT_SCHOOL_CALENDAR, cycleKind: "on" } });
    expect(p.calendar.cycleDays).toBe(6);
    expect(inShort(p.timetable)).toEqual(TIMETABLE.slice(0, 6));
  });
});

describe("a calendar with lessons and the terms", () => {
  it("counts each term from its own first day, as the lessons have it", () => {
    const p = plan([...lessonsOf(SCHOOL), ...DATES]);
    expect(p.ask).toBeNull();
    expect(p.calendar.terms).toEqual([TERM_1, TERM_2]);
    expect(p.calendar.daysOff).toEqual([{ name: "Half-term", from: "2027-02-19", to: "2027-02-22" }]);
    // Only the lessons of the second term can say what day it starts on: that follows from the first one's.
    expect(p.terms).toEqual([{ term: TERM_1, isFound: true, says: null, isGuess: true }, { term: TERM_2, isFound: true, says: null, isGuess: false }]);
    expect(inShort(p.timetable)).toEqual(TIMETABLE);
  });

  it("turns all of it when the teacher gives the first term another day", () => {
    const p = plan([...lessonsOf(SCHOOL), ...DATES], {}, { days: { "2027-01-13": 8 } });
    expect(p.calendar.terms.map((t) => t.day)).toEqual([8, 2]);
    expect(p.terms.map((t) => t.isGuess)).toEqual([false, false]);
    expect(inShort(p.timetable)[0]).toBe("1 07:45 12C");
    // Another day for the second one only: the lessons say that isn't right.
    const q = plan([...lessonsOf(SCHOOL), ...DATES], {}, { days: { "2027-04-06": 2 } });
    expect(q.terms.map((t) => [t.term.day, t.says])).toEqual([[3, null], [2, 7]]);
  });

  it("has no use for the terms of last year, unless the lessons are as old", () => {
    const last = [event("2026-10-06", "Term 4 begins"), event("2026-10-19", "Mid-term break"), event("2026-12-04", "Term 4 ends")];
    expect(plan([...lessonsOf(SCHOOL), ...DATES, ...last]).calendar).toEqual(plan([...lessonsOf(SCHOOL), ...DATES]).calendar);
    const old: SchoolCalendar = { ...DEFAULT_SCHOOL_CALENDAR, terms: [{ name: "Term 4", from: "2026-10-06", to: "2026-12-04", day: 2 }] };
    const p = plan([...lessonsOf(old, "2026-10-06", "2026-12-04"), ...DATES, ...last]);
    expect(p.lastLesson).toBe("2026-12-04");
    expect(p.calendar.terms.map((t) => t.name)).toEqual(["Term 4", "Term 1", "Term 2"]);
    expect(p.lessons).toBe(8);
    expect(plan(last).terms.map((t) => t.term.name)).toEqual(["Term 4"]);
  });

  it("uses them as the teacher puts them right, or not at all", () => {
    const moved = [{ ...TERM_1, day: 0 }, { ...TERM_2, from: "2027-04-07", day: 1 }];
    const p = plan([...lessonsOf(SCHOOL), ...DATES], {}, { terms: moved, daysOff: [] });
    expect(p.calendar.terms).toEqual([TERM_1, { ...TERM_2, from: "2027-04-07", day: 1 }]);
    expect(p.terms[1].says).toBe(8);
    expect(p.calendar.daysOff).toEqual([]);
    expect(plan([...lessonsOf(SCHOOL), ...DATES], {}, { isWithoutDates: true })).toMatchObject({ daysOff: [], terms: [], ask: { date: "2027-01-13" } });
  });
});

describe("a calendar read when there's something already", () => {
  const entry = (day: number, start: string, className: string, calendarTitle = className): TimetableEntry => ({ day, start, end: `${start.slice(0, 2)}:59`, className, name: "", room: "", period: "", calendarTitle });
  const timetable = plan(lessonsOf(SCHOOL)).timetable;

  it("goes by the terms in the settings, and says where the lessons disagree", () => {
    const p = plan(lessonsOf(SCHOOL), { calendar: { ...SCHOOL, terms: [TERM_1, { ...TERM_2, day: 2 }] } });
    expect(p.ask).toBeNull();
    expect(p.terms).toEqual([{ term: TERM_1, isFound: false, says: null, isGuess: false }, { term: { ...TERM_2, day: 2 }, isFound: false, says: 7, isGuess: false }]);
    expect(inShort(p.timetable)).toEqual(TIMETABLE);
  });

  it("changes only the dates if it's the school's calendar, and keeps the count", () => {
    const makeshift: SchoolCalendar = { ...DEFAULT_SCHOOL_CALENDAR, terms: [{ name: "", from: "2027-01-18", to: "", day: 6 }], daysOff: [{ name: "Open day", from: "2027-03-01", to: "2027-03-01" }] };
    const p = plan(DATES, { calendar: makeshift, timetable });
    expect(p.timetable).toBe(timetable);
    expect(p).toMatchObject({ lessons: 0, ask: null, typed: [] });
    // Term 2 isn't counted on from there: the school says which day it starts on.
    expect(p.calendar.terms).toEqual([TERM_1, { ...TERM_2, day: 2 }]);
    expect(p.calendar.daysOff.map((d) => d.name)).toEqual(["Half-term", "Open day"]);
    expect(plan(DATES, { calendar: { ...SCHOOL, terms: [TERM_1, { ...TERM_2, from: "2027-04-07", day: 8 }] } }).calendar.terms).toEqual([TERM_1, TERM_2]);
  });

  it("keeps the terms of another year", () => {
    const old: Term = { name: "Term 4", from: "2026-10-06", to: "2026-12-04", day: 2 };
    expect(plan(DATES, { calendar: { ...SCHOOL, terms: [old] } }).calendar.terms.map((t) => t.from)).toEqual(["2026-10-06", "2027-01-13", "2027-04-06"]);
  });

  it("knows the day in a new term from the timetable that there is", () => {
    const p = plan(lessonsOf(SCHOOL, "2027-04-01"), { timetable, calendar: { ...DEFAULT_SCHOOL_CALENDAR, terms: [{ name: "", from: "2027-01-18", to: "", day: 6 }] } }, {}, "2027-04-05");
    // Tuesday 6 April is Day 7.
    expect(p.terms).toEqual([]);
    expect(schoolDay("2027-04-06", p.calendar).day).toBe(7);
    expect(inShort(p.timetable)).toEqual(TIMETABLE);
  });

  it("keeps the lessons that were typed, where there's no other at that time", () => {
    const now = { timetable: [entry(1, "13:00", "12C", ""), entry(2, "10:30", "11B", ""), entry(4, "09:00", "10A", "Old set")] };
    const p = plan(lessonsOf(SCHOOL), now);
    expect(inShort(p.timetable)).toEqual([...TIMETABLE.slice(0, 2), "1 13:00 12C", ...TIMETABLE.slice(2)]);
    expect(p.typed).toEqual([now.timetable[0]]);
    expect(inShort(plan(lessonsOf(SCHOOL), now, { isWithoutTyped: true }).timetable)).toEqual(TIMETABLE);
  });

  it("takes what the teacher links or leaves out", () => {
    const mondays = Array.from({ length: 9 }, (_, i) => event(addDays("2027-01-18", 7 * i), "Duty", "10:00", "10:20"));
    const all = [...lessonsOf(SCHOOL, "2027-01-13", "2027-03-19"), ...mondays];
    const p = plan(all, {}, { groups: { duty: "", "11b": null, "12c": "10A" } });
    expect(inShort(p.timetable)).toEqual(["1 07:45 10A", "1 10:00 Duty", "2 10:00 10A", "3 11:00 10A", "6 07:45 10A", "6 10:00 Duty", "8 12:00 10A"]);
    expect(Object.fromEntries(p.groups.map((g) => [g.group.key, [g.choice, g.perCycle]]))).toEqual({ "10a": ["10A", 3], "11b": [null, 0], "12c": ["10A", 2], duty: ["", 2] });
    expect(plan(all).groups.find((g) => g.group.key === "duty")?.choice).toBeNull();
  });

  it("says that it's an old one", () => {
    expect(plan(lessonsOf(SCHOOL), {}, {}, "2027-07-10").lastLesson).toBe("2027-06-25");
  });
});
