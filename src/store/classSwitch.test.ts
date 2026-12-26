import { beforeEach, describe, expect, it, vi } from "vitest";
import { MemFS, setFS } from "../lib/fs";
import * as repo from "../lib/repo";
import { Student } from "../lib/types";
import { useApp } from "./appStore";

// Opening another class. What was done in the one before is for that one: its
// Undo goes with it, as pressed now it would change the class just opened.

const DIR = "/data";
const student = (id: string): Student => ({ id, firstName: id, lastName: "Test", adamNo: "", gender: "", flags: "", notes: "" });

beforeEach(async () => {
  setFS(new MemFS());
  await repo.ensureDataDir(DIR);
  for (const name of ["10A", "11B"]) {
    await repo.saveClassInfo(DIR, { name, year: "10", subject: "", room: "", notes: "", archived: false, color: "" });
  }
  await repo.saveStudents(DIR, "10A", [student("amy"), student("ben")]);
  await repo.saveStudents(DIR, "11B", [student("cara")]);
  useApp.setState({ dataDir: DIR, classes: await repo.listClasses(DIR), currentClass: null, folderStatus: null, toast: null });
  await useApp.getState().openClass("10A");
});

describe("opening another class", () => {
  it("takes the Undo for the last one away", async () => {
    const undo = vi.fn();
    for (const label of ["Undo", "Restore"]) {
      await useApp.getState().openClass("10A");
      useApp.getState().showToast("Student removed", { label, run: undo });
      await useApp.getState().openClass("11B");
      expect(useApp.getState().toast).toBeNull();
    }
    expect(undo).not.toHaveBeenCalled();
    expect(useApp.getState().students.map((s) => s.id)).toEqual(["cara"]);
  });

  it("leaves a message that isn't about the class", async () => {
    for (const label of [undefined, "OK", "Update"]) {
      useApp.getState().showToast("ClassKernel 2.0 is available", label ? { label, run: () => {} } : undefined);
      await useApp.getState().openClass("11B");
      expect(useApp.getState().toast?.message).toBe("ClassKernel 2.0 is available");
      await useApp.getState().openClass("10A");
    }
  });

  it("keeps the Undo when the same class is chosen again", async () => {
    useApp.getState().showToast("Student removed", { label: "Undo", run: () => {} });
    await useApp.getState().openClass("10A");
    expect(useApp.getState().toast?.message).toBe("Student removed");
  });
});

describe("starting a lesson", () => {
  it("gives the marks it made, for its Undo to take back", async () => {
    const { startLesson, setAttendance, stopLesson } = useApp.getState();
    await setAttendance([{ date: "2020-01-06", studentId: "amy", status: "A", note: "" }]);
    const made = await startLesson();
    expect(made?.map((e) => [e.studentId, e.status])).toEqual([
      ["amy", "P"],
      ["ben", "P"],
    ]);
    // Running already: nothing to do, and nothing to undo.
    expect(await startLesson()).toBeNull();
    stopLesson();
    expect(await startLesson()).toEqual([]);
  });
});
