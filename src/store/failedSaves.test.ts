import { beforeEach, describe, expect, it } from "vitest";
import { getFS } from "../lib/fs";
import { NO_CHOICES } from "../lib/importPlan";
import * as repo from "../lib/repo";
import { mayClose, saveBeforeClosing } from "./appStore";
import { importStudents, loadClasses, planFor } from "./importStudents";
import { AT_FIRST, REAL, app, disk, launch, newComputer, onScreen, type, useSettings } from "./testFolder";

// A file that can't be written for a moment (it's open in Excel, say) while
// others can. What was typed for it has to get there all the same.

const settings = useSettings();
/** Files that can't be written, by the end of their names. */
let locked: string[] = [];
beforeEach(async () => {
  locked = [];
  settings["classkernel.keepLocalCopy"] = "0"; // saves go to the data folder itself
  await newComputer();
  const { writeAtomic } = disk;
  disk.writeAtomic = async (path, ...rest) => {
    if (locked.some((end) => path.endsWith(end))) throw new Error("in use by another program");
    return writeAtomic.call(disk, path, ...rest);
  };
  await launch();
  await getFS().whileHeld(async () => {}); // the backup
  const { writeAtomic: write } = disk;
  disk.writeAtomic = async (path, ...rest) => {
    if (locked.some((end) => path.endsWith(end))) throw new Error("in use by another program");
    return write.call(disk, path, ...rest);
  };
});
const present = (studentId: string) => app().setAttendance([{ date: "2026-03-02", studentId, status: "P", note: "" }]);
const fileOf = (name: string, cls = "10A") => disk.files.get(`${REAL}/classes/${cls}/${name}`) ?? "";
const marksIn = (cls = "10A") => repo.parseMarks(fileOf("marks.csv", cls)).map((m) => m.mark);

it("the banner stays while one file isn't saved, whatever else is", async () => {
  locked = ["/marks.csv"];
  type("harry", 1, 5);
  await present("harry");
  await saveBeforeClosing();
  expect(app().saveError).toEqual({ label: "marks" });
  expect(fileOf("attendance.csv")).toContain("harry");

  // The next save that works takes it along.
  locked = [];
  await present("amy");
  await expect.poll(() => app().saveError, { interval: 1 }).toBeNull();
  expect(marksIn()).toEqual([7, 4, 4]);
});

it("names everything that isn't saved, and Try again saves it all", async () => {
  locked = ["/marks.csv", "/attendance.csv"];
  type("harry", 1, 5);
  await present("harry");
  await expect.poll(() => app().saveError, { interval: 1 }).toEqual({ label: "marks and attendance" });
  await app().retrySave();
  expect(app().saveError).toEqual({ label: "marks and attendance" });
  expect(app().toast?.message).toMatch(/^Still couldn't save/);
  locked = [];
  await app().retrySave();
  expect(app()).toMatchObject({ saveError: null, toast: { message: "Saved" } });
  expect(fileOf("attendance.csv")).toContain("harry");
  expect(marksIn()).toEqual([7, 4, 4]);
});

it("a class opened again still has what couldn't be saved, and the other class doesn't get it", async () => {
  locked = ["10A/marks.csv", "10A/question_marks.csv"];
  type("harry", 1, 5);
  await saveBeforeClosing();
  await app().openClass("11B");
  expect(onScreen()).toEqual(AT_FIRST);
  expect(app().saveError?.label).toBe("question marks (10A) and marks (10A)");
  await app().openClass("10A");
  expect(onScreen()).toEqual({ ...AT_FIRST, harry: "5+2=7" });
  locked = [];
  await app().openClass("11B");
  await present("harry");
  await expect.poll(() => app().saveError, { interval: 1 }).toBeNull();
  expect(marksIn()).toEqual([7, 4, 4]);
  expect(marksIn("11B")).toEqual([4, 4, 4]);
});

it("the newest version is the one that's saved in the end", async () => {
  locked = ["/marks.csv"];
  type("harry", 1, 5);
  await saveBeforeClosing();
  type("harry", 1, 3);
  await saveBeforeClosing();
  locked = [];
  await app().retrySave();
  expect(marksIn()).toEqual([5, 4, 4]);
});

it("an import saves the classes that it can, and the rest later", async () => {
  locked = ["12C/class.md"];
  const student = { key: "1", last: "One", first: "Test", adamNo: "", gender: "", flags: "", notes: "", id: "" };
  const lists = ["12C", "12D"].map((title) => ({ key: title, title, grade: "12", subject: "PS", room: "", students: [{ ...student, key: title }] }));
  const what = { lists, choices: NO_CHOICES, isExact: true, openClass: null };
  expect(await importStudents(what, planFor(what, await loadClasses()))).toBeNull();
  expect(app().saveError).toEqual({ label: "classes and students" });
  expect(fileOf("students.csv", "12D")).toContain("Test");
  locked = [];
  await app().retrySave();
  expect(fileOf("class.md", "12C")).toContain("name: 12C");
  expect(app().classes.map((c) => c.name)).toEqual(["10A", "11B", "12C", "12D"]);
});

it("a code renamed in every class is renamed everywhere once the last one can be written", async () => {
  await app().setBehaviourCodes([{ code: "OLD", label: "Old", kind: "positive", points: 1, color: "", icon: "" } as never]);
  const event = { timestamp: "2026-03-02T08:00:00.000Z", studentId: "amy", code: "OLD", points: 1, note: "" };
  for (const cls of ["10A", "11B"]) await repo.saveBehaviourEvents(REAL, cls, [event]);
  await app().openClass("10A");
  locked = ["11B/behaviour.csv"];
  await app().renameBehaviourCode("OLD", "NEW");
  expect(app().saveError).toEqual({ label: "the behaviour logs" });
  locked = [];
  await app().retrySave();
  expect(app().saveError).toBeNull();
  for (const cls of ["10A", "11B"]) expect(fileOf("behaviour.csv", cls)).toContain(",NEW,");
  expect(disk.files.get(`${REAL}/behaviours.csv`)).toContain("NEW");
});

describe("closing", () => {
  it("tries once more, and then needs no asking", async () => {
    locked = ["/marks.csv"];
    type("harry", 1, 5);
    await getFS().flush();
    locked = [];
    await saveBeforeClosing();
    expect(marksIn()).toEqual([7, 4, 4]);
    expect(await mayClose()).toBe(true);
  });
  it.each([true, false])("asks before what isn't saved is lost (answer: %s)", async (answer) => {
    locked = ["/marks.csv"];
    type("harry", 1, 5);
    await saveBeforeClosing();
    const may = mayClose();
    expect(app().dialog).toMatchObject({ title: "Close without saving?" });
    app().resolveDialog(answer);
    expect(await may).toBe(answer);
  });
});
