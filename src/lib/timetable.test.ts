import { describe, expect, it } from "vitest";
import { shortDate } from "./format";
import { blocksOf, clashWith, lengthInWords, lessonProblem, lessonsOfDay, nowAndNext, periodsOf, roomOf, sideBySide, usualTimes, whenInWords } from "./timetable";
import { DEFAULT_SCHOOL_CALENDAR, SchoolCalendar, TimetableEntry } from "./types";

const CAL: SchoolCalendar = { ...DEFAULT_SCHOOL_CALENDAR, terms: [{ name: "Term 1", from: "2027-01-13", to: "2027-03-19", day: 3 }, { name: "Term 2", from: "2027-04-06", to: "2027-06-25", day: 7 }] };
/** "6 07:45-08:30 10A Lab 2 P1" */
const lesson = (text: string): TimetableEntry => {
  const m = /^(\d+) (\S+)-(\S+) (\S+)(?: (Lab \d))?(?: P(\d))?$/.exec(text)!;
  return { day: Number(m[1]), start: m[2], end: m[3], className: m[4], name: "", room: m[5] ?? "", period: m[6] ?? "", calendarTitle: "" };
};
// Monday 18 January is Day 6.
const TIMETABLE = ["6 11:00-11:45 10A Lab 2 P4", "6 07:45-08:30 10A Lab 2 P1", "6 08:30-09:15 11B Lab 2 P2", "6 09:15-10:00 11B Lab 3 P3", "8 08:30-09:15 12C Lab 1 P2", "1 07:45-08:30 11B Lab 2 P1"].map(lesson);
const at = (date: string, time: string, timetable = TIMETABLE) => {
  const { now, next } = nowAndNext(date, time, timetable, CAL);
  const say = (b: { lessons: TimetableEntry[]; start: string; end: string } | undefined | null) => (b ? `${b.lessons[0].className} ${b.start}-${b.end}` : "");
  return [say(now), next ? `${say(next.block)} ${next.on.date} Day ${next.on.day}` : ""];
};

describe("now and next", () => {
  it("is the lesson that's on, and the one after it", () => {
    expect(at("2027-01-18", "07:45")).toEqual(["10A 07:45-08:30", "11B 08:30-10:00 2027-01-18 Day 6"]);
    expect(at("2027-01-18", "08:29")).toEqual(["10A 07:45-08:30", "11B 08:30-10:00 2027-01-18 Day 6"]);
    // A double lesson is one.
    expect(at("2027-01-18", "09:20")).toEqual(["11B 08:30-10:00", "10A 11:00-11:45 2027-01-18 Day 6"]);
  });
  it("is only the next one between lessons and before the first", () => {
    expect(at("2027-01-18", "06:30")).toEqual(["", "10A 07:45-08:30 2027-01-18 Day 6"]);
    expect(at("2027-01-18", "10:30")).toEqual(["", "10A 11:00-11:45 2027-01-18 Day 6"]);
  });
  it("is on the next day with lessons after the last one, over a day without any, a weekend and the holidays", () => {
    expect(at("2027-01-18", "11:45")).toEqual(["", "12C 08:30-09:15 2027-01-20 Day 8"]);
    expect(at("2027-01-22", "12:00")).toEqual(["", "11B 07:45-08:30 2027-01-25 Day 1"]);
    expect(at("2027-01-23", "09:00")).toEqual(["", "11B 07:45-08:30 2027-01-25 Day 1"]);
    expect(at("2027-03-19", "15:00")).toEqual(["", "12C 08:30-09:15 2027-04-07 Day 8"]);
  });
  it("isn't known after the last term, or without a timetable", () => {
    expect(at("2027-06-25", "15:00")).toEqual(["", ""]);
    expect(at("2027-01-18", "08:00", [])).toEqual(["", ""]);
    expect(nowAndNext("2027-01-18", "08:00", TIMETABLE, DEFAULT_SCHOOL_CALENDAR)).toMatchObject({ now: null, next: null, today: { why: "unknown" } });
  });
  it("is the one that began last where two are at the same time", () => {
    expect(at("2027-01-18", "08:10", [...TIMETABLE, lesson("6 08:00-08:30 12C")])[0]).toBe("12C 08:00-08:30");
  });
});

describe("the lessons of a day", () => {
  it("are in the order of the clock, without those whose times can't be read", () => {
    expect(lessonsOfDay(6, [...TIMETABLE, { ...lesson("6 08:00-08:30 12C"), start: "soon" }]).map((e) => e.start)).toEqual(["07:45", "08:30", "09:15", "11:00"]);
    expect(lessonsOfDay(null, TIMETABLE)).toEqual([]);
  });
  it("are one block for a class that's taught twice in a row", () => {
    const blocks = blocksOf(lessonsOfDay(6, TIMETABLE));
    expect(blocks.map((b) => [b.start, b.end, periodsOf(b), roomOf(b)])).toEqual([
      ["07:45", "08:30", "Period 1", "Lab 2"],
      ["08:30", "10:00", "Periods 2–3", "Lab 2, Lab 3"],
      ["11:00", "11:45", "Period 4", "Lab 2"],
    ]);
    // With a break in between, they're two.
    expect(blocksOf(["1 08:00-08:45 10A", "1 09:05-09:50 10A"].map(lesson))).toHaveLength(2);
  });
});

describe("lessons at the same time", () => {
  it("stand side by side, and the others have all the room", () => {
    const places = (...texts: string[]) => sideBySide(texts.map(lesson)).map((p) => `${p.place + 1}/${p.of}`);
    expect(places("1 08:00-09:00 10A", "1 09:00-10:00 11B")).toEqual(["1/1", "1/1"]);
    expect(places("1 08:00-09:00 10A", "1 08:30-09:30 11B", "1 09:00-10:00 12C", "1 10:00-11:00 10A")).toEqual(["1/2", "2/2", "1/2", "1/1"]);
    expect(places("1 08:00-09:00 10A", "1 08:00-09:00 11B", "1 08:10-08:30 12C")).toEqual(["1/3", "2/3", "3/3"]);
  });
});

describe("in words", () => {
  it("says how long, and when", () => {
    expect([0, 25, 60, 70, 125].map(lengthInWords)).toEqual(["0 min", "25 min", "1 h", "1 h 10 min", "2 h 5 min"]);
    expect(["2027-01-18", "2027-01-19", "2027-01-22", "2027-01-25"].map((d) => whenInWords(d, "2027-01-18", shortDate))).toEqual(["today", "tomorrow", "on Friday", "on Monday 25 Jan"]);
  });
});

describe("a lesson that's typed", () => {
  it("needs a class or a name, and times in order", () => {
    const e = lesson("1 08:00-08:45 10A");
    expect(lessonProblem(e)).toBe("");
    expect(lessonProblem({ ...e, className: "" })).toBe("Choose the class, or type what it is.");
    expect(lessonProblem({ ...e, className: "", name: "Duty" })).toBe("");
    expect(lessonProblem({ ...e, end: "" })).toBe("Fill in when it starts and ends.");
    expect(lessonProblem({ ...e, end: "08:00" })).toBe("It ends before it starts.");
  });
  it("can be at the same time as another", () => {
    expect(clashWith(lesson("6 08:00-08:45 12C"), TIMETABLE)?.className).toBe("10A");
    expect(clashWith(lesson("6 10:00-11:00 12C"), TIMETABLE)).toBeUndefined();
    expect(clashWith(TIMETABLE[0], TIMETABLE)).toBeUndefined();
  });
  it("is likely to be at a time that others are at", () => {
    expect(usualTimes(TIMETABLE).map((t) => `${t.start} P${t.period}`)).toEqual(["07:45 P1", "08:30 P2", "09:15 P3", "11:00 P4"]);
  });
});
