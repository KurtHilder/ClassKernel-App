import { beforeEach, describe, expect, it, vi } from "vitest";
import { MemFS, setFS, setFolder } from "./fs";
import { stringifyCsv, parseCsv } from "./csv";
import * as repo from "./repo";
import { sendChanges } from "./batchSync";
import {
  LocalPaths,
  SettleTracker,
  changedFiles,
  decideBoot,
  endOfflineSession,
  filesInBackups,
  isReady,
  localPaths,
  matchCopy,
  mendCopy,
  readSession,
  readSource,
  startOfflineSession,
  isDataFile,
  walk,
  writeSource,
} from "./offline";

const REAL = "G:/My Drive/ClassKernel";
const CLS = "10A";
let disk: MemFS;
let paths: LocalPaths;

const ATT_COLS = ["date", "student_id", "status", "note"];
const att = (...rows: Array<[string, string, string]>) =>
  stringifyCsv(
    rows.map(([date, student_id, status]) => ({ date, student_id, status, note: "" })),
    ATT_COLS,
  );

/** The data folder as it was when this computer last refreshed its copy. */
async function seed() {
  await repo.ensureDataDir(REAL);
  await repo.saveClassInfo(REAL, { name: CLS, year: "10", subject: "PS", room: "Lab 3", notes: "", archived: false, color: "" });
  await disk.writeAtomic(`${REAL}/classes/${CLS}/attendance.csv`, att(["2026-03-09", "s1", "P"]));
  await disk.snapshot(REAL, "2026-03-09_070000", 14, { to: paths.copy, guard: paths.session });
}

beforeEach(async () => {
  disk = new MemFS();
  setFS(disk);
  paths = await localPaths();
  await seed();
});

describe("decideBoot", () => {
  const source = { realDir: REAL, refreshedAt: "t" };
  it("with changes waiting, opens their folder if it's there, and otherwise waits with the copy on offer", () => {
    const session = { realDir: REAL, since: "" };
    expect(decideBoot({ savedDir: "D:/Other", session, ready: true, source: null })).toEqual({ kind: "open", dir: REAL });
    expect(decideBoot({ savedDir: REAL, session, ready: false, source: null })).toEqual({ kind: "wait", realDir: REAL, copyAvailable: true });
  });
  it("opens a ready folder, waits for a missing one, and asks when there is none", () => {
    expect(decideBoot({ savedDir: REAL, session: null, ready: true, source })).toEqual({ kind: "open", dir: REAL });
    expect(decideBoot({ savedDir: REAL, session: null, ready: false, source })).toEqual({ kind: "wait", realDir: REAL, copyAvailable: true });
    expect(decideBoot({ savedDir: null, session: null, ready: false, source: null })).toEqual({ kind: "onboarding" });
  });
  it("only offers a copy taken from the same folder", () => {
    const plan = decideBoot({ savedDir: "D:/Other", session: null, ready: false, source });
    expect(plan).toEqual({ kind: "wait", realDir: "D:/Other", copyAvailable: false });
    expect(decideBoot({ savedDir: "g:\\My Drive\\ClassKernel\\", session: null, ready: false, source })).toMatchObject({ copyAvailable: true });
  });
});

describe("isReady", () => {
  it("needs behaviours.csv to read with content", async () => {
    expect(await isReady(REAL)).toBe(true);
    expect(await isReady("H:/nowhere")).toBe(false);
  });
  it("treats a folder that errors or hangs as not ready", async () => {
    disk.readTextIfExists = () => Promise.reject(new Error("The cloud file provider is not running"));
    expect(await isReady(REAL)).toBe(false);
    disk.readTextIfExists = () => new Promise(() => {});
    expect(await isReady(REAL, 20)).toBe(false);
  });
});

describe("an offline period", () => {
  it("keeps its starting point once, even across launches", async () => {
    await startOfflineSession(paths, REAL);
    await disk.writeAtomic(`${paths.copy}/classes/${CLS}/attendance.csv`, att(["2026-03-09", "s1", "P"], ["2026-03-10", "s1", "A"]));
    // Next launch, Drive still missing: the session carries on, the base stays.
    await startOfflineSession(await localPaths(), REAL);
    expect(await disk.readText(`${paths.base}/classes/${CLS}/attendance.csv`)).toBe(att(["2026-03-09", "s1", "P"]));
    expect(await changedFiles(paths)).toEqual([`classes/${CLS}/attendance.csv`]);
  });

  it("isn't overwritten by a refresh while it lasts", async () => {
    await startOfflineSession(paths, REAL);
    await disk.writeAtomic(`${paths.copy}/classes/${CLS}/attendance.csv`, "offline work");
    await disk.snapshot(REAL, "2026-03-11_070000", 14, { to: paths.copy, guard: paths.session });
    expect(await disk.readText(`${paths.copy}/classes/${CLS}/attendance.csv`)).toBe("offline work");
  });
});

describe("this computer's copy", () => {
  const [ATT, TOPICS] = [`classes/${CLS}/attendance.csv`, "topics.csv"];
  /** A file in the copy, and at its starting point. */
  const here = (rel: string) => Promise.all([paths.copy, paths.base].map((dir) => disk.readTextIfExists(`${dir}/${rel}`)));
  const put = async (rel: string, copy: string | null, base: string | null) => {
    for (const [dir, text] of [[paths.copy, copy], [paths.base, base]] as const) {
      if (text === null) disk.files.delete(`${dir}/${rel}`);
      else await disk.writeAtomic(`${dir}/${rel}`, text);
    }
  };
  beforeEach(() => startOfflineSession(paths, REAL));

  it("is made to match what the app found in the data folder, with that as its starting point", async () => {
    await put(TOPICS, "came in since", "came in since");
    await matchCopy(paths, [[ATT, "as opened"], [TOPICS, null], [`classes/${CLS}/class.md`, (await here(`classes/${CLS}/class.md`))[0]]]);
    expect(await here(ATT)).toEqual(["as opened", "as opened"]);
    expect(await here(TOPICS)).toEqual([null, null]);
    expect(await changedFiles(paths)).toEqual([]);
  });

  it.each([
    ["empty", ""],
    ["full of nothing", "\0\0\0"],
  ])("is put right after a power cut left files %s", async (_, damaged) => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const was = (await here(ATT))[1];
    await put(ATT, damaged, was);
    await put(TOPICS, damaged, damaged);
    await put("settings.csv", "a change", damaged);
    await put("lessons.csv", damaged, null);
    await put("note_sections.csv", null, "missing");
    await put("timer_presets.csv", "a change", "before");
    await mendCopy(paths);
    expect(await here(ATT)).toEqual([was, was]);
    // With nothing left of it here, it comes in from the data folder again.
    for (const rel of [TOPICS, "lessons.csv"]) expect(await here(rel)).toEqual([null, null]);
    expect(await here("settings.csv")).toEqual(["a change", null]);
    expect(await here("note_sections.csv")).toEqual(["missing", "missing"]);
    expect(await here("timer_presets.csv")).toEqual(["a change", "before"]);
    expect(warn).toHaveBeenCalledTimes(4);
    warn.mockRestore();
  });

  it("ends with its marker first: alone, the starting point means nothing", async () => {
    const removed = vi.spyOn(disk, "removeLocal");
    await endOfflineSession(paths);
    expect(removed.mock.calls).toEqual([[paths.session], [paths.base]]);
    expect(await here(ATT)).toEqual([att(["2026-03-09", "s1", "P"]), null]);
  });

  it("says which folder it's of, and when what was new there last came in", async () => {
    await writeSource(paths, REAL, "2026-03-09T07:00:00.000Z");
    expect(await readSource(paths)).toEqual({ realDir: REAL, refreshedAt: "2026-03-09T07:00:00.000Z" });
    await writeSource(paths, REAL);
    expect(Date.now() - Date.parse((await readSource(paths))!.refreshedAt)).toBeLessThan(5000);
  });
});

it("knows what the data folder held from today's newest backup and the last one before today", async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(2026, 2, 12, 9, 0, 0));
  const backup = (dir: string, stamp: string, rel: string) => disk.writeAtomic(`${dir}/${stamp}/${rel}`, "x");
  await backup(paths.backups, "2026-03-10_070000", "classes/9C/marks.csv");
  await backup(paths.backups, "2026-03-11_070000", "classes/10A/marks.csv");
  await backup(`${REAL}/backups`, "2026-03-11_120000", "classes/11B/marks.csv");
  await backup(paths.backups, "2026-03-12_070000", "classes/12C/marks.csv");
  await backup(paths.backups, "2026-03-12_080000", "classes/12D/marks.csv");
  await backup(paths.backups, "2026-03-12_080000", "exports/a.pdf");
  await backup(paths.backups, "pre-restore-2026-03-12_083000", "classes/8A/marks.csv");
  expect((await filesInBackups(paths, REAL)).sort()).toEqual(["classes/11B/marks.csv", "classes/12D/marks.csv"]);
  vi.useRealTimers();
});

describe("once the folder is back, this computer's changes", () => {
  const ATT = `classes/${CLS}/attendance.csv`;
  const offline = async (rel: string, text: string) => {
    await startOfflineSession(paths, REAL);
    await disk.writeAtomic(`${paths.copy}/${rel}`, text);
  };
  /** Sent there from this computer's copy, as at any natural pause (batchSync.ts). Then the folder itself can be read. */
  const comeBack = async (stamp = "s1") => {
    setFolder(REAL, null, paths.copy);
    const report = await sendChanges(paths, REAL, stamp, true);
    setFolder(null, null);
    if (report.failed.length > 0) return report;
    // What came of it is here as well, with nothing left to send.
    expect(await changedFiles(paths)).toEqual([]);
    for (const [path, text] of disk.files) if (path.startsWith(`${paths.copy}/classes/`)) expect(await disk.readText(path.replace(paths.copy, REAL))).toBe(text);
    return report;
  };

  it("are copied across when the data folder hasn't changed", async () => {
    await offline(ATT, att(["2026-03-09", "s1", "P"], ["2026-03-10", "s1", "A"]));
    expect(await comeBack()).toMatchObject({ copied: [ATT], joined: [], keptAside: [], notes: [] });
    expect(await disk.readText(`${REAL}/${ATT}`)).toBe(att(["2026-03-09", "s1", "P"], ["2026-03-10", "s1", "A"]));
  });

  it("are joined with work done on another computer since the copy was taken", async () => {
    await offline(ATT, att(["2026-03-09", "s1", "P"], ["2026-03-10", "s1", "A"]));
    await disk.writeAtomic(`${REAL}/${ATT}`, att(["2026-03-09", "s1", "L"], ["2026-03-09", "s2", "P"]));
    const r = await comeBack();
    expect(r.joined).toEqual([ATT]);
    const rows = parseCsv(await disk.readText(`${REAL}/${ATT}`)).map((x) => `${x.date} ${x.student_id} ${x.status}`);
    expect(rows).toEqual(["2026-03-09 s1 L", "2026-03-09 s2 P", "2026-03-10 s1 A"]);
    // Both originals are kept.
    for (const [side, mark] of [["drive", "2026-03-09,s1,L"], ["this-computer", "2026-03-10,s1,A"]]) {
      expect(await disk.readText(`${REAL}/backups/.sync/s1/${side}/${ATT}`)).toContain(mark);
    }
  });

  it("go there too from a session that was closed before Drive came back", async () => {
    await offline(ATT, att(["2026-03-09", "s1", "P"], ["2026-03-10", "s1", "A"]));
    // The app closes; next morning Drive is up. Boot sees the marker first.
    const next = await localPaths();
    const session = await readSession(next);
    expect(decideBoot({ savedDir: REAL, session, ready: true, source: null })).toEqual({ kind: "open", dir: REAL });
    await comeBack();
    expect(await disk.readText(`${REAL}/${ATT}`)).toContain("2026-03-10,s1,A");
  });

  it("go across but for a file that can't be read just now, which goes the next time", async () => {
    await offline(ATT, att(["2026-03-09", "s1", "P"], ["2026-03-10", "s1", "A"]));
    const info = `classes/${CLS}/class.md`;
    await disk.writeAtomic(`${paths.copy}/${info}`, (await disk.readText(`${paths.copy}/${info}`)).replace("Lab 3", "Lab 7"));
    // Not UTF-8, as Windows sees it (or open in Excel): it can't be read as text.
    await disk.writeAtomic(`${paths.copy}/desktop.ini`, "\uFFFE");
    const { readTextIfExists } = disk;
    disk.readTextIfExists = (path) =>
      path === `${REAL}/${ATT}` ? Promise.reject(new Error("os error 32")) : readTextIfExists.call(disk, path);
    expect(await comeBack()).toMatchObject({ copied: [info], failed: [{ file: ATT, error: "os error 32" }] });
    expect(await disk.readText(`${REAL}/${info}`)).toContain("Lab 7");
    expect(await changedFiles(paths)).toEqual([ATT]);

    disk.readTextIfExists = readTextIfExists;
    expect((await comeBack("s2")).copied).toEqual([ATT]);
    expect(await disk.readText(`${REAL}/${ATT}`)).toContain("2026-03-10,s1,A");
  });

  it("don't make a class again that was renamed on another computer", async () => {
    await repo.saveStudents(REAL, CLS, [{ id: "s1", firstName: "Harry", lastName: "Baker", adamNo: "", gender: "", flags: "", notes: "" }]);
    await disk.snapshot(REAL, "x", 14, { to: paths.copy, guard: paths.session });
    await offline(ATT, att(["2026-03-09", "s1", "P"], ["2026-03-10", "s1", "A"]));
    await disk.rename(`${REAL}/classes/${CLS}`, `${REAL}/classes/10A Physics`);
    const r = await comeBack();
    expect(r.keptAside).toHaveLength(1);
    expect(r.keptAside[0].reason).toMatch(/renamed or removed/);
    expect(await disk.exists(`${REAL}/classes/${CLS}/attendance.csv`)).toBe(false);
    expect(await disk.readTextIfExists(`${REAL}/backups/.sync/s1/this-computer/${ATT}`)).not.toBeNull();
  });

  it("can be a whole new class", async () => {
    await startOfflineSession(paths, REAL);
    await disk.writeAtomic(`${paths.copy}/classes/11B/class.md`, "---\nname: 11B\n---\n");
    const r = await comeBack();
    expect(r.copied).toEqual(["classes/11B/class.md"]);
    expect(await disk.readText(`${REAL}/classes/11B/class.md`)).toContain("name: 11B");
  });

  it("are kept aside if they can't safely be joined", async () => {
    await offline(ATT, att(["2026-03-09", "s1", "A"]));
    await disk.writeAtomic(`${REAL}/${ATT}`, att()); // only its column names
    const r = await comeBack();
    expect(r.keptAside[0].reason).toMatch(/empty/);
    expect(await disk.readText(`${REAL}/${ATT}`)).toBe(att());
    expect(await disk.readText(`${REAL}/backups/.sync/s1/this-computer/${ATT}`)).toContain("2026-03-09,s1,A");
  });

  it("go on where they stopped after a failure, without doubling anything", async () => {
    const BEH = `classes/${CLS}/behaviour.csv`;
    const cols = ["timestamp", "student_id", "code", "points", "note"];
    await startOfflineSession(paths, REAL);
    await disk.writeAtomic(`${paths.copy}/${BEH}`, stringifyCsv([{ timestamp: "t1", student_id: "s1", code: "Q+", points: 1, note: "" }], cols));
    await disk.writeAtomic(`${paths.copy}/${ATT}`, att(["2026-03-10", "s1", "A"]));
    await disk.writeAtomic(`${REAL}/${BEH}`, stringifyCsv([{ timestamp: "t0", student_id: "s2", code: "Q+", points: 1, note: "" }], cols));
    // The data folder drops out after the first file.
    const real = disk.writeAtomic.bind(disk);
    let writes = 0;
    disk.writeAtomic = async (path, text, root) => {
      if (path.startsWith(`${REAL}/classes`) && ++writes > 1) throw new Error("Drive went away");
      return real(path, text, root);
    };
    expect((await comeBack()).failed).toEqual([{ file: BEH, error: "Drive went away" }]);
    disk.writeAtomic = real;
    await comeBack("s2");
    expect(parseCsv(await disk.readText(`${REAL}/${BEH}`))).toHaveLength(2);
    expect(await disk.readText(`${REAL}/${ATT}`)).toContain("2026-03-10,s1,A");
  });

  it("works test totals out again from the joined question marks", async () => {
    const questions = [
      { assessmentId: "t1", id: "1", number: 1, topic: "", marks: 5, cognitiveLevel: "" },
      { assessmentId: "t1", id: "2", number: 2, topic: "", marks: 5, cognitiveLevel: "" },
    ];
    await repo.saveAssessmentQuestions(REAL, CLS, questions);
    await repo.saveQuestionMarks(REAL, CLS, [{ assessmentId: "t1", studentId: "s1", number: 1, mark: 2 }], questions);
    await repo.saveMarks(REAL, CLS, [{ assessmentId: "t1", studentId: "s1", mark: 2, comment: "" }]);
    await disk.snapshot(REAL, "x", 14, { to: paths.copy, guard: paths.session });
    await startOfflineSession(paths, REAL);
    // Offline: Q1 changes to 4 (total 4). At home: Q2 entered as 3 (total 5).
    const QM = `classes/${CLS}/question_marks.csv`;
    const MK = `classes/${CLS}/marks.csv`;
    const qcols = ["assessment_id", "student_id", "q_number", "mark"];
    const mcols = ["assessment_id", "student_id", "mark", "comment"];
    await disk.writeAtomic(`${paths.copy}/${QM}`, stringifyCsv([{ assessment_id: "t1", student_id: "s1", q_number: 1, mark: 4 }], qcols));
    await disk.writeAtomic(`${paths.copy}/${MK}`, stringifyCsv([{ assessment_id: "t1", student_id: "s1", mark: 4, comment: "" }], mcols));
    await disk.writeAtomic(
      `${REAL}/${QM}`,
      stringifyCsv(
        [
          { assessment_id: "t1", student_id: "s1", q_number: 1, mark: 2 },
          { assessment_id: "t1", student_id: "s1", q_number: 2, mark: 3 },
        ],
        qcols,
      ),
    );
    await disk.writeAtomic(`${REAL}/${MK}`, stringifyCsv([{ assessment_id: "t1", student_id: "s1", mark: 5, comment: "" }], mcols));
    await comeBack();
    const marks = await repo.loadMarks(REAL, CLS);
    expect(marks.find((m) => m.studentId === "s1")?.mark).toBe(7);
  });

  it("keeps a mark with its question when another computer took one out meanwhile", async () => {
    const question = (id: string, number: number) => ({ assessmentId: "t1", id, number, topic: "", marks: 5, cognitiveLevel: "" });
    const marks = (...list: number[]) => list.map((mark, i) => ({ assessmentId: "t1", studentId: "s1", number: i + 1, mark }));
    const save = async (dir: string, questions: ReturnType<typeof question>[], ...list: number[]) => {
      await repo.saveAssessmentQuestions(dir, CLS, questions);
      await repo.saveQuestionMarks(dir, CLS, marks(...list), questions);
      await repo.saveMarks(dir, CLS, [{ assessmentId: "t1", studentId: "s1", mark: list.reduce((a, b) => a + b, 0), comment: "" }]);
    };
    const three = [question("1", 1), question("2", 2), question("3", 3)];
    await save(REAL, three, 4, 3, 2);
    await disk.snapshot(REAL, "x", 14, { to: paths.copy, guard: paths.session });
    await startOfflineSession(paths, REAL);
    // Offline the mark for question 3 changes to 5; at home question 2 is taken out.
    await save(paths.copy, three, 4, 3, 5);
    await save(REAL, [question("1", 1), question("3", 2)], 4, 2);
    await comeBack();
    expect(await repo.loadQuestionMarks(REAL, CLS)).toEqual(marks(4, 5));
    expect((await repo.loadMarks(REAL, CLS)).map((m) => m.mark)).toEqual([9]);
    expect(await disk.readText(`${REAL}/classes/${CLS}/question_marks.csv`)).toContain("t1,s1,2,5,3"); // its number now, and its id
  });

  it("leaves no total for a student whose only mark was for a question taken out meanwhile", async () => {
    const questions = ["1", "2"].map((id, i) => ({ assessmentId: "t1", id, number: i + 1, topic: "", marks: 5, cognitiveLevel: "" }));
    /** Each student's one mark: for which question, and their comment. s3's is always there. */
    const save = async (dir: string, count: number, ...list: Array<[string, number, number, string]>) => {
      const all = [["s3", 1, 5, ""] as const, ...list];
      await repo.saveAssessmentQuestions(dir, CLS, questions.slice(0, count));
      await repo.saveQuestionMarks(dir, CLS, all.map(([studentId, number, mark]) => ({ assessmentId: "t1", studentId, number, mark })), questions);
      await repo.saveMarks(dir, CLS, all.map(([studentId, , mark, comment]) => ({ assessmentId: "t1", studentId, mark, comment })));
    };
    await save(REAL, 2, ["s1", 2, 3, ""], ["s2", 2, 3, "Late"]);
    await disk.snapshot(REAL, "x", 14, { to: paths.copy, guard: paths.session });
    await startOfflineSession(paths, REAL);
    // Offline both get 4 for question 2; at home it is taken out, which leaves s2 only the comment.
    await save(paths.copy, 2, ["s1", 2, 4, ""], ["s2", 2, 4, "Late"]);
    await save(REAL, 1);
    await repo.saveMarks(REAL, CLS, [...(await repo.loadMarks(REAL, CLS)), { assessmentId: "t1", studentId: "s2", mark: null, comment: "Late" }]);
    const report = await comeBack();
    expect((await repo.loadMarks(REAL, CLS)).map((m) => [m.studentId, m.mark, m.comment])).toEqual([["s3", 5, ""], ["s2", null, "Late"]]);
    // The marks typed offline aren't thrown away: they are listed, and still in the file.
    expect(report.clashes.filter((c) => c.file.endsWith("question_marks.csv")).map((c) => [c.clash.what, c.clash.ours])).toEqual([
      ["s1, t1, question 2 (taken out)", "4"],
      ["s2, t1, question 2 (taken out)", "4"],
    ]);
    expect((await repo.loadQuestionMarks(REAL, CLS)).filter((m) => m.number === null).map((m) => [m.studentId, m.mark, m.questionId])).toEqual([["s1", 4, "2"], ["s2", 4, "2"]]);
  });

  it("keeps the mark typed for a test cut down to one question, not the sum of its older question marks", async () => {
    const test = (id: string) => ({ id, title: id, date: "2026-03-02", totalMarks: 10, category: "Test", questionCount: 1, contentArea: "", kind: "informal" as const, weight: 1 });
    const typed = (assessmentId: string, studentId: string, mark: number) => ({ assessmentId, studentId, mark, comment: "" });
    await repo.saveAssessments(REAL, CLS, [test("t1"), test("t2")]);
    const left = [{ assessmentId: "t1", id: "1", number: 1, topic: "", marks: 10, cognitiveLevel: "" }];
    await repo.saveAssessmentQuestions(REAL, CLS, left);
    await repo.saveQuestionMarks(REAL, CLS, [{ assessmentId: "t1", studentId: "s1", number: 1, mark: 4 }], left);
    await repo.saveMarks(REAL, CLS, [typed("t1", "s1", 4)]);
    await disk.snapshot(REAL, "x", 14, { to: paths.copy, guard: paths.session });
    await startOfflineSession(paths, REAL);
    // Offline an overall mark is typed (by a version that left the question's mark as it was); at home, a mark for another test.
    await repo.saveMarks(paths.copy, CLS, [typed("t1", "s1", 6)]);
    await repo.saveMarks(REAL, CLS, [typed("t1", "s1", 4), typed("t2", "s1", 9)]);
    await comeBack();
    expect((await repo.loadMarks(REAL, CLS)).map((m) => [m.assessmentId, m.mark])).toEqual([["t1", 6], ["t2", 9]]);
  });

  it("are pointed out if they are twice there now: a student or a test added on both computers", async () => {
    const student = (id: string, firstName: string, lastName: string, adamNo = "") => ({ id, firstName, lastName, adamNo, gender: "", flags: "", notes: "" });
    const test = (id: string, title: string, date = "2026-03-02") => ({ id, title, date, totalMarks: 10, category: "Test", questionCount: 1, contentArea: "", kind: "informal" as const, weight: 1 });
    // Two boys of the same name were there already, and two tests.
    const students = [student("s1", "Sam", "Nel"), student("s2", "Sam", "Nel")];
    const tests = [test("t1", "Quiz"), test("t2", "Quiz")];
    await repo.saveStudents(REAL, CLS, students);
    await repo.saveAssessments(REAL, CLS, tests);
    await disk.snapshot(REAL, "x", 14, { to: paths.copy, guard: paths.session });
    await startOfflineSession(paths, REAL);
    await repo.saveStudents(paths.copy, CLS, [...students, student("a1", "Thabo", "Mokoena"), student("a2", "Liam", "Smith", "123"), student("a3", "Ben", "Roux", "7")]);
    await repo.saveStudents(REAL, CLS, [...students, student("b1", "thabo", "Mokoena "), student("b2", "William", "Smith", "123"), student("b3", "Ben", "Le Roux", "8")]);
    await repo.saveAssessments(paths.copy, CLS, [...tests, test("a1", "Forces"), test("a2", "Waves")]);
    await repo.saveAssessments(REAL, CLS, [...tests, test("b1", "forces"), test("b2", "Waves", "2026-04-02")]);
    const twice = [
      `${CLS}: "Forces" (2026-03-02) appears twice on the Marks page.`,
      `${CLS}: Thabo Mokoena appears twice in the class list — remove one under Class › Students.`,
      `${CLS}: Liam Smith appears twice in the class list — remove one under Class › Students.`,
    ];
    expect((await comeBack()).notes).toEqual(twice);
    // Said once: they are both there on both computers from now on.
    await repo.saveStudents(paths.copy, CLS, [...(await repo.loadStudents(paths.copy, CLS)), student("a4", "Tom", "Fox")]);
    await repo.saveStudents(REAL, CLS, [...(await repo.loadStudents(REAL, CLS)), student("b4", "Dan", "Fox")]);
    expect(await comeBack("s2")).toMatchObject({ joined: [`classes/${CLS}/students.csv`], notes: [] });
  });

  it("come with a note about a sync client's conflict copy of a file they are joined in", async () => {
    await offline(ATT, att(["2026-03-09", "s1", "P"], ["2026-03-10", "s1", "A"]));
    await disk.writeAtomic(`${REAL}/${ATT}`, att(["2026-03-09", "s1", "L"]));
    await disk.writeAtomic(`${REAL}/classes/${CLS}/attendance (1).csv`, "x");
    expect((await comeBack()).notes).toEqual([expect.stringContaining("attendance (1).csv")]);
  });
});

describe("SettleTracker", () => {
  it("needs the folder ready on polls far enough apart", () => {
    const t = new SettleTracker(30_000);
    expect(t.poll(true, 0)).toBe(false);
    expect(t.poll(true, 10_000)).toBe(false);
    expect(t.poll(false, 20_000)).toBe(false);
    expect(t.poll(true, 25_000)).toBe(false);
    expect(t.poll(true, 55_000)).toBe(true);
  });
});

describe("walk", () => {
  it("finds ClassKernel's own files, with all the folders listed at the same time", async () => {
    const disk = new MemFS();
    const files = ["behaviours.csv", "classes/10A/class.md", "classes/10A/marks.csv", "classes/11B/class.md", "layouts/Lab/desks.csv"];
    for (const rel of [...files, "backups/2026-03-02_080000/behaviours.csv", "exports/marks.csv", "layouts/.trash-Lab-1/desks.csv", "classes/10A/photo.jpg"]) {
      await disk.writeAtomic(`G:/Data/${rel}`, "x");
    }
    const { listDir } = disk;
    let [listing, most] = [0, 0];
    disk.listDir = async (path) => {
      most = Math.max(most, ++listing);
      await new Promise((resolve) => setTimeout(resolve, 2));
      listing--;
      return listDir.call(disk, path);
    };
    expect((await walk("G:/Data", "", disk)).sort()).toEqual(files);
    expect(most).toBe(3); // the two classes and the template
    expect(await walk("G:/Data/classes/10A", "classes/10A", disk)).toEqual(files.slice(1, 3));
    expect(await walk("G:/Gone", "", disk)).toEqual([]);
  });
});

describe("isDataFile", () => {
  it("is ClassKernel's own .csv and .md files only", () => {
    for (const ok of ["behaviours.csv", "classes/10A/class.md", "classes/10A/marks.csv", "layouts/Lab/desks.csv"]) expect(isDataFile(ok)).toBe(true);
    for (const no of [
      "desktop.ini",
      "Form F.pdf",
      "classes/10A/~$marks.csv",
      "classes/10A/marks.csv.123-4.tmp.classkernel",
      "layouts/.trash-Lab-1/desks.csv",
      ".source.json",
      "classes/10A/photo.jpg",
    ])
      expect(isDataFile(no)).toBe(false);
  });
});
