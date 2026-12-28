import { beforeAll, beforeEach, expect, it } from "vitest";
import { MemFS, getFS, setFS, setFolder } from "../lib/fs";
import { changedFiles, localPaths } from "../lib/offline";
import { questionTotal, withQuestionMark } from "../lib/questionMarks";
import * as repo from "../lib/repo";
import type { Mark, QuestionMark } from "../lib/types";
import { setSimulateDrive, useApp } from "./appStore";

// Sending to a synced folder takes a while, and the teacher goes on working
// meanwhile, here or on another computer. Whatever step of a send a mark is
// typed at, no mark may be lost. So here one is typed at each step in turn.

const REAL = "G:/My Drive/ClassKernel";
const STUDENTS = ["harry", "amy", "ben"];
const app = () => useApp.getState();
let start: MemFS;
let disk: MemFS;

/** The data folder, with marks for a test with two questions in two classes. */
beforeAll(async () => {
  start = new MemFS();
  setFS(start);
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
});

/** The app as just opened on that folder, with class 10A on screen. */
async function open() {
  disk = new MemFS();
  [disk.files, disk.dirs] = [new Map(start.files), new Set(start.dirs)];
  setFS(disk);
  setFolder(null, null);
  useApp.setState({ dataDir: null, classes: [], currentClass: null, folderStatus: null, toast: null, saveError: null, syncReport: null });
  await app().openFolder(REAL, { kind: "data" });
  await expect.poll(() => app().folderStatus?.kind, { interval: 1 }).toBe("batched");
  await app().openClass("10A");
  await app().sendNow();
}
beforeEach(() => setSimulateDrive(true));

/** A question's mark, and the total with it, typed in the marking grid. */
function type(studentId: string, question: number, mark: number) {
  const { questionMarks, marks, setQuestionMarks, setMarks } = app();
  const next = withQuestionMark(questionMarks, "t1", studentId, question, mark);
  void setQuestionMarks(next);
  void setMarks(marks.map((m) => (m.studentId === studentId ? { ...m, mark: questionTotal(next, "t1", studentId) } : m)));
}

/** The same on another computer: it's in the data folder at once. */
function typeThere(cls: string, studentId: string, question: number, mark: number) {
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
const onScreen = () => shown(app().marks, app().questionMarks);
/** In the files of the data folder, or of this computer's copy. */
function inFiles(dir: string) {
  const [questions, given, marks] = ["assessment_questions", "question_marks", "marks"].map((name) => disk.files.get(`${dir}/classes/10A/${name}.csv`)!);
  return shown(repo.parseMarks(marks), repo.parseQuestionMarks(given, repo.parseAssessmentQuestions(questions)));
}
/** That the marks are these on screen, in this computer's copy and in the data folder, with nothing to tell the teacher. */
async function everywhere(marks: Record<string, string>, when: string) {
  const { copy } = await localPaths();
  for (const place of [onScreen(), inFiles(copy), inFiles(REAL)]) expect(place, when).toEqual(marks);
  expect(app().syncReport, when).toBeNull();
}

/** Do something once the disk has answered so many times from now. Returns whether it has. */
function atStep(step: number, what: () => void) {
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

it.each([
  ["with nothing waiting here", () => {}, "5+2=7"],
  ["with a mark waiting here, for the same student", () => type("ben", 2, 4), "5+4=9"],
])("loses no mark, whichever step of a send another is typed at (%s)", { timeout: 60_000 }, async (_, before, ben) => {
  for (let step = 1; ; step++) {
    await open();
    before();
    typeThere("10A", "ben", 1, 5);
    const typed = atStep(step, () => type("harry", 2, 3));
    await app().sendNow();
    if (!typed()) return expect(step).toBeGreaterThan(100);
    const when = `typed at step ${step}`;
    expect(onScreen().harry, when).toBe("2+3=5");
    await getFS().flush();
    const waiting = (await changedFiles(await localPaths())).length > 0;
    expect(app().folderStatus, when).toMatchObject({ pending: waiting });
    // By the next pause, both computers' marks are everywhere.
    await app().sendNow();
    await everywhere({ harry: "2+3=5", amy: "2+2=4", ben }, when);
  }
});

it("loses no mark another computer sends during a send, whichever read of the data folder that is before", { timeout: 60_000 }, async () => {
  for (let step = 1; ; step++) {
    await open();
    type("ben", 2, 4);
    typeThere("10A", "ben", 1, 5);
    const { readTextIfExists } = disk;
    let reads = 0;
    disk.readTextIfExists = (path) => {
      if (path.startsWith(REAL) && ++reads === step) typeThere("10A", "harry", 2, 3);
      return readTextIfExists.call(disk, path);
    };
    await app().sendNow();
    if (reads < step) return expect(step).toBeGreaterThan(20);
    await app().sendNow();
    await everywhere({ harry: "2+3=5", amy: "2+2=4", ben: "5+4=9" }, `sent before read ${step}`);
  }
});

it("lists a mark changed on both computers, also if the data folder goes away before the rest is sent", async () => {
  await open();
  type("ben", 1, 3);
  typeThere("10A", "ben", 1, 5);
  const { writeAtomic } = disk;
  disk.writeAtomic = async (path, ...rest) => {
    // The mark is there by now, his total isn't.
    if (path === `${REAL}/classes/10A/marks.csv`) await disk.rename(REAL, `${REAL}-gone`);
    return writeAtomic.call(disk, path, ...rest);
  };
  await app().sendNow();
  expect(app().folderStatus).toMatchObject({ driveAway: true, pending: true });
  expect(app().syncReport?.clashes.map(({ clash }) => [clash.ours, clash.theirs])).toEqual([["3", "5"]]);
});

it("shows a class with what came in for it, also if that came while the class was being read", async () => {
  await open();
  typeThere("11B", "ben", 1, 5);
  // Its marks are read before the send, and its students only once that's done.
  const { copy } = await localPaths();
  const { readTextIfExists } = disk;
  let sent: Promise<void> | undefined;
  disk.readTextIfExists = async (path) => {
    const text = await readTextIfExists.call(disk, path);
    if (path === `${copy}/classes/11B/students.csv`) await sent;
    return text;
  };
  const opened = app().openClass("11B");
  sent = app().sendNow();
  await opened;
  expect(onScreen()).toEqual({ harry: "2+2=4", amy: "2+2=4", ben: "5+2=7" });
});
