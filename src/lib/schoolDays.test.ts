import { describe, expect, it } from "vitest";
import { addDays, dateOf, dayNumber, isDate, minutesOf, timeOf, weekdayOf } from "./dates";
import { easter, publicHolidayOn, publicHolidays } from "./publicHolidays";
import { datesProblem, firstMonday, lastDayOf, mondaysInWords, mondaysOf, nextSchoolDay, schoolDay, stepDay, termOn, usualFirstDay, weekdayOfDay, withDates, withDayOn, withTerm } from "./schoolDays";
import { DEFAULT_SCHOOL_CALENDAR, SchoolCalendar, Term } from "./types";

const TERM_1: Term = { name: "Term 1", from: "2027-01-13", to: "2027-03-19", day: 3 };
const TERM_2: Term = { name: "Term 2", from: "2027-04-06", to: "2027-06-25", day: 7 };
const cal = (more: Partial<SchoolCalendar> = {}): SchoolCalendar => ({ ...DEFAULT_SCHOOL_CALENDAR, terms: [TERM_1, TERM_2], ...more });
/** The days of the cycle from a date on, one for each date: "." where there's no school. */
const days = (from: string, n: number, c: SchoolCalendar) => Array.from({ length: n }, (_, i) => schoolDay(addDays(from, i), c).day ?? ".").join(" ");

describe("dates", () => {
  it("counts with them", () => {
    expect(addDays("2027-02-28", 1)).toBe("2027-03-01");
    expect(addDays("2027-01-01", -1)).toBe("2026-12-31");
    expect(dateOf(dayNumber("2028-02-29"))).toBe("2028-02-29");
    expect(["2027-01-18", "2027-01-20", "2027-01-24"].map(weekdayOf)).toEqual([0, 2, 6]);
    expect(["2027-02-28", "2027-02-29", "2027-2-28", "", "2027-13-01"].map(isDate)).toEqual([true, false, false, false, false]);
    expect(minutesOf("08:45")).toBe(525);
    expect(timeOf(525)).toBe("08:45");
  });
});

describe("South Africa's public holidays", () => {
  it("knows when Easter is", () => {
    expect([2008, 2024, 2025, 2026, 2027, 2028, 2038].map(easter)).toEqual(["2008-03-23", "2024-03-31", "2025-04-20", "2026-04-05", "2027-03-28", "2028-04-16", "2038-04-25"]);
  });

  it("has a year's holidays in order, with the Monday after one on a Sunday", () => {
    expect([...publicHolidays(2027)]).toEqual([
      ["2027-01-01", "New Year's Day"],
      ["2027-03-21", "Human Rights Day"],
      ["2027-03-22", "Human Rights Day (observed)"],
      ["2027-03-26", "Good Friday"],
      ["2027-03-29", "Family Day"],
      ["2027-04-27", "Freedom Day"],
      ["2027-05-01", "Workers' Day"],
      ["2027-06-16", "Youth Day"],
      ["2027-08-09", "National Women's Day"],
      ["2027-09-24", "Heritage Day"],
      ["2027-12-16", "Day of Reconciliation"],
      ["2027-12-25", "Christmas Day"],
      ["2027-12-26", "Day of Goodwill"],
      ["2027-12-27", "Day of Goodwill (observed)"],
    ]);
  });

  it("moves none that falls on a Saturday, and none onto another holiday", () => {
    // 1 May 2027 is a Saturday; 25 December 2022 was a Sunday, with the Day of Goodwill after it.
    expect(publicHolidayOn("2027-05-03")).toBe("");
    expect(publicHolidayOn("2022-12-26")).toBe("Day of Goodwill");
    expect(publicHolidayOn("2022-12-27")).toBe("");
    expect(publicHolidayOn("2023-01-02")).toBe("New Year's Day (observed)");
  });

  it("gives both names when two are on the same date", () => {
    expect(publicHolidayOn("2008-03-21")).toBe("Human Rights Day and Good Friday");
  });
});

describe("the days of a cycle that keeps to the week", () => {
  it("has Day 1 every second Monday, from a term that starts in the middle of a week", () => {
    // Wednesday 13 January is Day 3.
    expect(days("2027-01-13", 14, cal())).toBe("3 4 5 . . 6 7 8 9 10 . . 1 2");
    expect(schoolDay("2027-01-25", cal())).toMatchObject({ day: 1, term: TERM_1 });
    expect(schoolDay("2027-02-08", cal()).day).toBe(1);
  });

  it("loses a public holiday's own day, and only that one", () => {
    // Tuesday 27 April: Freedom Day.
    expect(days("2027-04-26", 4, cal())).toBe("1 . 3 4");
    expect(schoolDay("2027-04-27", cal())).toMatchObject({ day: null, why: "public", name: "Freedom Day", term: TERM_2 });
    expect(days("2027-04-26", 4, cal({ publicHolidays: false }))).toBe("1 2 3 4");
  });

  it("starts each term on the day that the school says", () => {
    // Tuesday 6 April is Day 7, so Mondays are Day 6 and Day 1.
    expect(days("2027-04-06", 7, cal())).toBe("7 8 9 10 . . 1");
    expect(mondaysOf(TERM_1, cal())).toEqual([1, 6]);
    expect(mondaysOf({ ...TERM_1, day: 1 }, cal())).toEqual([4, 9]);
    expect(weekdayOfDay(9, TERM_1, cal())).toBe(3);
    expect(weekdayOfDay(1, { ...TERM_1, day: 1 }, cal())).toBe(2);
  });

  it("knows the holidays, the weekends and the other days off", () => {
    const withBreak = cal({ daysOff: [{ name: "Mid-term break", from: "2027-02-19", to: "2027-02-22" }] });
    expect(schoolDay("2027-02-22", withBreak)).toMatchObject({ day: null, why: "off", name: "Mid-term break" });
    expect(days("2027-02-18", 6, withBreak)).toBe("9 . . . . 2");
    expect(schoolDay("2027-01-04", cal())).toMatchObject({ why: "holidays", name: "School holidays", term: null });
    expect(schoolDay("2027-03-30", cal()).why).toBe("holidays");
    expect(schoolDay("2027-07-05", cal()).why).toBe("unknown");
    expect(schoolDay("2027-01-23", cal()).why).toBe("weekend");
    expect(schoolDay("2027-01-13", DEFAULT_SCHOOL_CALENDAR).why).toBe("unknown");
  });

  it("works with a cycle of a week", () => {
    expect(days("2027-01-13", 8, cal({ cycleDays: 5 }))).toBe("3 4 5 . . 1 2 3");
  });
});

describe("the Mondays of a term", () => {
  it("have the first one's number, on a public holiday too", () => {
    expect(firstMonday(TERM_1, cal())).toEqual({ date: "2027-01-18", day: 6 });
    expect(firstMonday(TERM_2, cal())).toEqual({ date: "2027-04-12", day: 1 });
    expect(firstMonday({ name: "", from: "2027-03-22", to: "", day: 1 }, cal())).toEqual({ date: "2027-03-22", day: 1 });
    expect(firstMonday(TERM_1, cal({ cycleKind: "on" }))).toBeNull();
    expect(firstMonday(TERM_1, cal({ cycleDays: 6 }))).toBeNull();
  });

  it("say when it's Day 1, from a date on", () => {
    expect(mondaysInWords(TERM_1, "2027-01-13", cal())).toBe("Monday 25 Jan is Day 1, and every second Monday after it");
    expect(mondaysInWords(TERM_1, "2027-02-01", cal())).toBe("Monday 8 Feb is Day 1, and every second Monday after it");
    expect(mondaysInWords(TERM_2, "2027-04-06", cal())).toBe("Monday 12 Apr is Day 1, and every second Monday after it");
    expect(mondaysInWords({ ...TERM_1, day: 13 }, "2027-01-13", cal({ cycleDays: 15 }))).toBe("Monday 18 Jan is Day 1, and every third Monday after it");
    expect(mondaysInWords(TERM_1, "2027-01-13", cal({ cycleDays: 5 }))).toBe("every Monday is Day 1");
    expect(mondaysInWords({ ...TERM_1, day: 1 }, "2027-01-13", cal())).toBe("Mondays are Day 4 and Day 9");
    expect(mondaysInWords(TERM_1, "2027-01-13", cal({ cycleDays: 6 }))).toBe("");
  });
});

describe("the days of a cycle that goes on after a day off", () => {
  const on = cal({ cycleDays: 6, cycleKind: "on", terms: [{ ...TERM_2, day: 1 }] });
  it("carries on where it stopped", () => {
    // Freedom Day is the Tuesday of the last week here.
    expect(days("2027-04-06", 14, on)).toBe("1 2 3 4 . . 5 6 1 2 3 . . 4");
    expect(days("2027-04-23", 8, on)).toBe("2 . . 3 . 4 5 6");
    expect(mondaysOf(on.terms[0], on)).toBeNull();
    expect(weekdayOfDay(2, on.terms[0], on)).toBeNull();
  });
});

describe("the next school day", () => {
  it("is found over a weekend and over the holidays", () => {
    expect(nextSchoolDay("2027-01-22", cal())).toMatchObject({ date: "2027-01-25", day: 1 });
    expect(nextSchoolDay("2027-03-19", cal())).toMatchObject({ date: "2027-04-06", day: 7 });
    expect(nextSchoolDay("2027-01-01", cal())).toMatchObject({ date: "2027-01-13", day: 3 });
  });
  it("isn't known after the last term", () => {
    expect(nextSchoolDay("2027-06-25", cal())).toBeNull();
    expect(nextSchoolDay("2027-06-25", DEFAULT_SCHOOL_CALENDAR)).toBeNull();
  });
});

describe("a term without a last day", () => {
  const open = cal({ terms: [{ name: "", from: "2027-01-18", to: "", day: 1 }] });
  it("goes on until another one starts", () => {
    // (41 weeks later.)
    expect(schoolDay("2027-11-01", open).day).toBe(6);
    const two = { ...open, terms: [...open.terms, { name: "Term 2", from: "2027-04-06", to: "2027-06-25", day: 2 }] };
    expect(termOn("2027-04-05", two)?.name).toBe("");
    expect(schoolDay("2027-04-06", two).day).toBe(2);
    expect(schoolDay("2027-06-28", two).why).toBe("unknown");
  });
});

describe("a stretch with a count of its own in a term", () => {
  it("goes before the term that it's in", () => {
    const exams = cal({ terms: [TERM_2, { name: "After the exams", from: "2027-06-14", to: "2027-06-18", day: 1 }] });
    expect(days("2027-06-11", 11, exams)).toBe("5 . . 1 2 . 4 5 . . 1");
  });
});

describe("saying which day it is", () => {
  it("moves the whole count of the term", () => {
    const moved = withDayOn("2027-01-26", 7, cal());
    expect(moved.terms[0].day).toBe(8);
    expect(schoolDay("2027-01-26", moved).day).toBe(7);
    expect(schoolDay("2027-02-01", moved).day).toBe(1);
    expect(moved.terms[1]).toEqual(TERM_2);
  });
  it("starts a count from that week's Monday where there are no terms yet", () => {
    const first = withDayOn("2027-01-20", 8, DEFAULT_SCHOOL_CALENDAR);
    expect(first.terms).toEqual([{ name: "", from: "2027-01-18", to: "", day: 6 }]);
    expect(schoolDay("2027-01-25", first).day).toBe(1);
    expect(withDayOn("2027-01-20", 2, DEFAULT_SCHOOL_CALENDAR).terms[0].day).toBe(10);
    expect(withDayOn("2027-01-20", 2, { ...DEFAULT_SCHOOL_CALENDAR, cycleDays: 7, cycleKind: "on" }).terms).toEqual([{ name: "", from: "2027-01-20", to: "", day: 2 }]);
  });
  it("leaves a day off alone", () => {
    expect(withDayOn("2027-01-23", 4, cal())).toEqual(cal());
  });
});

describe("term dates as they're typed", () => {
  it("has a first day that suits the day of the week", () => {
    expect(usualFirstDay("2027-01-13", cal())).toBe(3);
    expect(usualFirstDay("2027-01-16", cal())).toBe(1);
    expect(usualFirstDay("2027-01-13", cal({ cycleDays: 7 }))).toBe(1);
    expect(usualFirstDay("2027-01-13", cal({ cycleKind: "on" }))).toBe(1);
  });
  it("says what's wrong with them", () => {
    const all = [TERM_1, TERM_2];
    expect(datesProblem(TERM_1, all)).toBe("");
    const late = { ...TERM_1, to: "2027-04-09" };
    expect(datesProblem(late, [late, TERM_2])).toBe("These dates are also in Term 2.");
    expect(datesProblem({ ...TERM_1, to: "2027-01-01" }, all)).toBe("The last day is before the first.");
    expect(datesProblem({ ...TERM_1, from: "" }, all)).toBe("Choose the first day.");
  });
});

describe("looking at the days one by one", () => {
  const cal: SchoolCalendar = { ...DEFAULT_SCHOOL_CALENDAR, terms: [{ name: "Term 1", from: "2027-01-13", to: "2027-03-19", day: 3 }, { name: "Term 2", from: "2027-04-06", to: "2027-06-25", day: 7 }] };
  it("steps over weekends and holidays, but not over a public holiday in the term", () => {
    expect(stepDay("2027-01-22", 1, cal)).toBe("2027-01-25");
    expect(stepDay("2027-01-25", -1, cal)).toBe("2027-01-22");
    expect(stepDay("2027-03-19", 1, cal)).toBe("2027-04-06");
    expect(stepDay("2027-04-06", -1, cal)).toBe("2027-03-19");
    // Freedom Day is a Tuesday.
    expect(stepDay("2027-04-26", 1, cal)).toBe("2027-04-27");
  });
  it("goes to the next weekday where there's no term", () => {
    expect(stepDay("2027-06-25", 1, cal)).toBe("2027-06-28");
    expect(stepDay("2027-01-13", -1, cal)).toBe("2027-01-12");
    expect(stepDay("2027-01-15", 1, DEFAULT_SCHOOL_CALENDAR)).toBe("2027-01-18");
  });
  it("knows when the terms end", () => {
    expect(lastDayOf(cal)).toBe("2027-06-25");
    expect(lastDayOf(withDayOn("2027-08-02", 1, cal))).toBe("");
    expect(lastDayOf(DEFAULT_SCHOOL_CALENDAR)).toBe("");
  });
});

describe("term dates that are typed", () => {
  const TERM_1 = { name: "Term 1", from: "2027-01-13", to: "2027-03-19" };
  it("take over the count that there was without them", () => {
    // Monday 18 January was said to be Day 6, before there were any dates.
    const counted = withDayOn("2027-01-18", 6, DEFAULT_SCHOOL_CALENDAR);
    const typed = withTerm(TERM_1, counted);
    expect(typed.terms).toEqual([{ ...TERM_1, day: 3 }]);
    expect(schoolDay("2027-01-18", typed).day).toBe(6);
    // Another term isn't counted on from there: the school says what it starts with.
    expect(withTerm({ name: "Term 2", from: "2027-04-06", to: "2027-06-25" }, typed).terms).toEqual([{ ...TERM_1, day: 3 }, { name: "Term 2", from: "2027-04-06", to: "2027-06-25", day: 2 }]);
    expect(withTerm({ name: "Term 2", from: "2027-04-06", to: "2027-06-25" }, counted).terms.map((t) => t.day)).toEqual([2]);
  });
  it("leave the days as they are when they're put right", () => {
    const term = { ...TERM_1, day: 3 };
    expect(withDates(term, { from: "2027-01-12", to: "2027-03-19" }, DEFAULT_SCHOOL_CALENDAR).day).toBe(2);
    expect(withDates(term, { from: "2027-01-18", to: "" }, DEFAULT_SCHOOL_CALENDAR)).toEqual({ name: "Term 1", from: "2027-01-18", to: "", day: 6 });
    // None of its dates stayed.
    expect(withDates(term, { from: "2028-01-12", to: "2028-03-17" }, DEFAULT_SCHOOL_CALENDAR).day).toBe(3);
  });
  it("go by the days that count, where the count waits for a day off", () => {
    const on: SchoolCalendar = { ...DEFAULT_SCHOOL_CALENDAR, cycleDays: 6, cycleKind: "on" };
    const term = { name: "Term 2", from: "2027-04-26", to: "2027-06-25", day: 1 };
    // Tuesday the 27th is a holiday.
    expect(withDates(term, { from: "2027-04-28", to: "2027-06-25" }, on).day).toBe(2);
    expect(withDates(term, { from: "2027-04-21", to: "2027-06-25" }, on).day).toBe(4);
  });
});
