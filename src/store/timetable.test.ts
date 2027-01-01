import { beforeEach, describe, expect, it } from "vitest";
import { MemFS, setFS } from "../lib/fs";
import * as repo from "../lib/repo";
import { ClassInfo, DEFAULT_SCHOOL_CALENDAR, SchoolCalendar, TimetableEntry } from "../lib/types";
import { useApp } from "./appStore";
import { changeTimetable, openLesson } from "./timetable";

// Going from a lesson to its class, and changing the timetable with a way
// back. Undo takes back what the change made, and nothing that came after it.

const DIR = "/data";
const info = (name: string): ClassInfo => ({ name, year: "10", subject: "Physical Sciences", room: "Lab 1", notes: "", archived: false, color: "" });
const lesson = (day: number, className: string, more: Partial<TimetableEntry> = {}): TimetableEntry => ({ day, start: "08:00", end: "08:45", className, name: "", room: "", period: "", calendarTitle: "", ...more });
const TERM = { name: "Term 1", from: "2027-01-13", to: "2027-03-19", day: 3 };
const calendar = (more: Partial<SchoolCalendar> = {}): SchoolCalendar => ({ ...DEFAULT_SCHOOL_CALENDAR, ...more });

let toast: { message: string; undo?: () => void } | null = null;
const app = () => useApp.getState();
/** What's in the files of the data folder. */
const saved = async () => ({ timetable: await repo.loadTimetable(DIR), calendar: await repo.loadSchoolCalendar(DIR) });
const undo = async () => {
  toast!.undo!();
  // (It's saved after the click.)
  await new Promise((r) => setTimeout(r, 20));
};

beforeEach(async () => {
  setFS(new MemFS());
  await repo.ensureDataDir(DIR);
  await repo.saveClassInfo(DIR, info("10A"));
  await repo.saveClassInfo(DIR, info("11B"));
  toast = null;
  useApp.setState({
    dataDir: DIR,
    classes: await repo.listClasses(DIR),
    currentClass: "10A",
    view: "timetable",
    folderStatus: null,
    saveError: null,
    timetable: [],
    schoolCalendar: DEFAULT_SCHOOL_CALENDAR,
    showToast: (message: string, action?: { label: string; run: () => void }) => void (toast = { message, undo: action?.run }),
  });
});

describe("opening a lesson", () => {
  it("opens the class on its Lesson page", async () => {
    await openLesson("11B");
    expect(app()).toMatchObject({ currentClass: "11B", view: "lesson" });
  });

  it("goes there at once if the class is open already", async () => {
    await openLesson("10A");
    expect(app()).toMatchObject({ currentClass: "10A", view: "lesson" });
  });

  it("stays on the timetable if the class can't be opened", async () => {
    useApp.setState({ openClass: async () => undefined });
    await openLesson("11B");
    expect(app()).toMatchObject({ currentClass: "10A", view: "timetable" });
  });
});

describe("changing the timetable", () => {
  it("saves it, and puts it back with Undo", async () => {
    await changeTimetable({ timetable: [lesson(1, "10A")] }, "Added");
    await changeTimetable({ timetable: [lesson(1, "10A"), lesson(2, "11B")] }, "Added another");
    expect(toast!.message).toBe("Added another");
    expect((await saved()).timetable).toEqual([lesson(1, "10A"), lesson(2, "11B")]);
    await undo();
    expect(app().timetable).toEqual([lesson(1, "10A")]);
    expect((await saved()).timetable).toEqual([lesson(1, "10A")]);
  });

  it("takes back a whole calendar that was read, with the dates", async () => {
    const before = calendar({ cycleKind: "on", terms: [{ ...TERM, day: 1 }] });
    await app().setSchoolCalendar(before);
    await app().setTimetable([lesson(3, "10A", { name: "", room: "Lab 2" })]);
    await changeTimetable({ timetable: [lesson(1, "10A"), lesson(2, "11B")], calendar: calendar({ terms: [TERM], daysOff: [{ name: "Break", from: "2027-02-19", to: "2027-02-22" }] }) }, "Read");
    expect((await saved()).calendar).toMatchObject({ cycleKind: "week", terms: [TERM] });
    await undo();
    expect((await saved()).calendar).toEqual(before);
    expect((await saved()).timetable).toEqual([lesson(3, "10A", { room: "Lab 2" })]);
  });

  it("leaves what was changed after it", async () => {
    await changeTimetable({ timetable: [lesson(2, "10A")], calendar: calendar({ terms: [TERM] }) }, "Read");
    // Meanwhile, from another computer: a lesson, and a cycle of five days.
    await app().setTimetable([...app().timetable, lesson(1, "11B")]);
    await app().setSchoolCalendar({ ...app().schoolCalendar, cycleDays: 5, daysOff: [{ name: "Sports day", from: "2027-03-05", to: "2027-03-05" }] });
    await undo();
    expect(app().timetable).toEqual([lesson(1, "11B")]);
    expect(app().schoolCalendar).toMatchObject({ cycleDays: 5, terms: [], daysOff: [{ name: "Sports day" }] });
  });

  it("does nothing in another data folder", async () => {
    await changeTimetable({ timetable: [lesson(2, "10A")] }, "Added");
    useApp.setState({ dataDir: "/other", timetable: [lesson(5, "9C")] });
    await undo();
    expect(app().timetable).toEqual([lesson(5, "9C")]);
  });
});
