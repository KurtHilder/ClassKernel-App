import { describe, expect, it } from "vitest";
import {
  CalendarGroup, Chosen, classMeant, cycleIn, dayMarks, firstDayBy, groupsIn, isWaiting, isWithoutDetails, linkLessons, looseLessons, periodIn, roomIn, tidyTitle, timetableFrom,
} from "./calendarLessons";
import { addDays, weekdayOf } from "./dates";
import { CalendarEvent } from "./ics";
import { schoolDay } from "./schoolDays";
import { ClassInfo, DEFAULT_SCHOOL_CALENDAR, SchoolCalendar, Term, TimetableEntry } from "./types";

const TODAY = "2027-01-11";
const TERM_1: Term = { name: "Term 1", from: "2027-01-13", to: "2027-03-19", day: 3 };
const TERM_2: Term = { name: "Term 2", from: "2027-04-06", to: "2027-06-25", day: 7 };
const CAL: SchoolCalendar = { ...DEFAULT_SCHOOL_CALENDAR, terms: [TERM_1, TERM_2] };
const cls = (name: string, more: Partial<ClassInfo> = {}): ClassInfo => ({ name, year: "", subject: "", room: "", notes: "", archived: false, color: "", ...more });
const event = (date: string, title: string, start = "08:00", end = "08:45", more: Partial<CalendarEvent> = {}): CalendarEvent => ({ title, place: "", notes: "", date, lastDate: date, start, end, ...more });

/** What's on each day of the cycle: [title, start, end, room]. */
const WEEKS: Record<number, Array<[string, string, string, string]>> = {
  1: [["10A PHSC", "07:45", "08:30", "Lab 2"], ["11B PHSC", "08:30", "09:15", "Lab 2"]],
  2: [["12C PHSC", "10:00", "10:45", "Lab 1"]],
  3: [["9C NS", "08:30", "09:15", "Lab 2"], ["10A PHSC", "11:00", "11:45", "Lab 2"]],
  5: [["11B PHSC", "07:45", "08:30", "Lab 2"]],
  6: [["12C PHSC", "07:45", "08:30", "Lab 1"], ["12C PHSC", "08:30", "09:15", "Lab 1"]],
  8: [["10A PHSC", "12:00", "12:45", "Lab 2"]],
  10: [["11B PHSC", "08:30", "09:15", "Lab 2"]],
};
/** Every lesson on its date, as a school system writes them. */
const lessonsOf = (cal: SchoolCalendar, from = "2027-01-01", to = "2027-06-30"): CalendarEvent[] => {
  const all: CalendarEvent[] = [];
  for (let d = from; d <= to; d = addDays(d, 1)) for (const [title, start, end, place] of WEEKS[schoolDay(d, cal).day ?? 0] ?? []) all.push(event(d, title, start, end, { place }));
  return all;
};
const CLASSES = [cls("10A"), cls("11B 2027", { subject: "Physical Sciences" }), cls("12C"), cls("7B-Science")];
const groups = (events: CalendarEvent[], classes = CLASSES, known: TimetableEntry[] = []) => groupsIn(events, classes, known, TODAY);
const taken = (all: CalendarGroup[]): Chosen[] => all.filter((g) => g.isLesson).map((group) => ({ group, className: group.className }));
const table = (events: CalendarEvent[], cal = CAL, today = TODAY) => timetableFrom(taken(groups(events)), (d) => schoolDay(d, cal).day, today);
const inShort = (entries: TimetableEntry[]) => entries.map((e) => `${e.day} ${e.start}-${e.end} ${e.className || `(${e.name})`}${e.room && ` ${e.room}`}${e.period && ` P${e.period}`}`);

const THE_TIMETABLE = [
  "1 07:45-08:30 10A Lab 2",
  "1 08:30-09:15 11B 2027 Lab 2",
  "2 10:00-10:45 12C Lab 1",
  "3 08:30-09:15 (9C NS) Lab 2",
  "3 11:00-11:45 10A Lab 2",
  "5 07:45-08:30 11B 2027 Lab 2",
  "6 07:45-08:30 12C Lab 1",
  "6 08:30-09:15 12C Lab 1",
  "8 12:00-12:45 10A Lab 2",
  "10 08:30-09:15 11B 2027 Lab 2",
];

describe("what an event says", () => {
  it("has the class without the period, the day and the times", () => {
    expect(["P3 - 10A PHSC (Day 5)", "Period 3: 10A", "10A PHSC 08:00-08:45", "Day 2 P1-2 Physical Sciences 10A", "10A (P4)", "Period 3", "P1 and P2 11B"].map(tidyTitle)).toEqual(["10A PHSC", "10A", "10A PHSC", "Physical Sciences 10A", "10A", "Period 3", "11B"]);
  });
  it("has the period and the room", () => {
    const of = (title: string, more: Partial<CalendarEvent> = {}) => event("2027-01-18", title, "08:00", "08:45", more);
    expect([of("P3 - 10A"), of("10A Period 03"), of("10A", { notes: "Class: 10A\nPeriod: 5\nDay: 2" }), of("10A P5-6"), of("10A"), of("10A p.m.")].map(periodIn)).toEqual(["3", "3", "5", "5–6", "", ""]);
    expect([of("x", { place: "Lab 2" }), of("x", { place: "Microsoft Teams Meeting" }), of("x", { notes: "Room: 14\nBring books" }), of("x", { place: "https://meet.example.com/abc" }), of("x")].map(roomIn)).toEqual(["Lab 2", "", "14", "", ""]);
  });
});

describe("the class that's meant", () => {
  const meant = (text: string, classes: ClassInfo[], today = TODAY) => classMeant(text, classes, today);
  it.each([
    ["10A PHSC", "10A"],
    ["Physical Sciences (10A)", "10A"],
    ["Gr 10 A", "10A"],
    ["PHSC10A", "10A"],
    ["10A - Newton's second law", "10A"],
    ["Lab 2: 11B", "11B 2027"],
    ["10A Maths", "10A"],
    ["11B Maths", ""],
    ["10B", ""],
    ["Dentist", ""],
    ["Key L", "Key L"],
    ["8 Key L NS", "Key L"],
  ])("%s → %s", (text, name) => expect(meant(text, [...CLASSES, cls("Key L")])).toBe(name));

  it("is this year's, and never one that's archived or over", () => {
    const classes = [cls("10A 2026"), cls("10A 2027"), cls("11B", { archived: true }), cls("12C 2025")];
    expect(["10A", "11B", "12C"].map((t) => meant(t, classes))).toEqual(["10A 2027", "", ""]);
    expect(meant("10A 2026", classes, "2026-08-01")).toBe("10A 2026");
    expect(meant("10A", classes, "2026-08-01")).toBe("10A 2026");
    // In November it's next year's timetable.
    expect(meant("10A", classes, "2026-11-20")).toBe("10A 2027");
  });

  it("is the only one of its grade where the calendar names no more than that", () => {
    const classes = [cls("Grade 11", { year: "11" }), cls("10A", { year: "10" }), cls("10B", { year: "10" })];
    expect(meant("Gr 11 Physical Sciences", classes)).toBe("Grade 11");
    expect(meant("Grade 10 Physical Sciences", classes)).toBe("");
    expect(meant("Physical Sciences", classes)).toBe("");
  });

  it("isn't guessed when two could be", () => {
    expect(meant("10A", [cls("10A Maths"), cls("10A Science")])).toBe("");
    expect(meant("10A Maths", [cls("10A Maths"), cls("10A Science")])).toBe("10A Maths");
  });
});

describe("finding the lessons in a calendar", () => {
  const others = [
    ...["2027-01-18", "2027-01-25", "2027-02-01", "2027-02-08"].map((d) => event(d, "Staff meeting", "14:30", "15:30")),
    ...["2027-01-14", "2027-01-21", "2027-01-28"].map((d) => event(d, "10A Mentor period", "07:20", "07:40")),
    event("2027-02-02", "Dentist", "15:00", "15:30"),
    event("2027-02-03", "10A Parents' evening", "18:00", "20:00"),
    event("2027-02-04", "10A outing", "", ""),
    event("2027-02-06", "Saturday school 10A", "08:00", "09:00"),
  ];
  it("knows lessons by the class in them, and leaves the rest out", () => {
    const all = groups([...lessonsOf(CAL), ...others]);
    expect(all.filter((g) => g.isLesson).map((g) => `${g.title} → ${g.className}`).sort()).toEqual(["10A PHSC → 10A", "10A Parents' evening → 10A", "11B PHSC → 11B 2027", "12C PHSC → 12C", "9C NS → "]);
    expect(all.filter((g) => !g.isLesson).map((g) => g.title)).toEqual(["Staff meeting", "10A Mentor period", "Dentist"]);
    expect(inShort(table([...lessonsOf(CAL), ...others]).entries)).toEqual(THE_TIMETABLE);
  });

  it("finds the class elsewhere if the title doesn't say", () => {
    const events = ["10A", "11B", "10A"].map((c, i) => event(addDays("2027-01-18", i), "Physical Sciences", "08:00", "08:45", { notes: `Teacher: me\nClass: ${c}` }));
    expect(groups(events).map((g) => [g.title, g.className, g.events.length])).toEqual([["Physical Sciences 10A", "10A", 2], ["Physical Sciences 11B", "11B 2027", 1]]);
    expect(groups([event("2027-01-18", "Science", "08:00", "08:45", { place: "12C" })])[0].className).toBe("12C");
  });

  it("puts lessons together that are each called after what they're about", () => {
    const topics = ["Forces", "Energy", "Momentum", "Test 1"].map((t, i) => event(addDays("2027-01-18", 14 * i), `10A: ${t}`));
    const [group, ...rest] = groups(topics);
    expect(rest).toEqual([]);
    expect(group).toMatchObject({ title: "10A: Forces", others: 3, className: "10A", isLesson: true });
    expect(inShort(table(topics).entries)).toEqual(["6 08:00-08:45 10A"]);
  });

  it("keeps what the teacher linked before", () => {
    const known: TimetableEntry = { day: 1, start: "08:00", end: "08:45", className: "7B-Science", name: "", room: "", period: "", calendarTitle: "Set 4 science" };
    expect(groups([event("2027-01-18", "Set 4 Science")], CLASSES, [known])[0]).toMatchObject({ className: "7B-Science", isLesson: true });
    expect(groups([event("2027-01-18", "Set 4 Science")], [cls("10A")], [known])[0]).toMatchObject({ className: "", isLesson: false });
  });
});

describe("a calendar saved without what's in it", () => {
  const busy = (n: number) => Array.from({ length: n }, (_, i) => event(addDays("2027-01-13", i), "Busy"));
  it("only says when its owner is busy", () => {
    expect(isWithoutDetails(busy(20))).toBe(true);
    expect(isWithoutDetails(busy(20).map((e, i) => ({ ...e, title: ["Busy", "Tentative", ""][i % 3] })))).toBe(true);
    // (Nearly all of it: a public holiday may still have its name.)
    expect(isWithoutDetails([...busy(20), event("2027-01-20", "Staff meeting")])).toBe(true);
  });
  it("isn't one with a few of those among the lessons, or next to nothing in it", () => {
    expect(isWithoutDetails([...lessonsOf(CAL), ...busy(5)])).toBe(false);
    expect(isWithoutDetails(busy(2))).toBe(false);
  });
});

describe("lessons that aren't linked to a class", () => {
  const lesson = (day: number, className: string, name = ""): TimetableEntry => ({ day, start: "08:00", end: "08:45", className, name, room: "", period: "", calendarTitle: name || className });
  const timetable = [lesson(1, "10A"), lesson(2, "", "9C NS"), lesson(3, "", "9C NS"), lesson(4, "", "Break duty"), lesson(5, "12C"), lesson(6, "Old 8D")];

  it("are those of a class that came later, or that's gone", () => {
    expect(looseLessons(timetable, CLASSES, TODAY)).toEqual([{ title: "Old 8D", lessons: 1, className: "" }]);
    expect(looseLessons(timetable, [...CLASSES, cls("9C")], TODAY)).toEqual([{ title: "9C NS", lessons: 2, className: "9C" }, { title: "Old 8D", lessons: 1, className: "" }]);
    const archived = CLASSES.map((c) => (c.name === "12C" ? { ...c, archived: true } : c));
    expect(looseLessons(timetable, archived, TODAY).map((l) => l.title)).toEqual(["12C", "Old 8D"]);
  });

  it("wait for a class if they came from a calendar, unless it's a duty or something typed", () => {
    expect(timetable.map(isWaiting)).toEqual([false, true, true, false, false, false]);
    expect(isWaiting({ ...lesson(1, "", "Chess"), calendarTitle: "" })).toBe(false);
  });

  it("are linked by their name, or said to be of no class", () => {
    const linked = linkLessons(timetable, new Map([["9C NS", "9C"], ["Old 8D", ""]]));
    expect(linked.map((e) => e.className || `(${e.name})`)).toEqual(["10A", "9C", "9C", "(Break duty)", "12C", "(Old 8D)"]);
    expect(linked[1].name).toBe("");
    // The next time that the calendar is read, they're still known.
    expect(linked[1].calendarTitle).toBe("9C NS");
  });
});

describe("the timetable of a cycle", () => {
  it("has the lessons of every day of it, from a whole year's calendar", () => {
    const found = table(lessonsOf(CAL));
    expect(inShort(found.entries)).toEqual(THE_TIMETABLE);
    expect(found.regular).toBe(1);
    expect(Object.fromEntries(found.perGroup)).toEqual({ "10a phsc": 3, "11b phsc": 3, "12c phsc": 3, "9c ns": 1 });
  });

  it("comes from two weeks as well, and from a calendar that's over", () => {
    expect(inShort(table(lessonsOf(CAL, "2027-01-18", "2027-01-31")).entries)).toEqual(THE_TIMETABLE);
    expect(inShort(table(lessonsOf(CAL), CAL, "2027-08-01").entries)).toEqual(THE_TIMETABLE);
  });

  it("goes by the coming weeks when it changed", () => {
    const before = lessonsOf(CAL, "2027-01-13", "2027-02-12").map((e) => ({ ...e, title: "12C PHSC", start: "13:00", end: "13:45" }));
    expect(inShort(table([...before, ...lessonsOf(CAL, "2027-02-13")], CAL, "2027-02-15").entries)).toEqual(THE_TIMETABLE);
  });

  it("isn't put off by lessons that were moved, added or left out once", () => {
    const events = lessonsOf(CAL).filter((e) => e.date !== "2027-01-25");
    events.push(event("2027-01-26", "10A PHSC", "13:00", "13:45"), event("2027-02-02", "11B PHSC", "13:00", "13:45"));
    expect(inShort(table(events).entries)).toEqual(THE_TIMETABLE);
  });

  it("has the usual times where some days are shorter", () => {
    const events = lessonsOf(CAL).map((e) => (e.start === "08:30" && ["2027-01-25", "2027-02-22"].includes(e.date) ? { ...e, start: "08:20", end: "08:55" } : e));
    expect(inShort(table(events).entries)).toEqual(THE_TIMETABLE);
  });

  it("says how little comes back if the cycle is another one", () => {
    const six: SchoolCalendar = { ...CAL, cycleDays: 6, cycleKind: "on", terms: [{ ...TERM_1, day: 1 }] };
    expect(table(lessonsOf(six), six).regular).toBe(1);
    expect(table(lessonsOf(six), CAL).regular).toBeLessThan(0.6);
  });

  it("has the periods, and things without a class by their name", () => {
    const events = [0, 14, 28].flatMap((n) => [event(addDays("2027-01-18", n), "P2 10A"), event(addDays("2027-01-18", n), "Break duty", "10:00", "10:20", { place: "Quad" })]);
    const all = groups(events).map((group) => ({ group, className: group.className }));
    expect(inShort(timetableFrom(all, (d) => schoolDay(d, CAL).day, TODAY).entries)).toEqual(["6 08:00-08:45 10A P2", "6 10:00-10:20 (Break duty) Quad"]);
  });
});

describe("the day of the cycle that a calendar tells", () => {
  it("is in its own line for the day, or in the lessons", () => {
    const own = ["Day 1", "Day 2 (Week A)", "Cycle day 3", "day 4/10", "D5"].map((t, i) => event(addDays("2027-01-18", i), t, "", ""));
    expect([...dayMarks(own, []).values()]).toEqual([1, 2, 3, 4, 5]);
    const inLessons = lessonsOf(CAL).map((e) => ({ ...e, notes: `Day: ${schoolDay(e.date, CAL).day}\nPeriod: 1` }));
    const marks = dayMarks([], groups(inLessons));
    expect(marks.get("2027-01-18")).toBe(6);
    expect(cycleIn(marks)).toBe(10);
  });
  it("isn't the first day of something else", () => {
    const events = ["Camp day 1", "Day 2 of exams", "Sports Day", "Day 3: Matric dance", "Day off"].map((t, i) => event(addDays("2027-01-18", i), t, "", ""));
    expect(dayMarks(events, []).size).toBe(0);
    expect(cycleIn(new Map([["2027-01-18", 1], ["2027-01-19", 2]]))).toBe(0);
  });
});

describe("the first day of a term, by its lessons", () => {
  const { entries } = table(lessonsOf(CAL, TERM_1.from, TERM_1.to));
  const chosen = taken(groups(lessonsOf(CAL)));
  it("is where they fit the timetable", () => {
    expect(firstDayBy(entries, chosen, { ...TERM_2, day: 0 }, CAL)).toBe(7);
    expect(firstDayBy(entries, chosen, { ...TERM_1, day: 0 }, CAL)).toBe(3);
  });
  it("isn't known for another timetable, or with hardly any lessons", () => {
    expect(firstDayBy(entries.map((e) => ({ ...e, start: "13:00" })), chosen, TERM_2, CAL)).toBeNull();
    expect(firstDayBy(entries, chosen, { ...TERM_2, to: "2027-04-07" }, CAL)).toBeNull();
  });
  it("isn't known where both weeks are the same", () => {
    const weekly: SchoolCalendar = { ...CAL, terms: [TERM_1] };
    const events = Array.from({ length: 60 }, (_, i) => addDays("2027-01-13", i)).filter((d) => weekdayOf(d) < 5).map((d) => event(d, "10A PHSC", `0${7 + weekdayOf(d) / 2 | 0}:00`, "12:30"));
    const same = timetableFrom(taken(groups(events)), (d) => schoolDay(d, weekly).day, TODAY).entries;
    expect(firstDayBy(same, taken(groups(events)), TERM_1, weekly)).toBeNull();
  });
});
