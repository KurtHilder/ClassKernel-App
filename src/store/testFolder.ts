// For the store's tests: a data folder in Google Drive with two classes, each
// with marks for a test with two questions, and the app working with it.

import { afterEach, beforeEach, expect, vi } from "vitest";
import { MemFS, setFS, setFolder } from "../lib/fs";
import { localPaths } from "../lib/offline";
import { questionTotal, withQuestionMark } from "../lib/questionMarks";
import * as repo from "../lib/repo";
import type { Mark, QuestionMark } from "../lib/types";
import { saveBeforeClosing, sendBeforeClosing, setSimulateDrive, useApp } from "./appStore";

export const REAL = "G:/My Drive/ClassKernel";
const STUDENTS = ["harry", "amy", "ben"];
/** Everyone's marks at first: see shown. */
export const AT_FIRST = { harry: "2+2=4", amy: "2+2=4", ben: "2+2=4" };
export const app = () => useApp.getState();

/** What the disk holds: the data folder, and what the app keeps on this computer. */
export let disk: MemFS;
const copyOf = ({ files, dirs }: MemFS) => Object.assign(new MemFS(), { files: new Map(files), dirs: new Set(dirs) });
let withFolder: MemFS | undefined;
async function makeFolder(): Promise<MemFS> {
  const made = new MemFS();
  setFS(made);
  await repo.ensureDataDir(REAL);
  for (const cls of ["10A", "11B"]) {
    const questions = [1, 2].map((number) => ({ assessmentId: "t1", id: String(number), number, topic: "", marks: 5, cognitiveLevel: "" }));
    const given = STUDENTS.flatMap((studentId) => [1, 2].map((number) => ({ assessmentId: "t1", studentId, number, mark: 2 })));
    await repo.saveClassInfo(REAL, { name: cls, year: "10", subject: "PS", room: "", notes: "", archived: false, color: "" });
    await repo.saveAssessments(REAL, cls, [{ id: "t1", title: "Test", date: "2026-03-02", totalMarks: 10, category: "Test", questionCount: 2, contentArea: "", kind: "informal", weight: 1 }]);
    await repo.saveAssessmentQuestions(REAL, cls, questions);
    await repo.saveQuestionMarks(REAL, cls, given, questions);
    await repo.saveMarks(REAL, cls, STUDENTS.map((studentId) => ({ assessmentId: "t1", studentId, mark: 4, comment: "" })));
  }
  return made;
}
/** A computer with only the data folder on it. */
export async function newComputer(): Promise<void> {
  disk = copyOf((withFolder ??= await makeFolder()));
}

/** The app gone at this very moment, whatever it was doing: what's on the disk by now is all that stays. */
export function cutShort(): void {
  disk = copyOf(disk);
  setFS(disk);
  setFolder(null, null);
  useApp.setState({ dataDir: null, classes: [], currentClass: null, folderStatus: null, toast: null, saveError: null, syncReport: null, dialog: null, marks: [], questionMarks: [] });
}
/** The app closed as its window closes (App.tsx). `lastly`: what the teacher does just before it's gone. */
export async function close(lastly = () => {}): Promise<void> {
  await sendBeforeClosing();
  lastly();
  await saveBeforeClosing();
  cutShort();
}
/** The app started on what's on the disk. `first`: what's done to that before it is. */
export async function launch(first = () => {}): Promise<void> {
  cutShort();
  setSimulateDrive(true);
  first();
  await app().openFolder(REAL, { kind: "data" });
}
/** The app after its first start on a new computer, with class 10A on screen, and everything sent. */
export async function open(): Promise<void> {
  await newComputer();
  await launch();
  await expect.poll(() => app().folderStatus?.kind, { interval: 1 }).toBe("batched");
  await app().openClass("10A");
  await app().sendNow();
}
/** Until a send that was started in the background is done. */
export const sent = () => expect.poll(() => app().folderStatus, { interval: 1 }).toMatchObject({ kind: "batched", sending: false });

/** This computer's settings (localStorage), for the tests of a group. */
export function useSettings(): Record<string, string> {
  const settings: Record<string, string> = {};
  beforeEach(() => {
    for (const key of Object.keys(settings)) delete settings[key];
    vi.stubGlobal("localStorage", {
      getItem: (key: string) => settings[key] ?? null,
      setItem: (key: string, value: string) => (settings[key] = value),
      removeItem: (key: string) => delete settings[key],
    });
  });
  afterEach(() => void vi.unstubAllGlobals());
  return settings;
}

/** A question's mark, and the total with it, typed in the marking grid. */
export function type(studentId: string, question: number, mark: number): void {
  const { questionMarks, marks, setQuestionMarks, setMarks } = app();
  const next = withQuestionMark(questionMarks, "t1", studentId, question, mark);
  void setQuestionMarks(next);
  void setMarks(marks.map((m) => (m.studentId === studentId ? { ...m, mark: questionTotal(next, "t1", studentId) } : m)));
}
/** The same on another computer: it's in the data folder at once. */
export function typeThere(cls: string, studentId: string, question: number, mark: number): void {
  const change = (name: string, from: string, to: string) => {
    const file = `${REAL}/classes/${cls}/${name}.csv`;
    disk.files.set(file, disk.files.get(file)!.replace(from, to));
  };
  change("question_marks", `t1,${studentId},${question},2,`, `t1,${studentId},${question},${mark},`);
  change("marks", `t1,${studentId},4,`, `t1,${studentId},${mark + 2},`);
}

/** Each student's marks and total: "2+2=4". */
const shown = (marks: Mark[], questionMarks: QuestionMark[]) =>
  Object.fromEntries(
    marks.map((m) => [m.studentId, `${[1, 2].map((n) => questionMarks.find((q) => q.studentId === m.studentId && q.number === n)?.mark).join("+")}=${m.mark}`]),
  );
export const onScreen = () => shown(app().marks, app().questionMarks);
/** In class 10A's files, in the data folder or in this computer's copy. */
export function inFiles(dir: string): Record<string, string> {
  const [questions, given, marks] = ["assessment_questions", "question_marks", "marks"].map((name) => disk.files.get(`${dir}/classes/10A/${name}.csv`)!);
  return shown(repo.parseMarks(marks), repo.parseQuestionMarks(given, repo.parseAssessmentQuestions(questions)));
}
/** That the marks are these on screen, in this computer's copy and in the data folder, with nothing to tell the teacher. */
export async function everywhere(marks: Record<string, string>, when: string): Promise<void> {
  const { copy } = await localPaths();
  for (const place of [onScreen(), inFiles(copy), inFiles(REAL)]) expect(place, when).toEqual(marks);
  expect(app().syncReport, when).toBeNull();
}

/** Do something once the disk has answered so many times from now. Returns whether it has. */
export function atStep(step: number, what: () => void): () => boolean {
  let steps = 0;
  for (const name of ["readTextIfExists", "readText", "writeAtomic", "exists", "listDir", "mkdirs", "removeLocal"] as const) {
    const real = disk[name].bind(disk) as (...args: unknown[]) => Promise<unknown>;
    Object.assign(disk, {
      [name]: async (...args: unknown[]) => {
        const answer = await real(...args);
        if (++steps === step) what();
        return answer;
      },
    });
  }
  return () => steps >= step;
}

/** Do something just before the data folder is read for the so-manieth time from now. Returns whether it has been done. */
export function beforeRead(read: number, what: () => void): () => boolean {
  let reads = 0;
  for (const name of ["readTextIfExists", "listDir", "snapshot"] as const) {
    const real = disk[name].bind(disk) as (...args: unknown[]) => Promise<unknown>;
    Object.assign(disk, {
      [name]: (path: string, ...args: unknown[]) => {
        if (path.startsWith(REAL) && ++reads === read) what();
        return real(path, ...args);
      },
    });
  }
  return () => reads >= read;
}

/** Google Drive takes some of its files away for a moment. Returns how to put them back. */
export function hide(which: (rel: string) => boolean, dir = REAL): () => void {
  const hidden = [...disk.files].filter(([path]) => path.startsWith(`${dir}/`) && which(path.slice(dir.length + 1)));
  for (const [path] of hidden) disk.files.delete(path);
  return () => hidden.splice(0).forEach(([path, text]) => disk.files.set(path, text));
}
