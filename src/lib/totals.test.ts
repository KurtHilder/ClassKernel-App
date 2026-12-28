import { beforeEach, describe, expect, it } from "vitest";
import { MemFS, getFS, setFS, setFolder } from "./fs";
import { parseCsv, stringifyCsv } from "./csv";
import * as repo from "./repo";
import { LocalPaths, changedFiles, localPaths, startOfflineSession } from "./offline";
import { sendChanges } from "./batchSync";

// The totals of a test marked per question, when this computer's work is joined
// with another's. Its questions, their marks and the totals are three files,
// which can arrive from the other computer in any order. What the test is out
// of is in a fourth.

const REAL = "G:/My Drive/ClassKernel";
const CLASS = `${REAL}/classes/10A`;
const COLUMNS = {
  assessments: ["assessment_id", "title", "date", "total_marks", "category", "question_count", "content_area", "kind", "weight"],
  assessment_questions: ["assessment_id", "q_number", "topic", "marks", "cognitive_level", "question_id"],
  question_marks: ["assessment_id", "student_id", "q_number", "mark", "question_id"],
  marks: ["assessment_id", "student_id", "mark", "comment"],
};
type File = keyof typeof COLUMNS;
type Files = Record<File, string>;

/**
 * Test t1 as one computer has it: its questions by their ids, each student's
 * marks for them ("-" for none), and comments. The totals are what the marks
 * add up to, apart from those given as overall marks.
 */
function files(questions: string, marks: Record<string, string>, comments: Record<string, string> = {}, overall: Record<string, number> = {}): Files {
  const ids = questions.split(" ");
  const given = Object.entries(marks).flatMap(([student, list]) =>
    list.split(" ").flatMap((mark, i) => (mark === "-" ? [] : [{ assessment_id: "t1", student_id: student, q_number: i + 1, mark: Number(mark), question_id: ids[i] }])),
  );
  const total = (student: string): number | "" => {
    const own = given.filter((m) => m.student_id === student);
    return overall[student] ?? (own.length > 0 ? own.reduce((sum, m) => sum + m.mark, 0) : "");
  };
  const students = [...new Set([...Object.keys(marks), ...Object.keys(comments), ...Object.keys(overall)])];
  return {
    assessments: stringifyCsv(
      [{ assessment_id: "t1", title: "Test", date: "2026-03-02", total_marks: ids.length * 5, category: "Test", question_count: ids.length, content_area: "", kind: "informal", weight: 1 }],
      COLUMNS.assessments,
    ),
    assessment_questions: stringifyCsv(ids.map((id, i) => ({ assessment_id: "t1", q_number: i + 1, topic: "", marks: 5, cognitive_level: "", question_id: id })), COLUMNS.assessment_questions),
    question_marks: stringifyCsv(given, COLUMNS.question_marks),
    marks: stringifyCsv(
      students.map((s) => ({ assessment_id: "t1", student_id: s, mark: total(s), comment: comments[s] ?? "" })).filter((m) => m.mark !== "" || m.comment),
      COLUMNS.marks,
    ),
  };
}

const ALL = Object.keys(COLUMNS) as File[];
const write = async (fs: { writeAtomic(path: string, text: string): Promise<void> }, dir: string, version: Files, which = ALL) => {
  for (const f of which) await fs.writeAtomic(`${dir}/${f}.csv`, version[f]);
};
/** What marks.csv says: each student's total, and their comment. */
const totals = (text: string) => parseCsv(text).map((r) => `${r.student_id} ${r.mark || "-"}${r.comment ? ` ${r.comment}` : ""}`);

let disk: MemFS;
let paths: LocalPaths;

beforeEach(async () => {
  disk = new MemFS();
  setFS(disk);
  paths = await localPaths();
  await repo.ensureDataDir(REAL);
});

const start = files("1 2", { harry: "4 3", amy: "2 2" });
/** The other computer changes Harry's mark for question 2 from 3 to 5. */
const harrysMark = files("1 2", { harry: "4 5", amy: "2 2" });

describe("totals, sent in batches", () => {
  let stamp = 0;
  const type = (version: Files) => write(getFS(), CLASS, version);
  /** Files from the other computer, in the data folder. */
  const arrive = (version: Files, ...which: File[]) => write(disk, CLASS, version, which);
  const send = (atPause: boolean) => sendChanges(paths, REAL, `s${++stamp}`, atPause);
  /** Send while marks.csv in the data folder is open in Excel, so that it has to wait. */
  const sendAllButTotals = async (atPause: boolean) => {
    const { writeAtomic } = disk;
    disk.writeAtomic = async (path, ...rest) => {
      if (path === `${CLASS}/marks.csv`) throw new Error("being used by another process (os error 32)");
      return writeAtomic.call(disk, path, ...rest);
    };
    expect((await send(atPause)).failed.map((f) => f.file)).toEqual(["classes/10A/marks.csv"]);
    disk.writeAtomic = writeAtomic;
  };
  /** The totals after a pause, which are the same here and in the data folder. */
  const settled = async () => {
    const [here, there] = await Promise.all([getFS().readText(`${CLASS}/marks.csv`), disk.readText(`${CLASS}/marks.csv`)]);
    expect(here).toBe(there);
    expect(await changedFiles(paths)).toEqual([]);
    return totals(here);
  };

  beforeEach(async () => {
    await disk.snapshot(REAL, "x", 14, { to: paths.copy, guard: paths.session });
    await startOfflineSession(paths, REAL);
    setFolder(REAL, null, paths.copy);
    await type(start);
    await send(true); // both computers start from this
  });

  describe("a total that arrives before the marks it was added up from", () => {
    it.each([
      ["a mark for another student", files("1 2", { harry: "4 3", amy: "2 3" }), ["harry 9", "amy 5"]],
      ["a comment on another student", files("1 2", { harry: "4 3", amy: "2 2" }, { amy: "Late" }), ["harry 9", "amy 4 Late"]],
      ["a comment on the same student", files("1 2", { harry: "4 3", amy: "2 2" }, { harry: "Late" }), ["harry 9 Late", "amy 4"]],
    ])("isn't put back to the old one by %s typed here meanwhile", async (_, typed, expected) => {
      await type(typed);
      await arrive(harrysMark, "marks");
      expect((await send(true)).clashes).toEqual([]);
      expect(await settled()).toEqual(expected);
      // Its marks arrive, with what was typed here in them.
      const now = (await disk.readText(`${CLASS}/question_marks.csv`)).replace("harry,2,3", "harry,2,5");
      await disk.writeAtomic(`${CLASS}/question_marks.csv`, now);
      await send(true);
      expect(await settled()).toEqual(expected);
    });

    it("isn't put back at a later pause either", async () => {
      await arrive(harrysMark, "marks");
      await send(true);
      expect(await settled()).toEqual(["harry 9", "amy 4"]);
      await type({ ...files("1 2", { harry: "4 3", amy: "2 3" }), marks: harrysMark.marks.replace("amy,4", "amy,5") });
      await arrive({ ...harrysMark, marks: harrysMark.marks + "t2,harry,8,\r\n" }, "marks");
      await send(true);
      expect(await settled()).toEqual(["harry 9", "amy 5", "harry 8"]);
    });
  });

  it("adds up marks that arrive before their total", async () => {
    await type(files("1 2", { harry: "4 3", amy: "2 2" }, { amy: "Late" }));
    await arrive(files("1 2", { harry: "4 5", amy: "2 2", olivia: "1 -" }), "question_marks");
    await send(true);
    expect(await settled()).toEqual(["harry 9", "amy 4 Late", "olivia 1"]);
  });

  it("leaves files alone that the other computer is still sending, so its next one can't clash with this one's", async () => {
    // Its marks are here and the total isn't, but nothing was typed here.
    await arrive(harrysMark, "question_marks");
    expect((await send(true)).copied).toEqual([]);
    expect(await settled()).toEqual(["harry 7", "amy 4"]);
    // It takes out question 1: the marks for that aren't here yet, and only a comment was typed here.
    await type({ ...harrysMark, marks: files("1 2", { harry: "4 3", amy: "2 2" }, { amy: "Late" }).marks });
    await arrive(files("2", { harry: "5", amy: "2" }), "assessment_questions", "marks");
    await send(true);
    expect(await settled()).toEqual(["harry 5", "amy 2 Late"]);
    expect(await disk.readText(`${CLASS}/question_marks.csv`)).toBe(harrysMark.question_marks);
  });

  it("adds up the marks of a student both computers marked, without listing the two old totals", async () => {
    await type(files("1 2", { harry: "1 3", amy: "2 2" }));
    await arrive(harrysMark, ...ALL);
    const report = await send(true);
    expect(await settled()).toEqual(["harry 6", "amy 4"]);
    expect(report.clashes).toEqual([]);
  });

  it("lists a mark both computers changed, but not the total it makes", async () => {
    await type(files("1 2", { harry: "4 1", amy: "2 2" }));
    await arrive(harrysMark, ...ALL);
    const report = await send(true);
    expect(await settled()).toEqual(["harry 5", "amy 4"]);
    expect(report.clashes.map((c) => c.file)).toEqual(["classes/10A/question_marks.csv"]);
  });

  it("doesn't say it kept this computer's total when it added the marks up instead", async () => {
    // Harry's mark for question 2 changes here. There his other one does, and question 2 is taken out; the marks aren't here yet.
    await type(files("1 2", { harry: "4 1", amy: "2 2" }));
    await arrive(files("1", { harry: "2", amy: "2" }), "assessment_questions", "marks");
    const report = await send(true);
    expect(await settled()).toEqual(["harry 4", "amy 2"]);
    expect(report.clashes).toEqual([]);
  });

  it("adds up a total again that both computers changed to the same number, with marks for different questions", async () => {
    await type(files("1 2", { harry: "5 3", amy: "2 2" }));
    await arrive(files("1 2", { harry: "4 4", amy: "2 2" }), ...ALL);
    await send(true);
    expect(await settled()).toEqual(["harry 9", "amy 4"]);
  });

  it("doesn't list a total that came before its marks as changed on both", async () => {
    // Harry's mark for question 1 changes here, the one for question 2 there: only his total is here yet.
    await type(files("1 2", { harry: "1 3", amy: "2 2" }));
    await arrive(harrysMark, "marks");
    expect((await send(true)).clashes).toEqual([]);
    expect(await settled()).toEqual(["harry 4", "amy 4"]);
  });

  it("adds up a total again that was saved here just before the app had read the other computer's mark", async () => {
    // Harry's marks are here as joined, 1 and 5; his total is still from 1 and 3.
    await type({ ...files("1 2", { harry: "1 5", amy: "2 2" }), marks: files("1 2", { harry: "1 3", amy: "2 2" }).marks });
    await arrive(harrysMark, ...ALL);
    expect((await send(true)).clashes).toEqual([]);
    expect(await settled()).toEqual(["harry 6", "amy 4"]);
  });

  it("keeps a student's total from before the test had questions as it was typed here, and lists it if it was typed on both", async () => {
    await type(files("1 2", { harry: "4 3" }, {}, { amy: 5 }));
    await send(true);
    await type(files("1 2", { harry: "4 3" }, {}, { amy: 8 }));
    await arrive(files("1 2", { harry: "4 5" }, {}, { amy: 6 }), ...ALL);
    const report = await send(true);
    expect(await settled()).toEqual(["harry 9", "amy 8"]);
    expect(report.clashes.map(({ clash }) => [clash.ours, clash.theirs])).toEqual([["8", "6"]]);
  });

  it("gives a student a total again who lost it here and got another mark there", async () => {
    await type(files("1 2", { harry: "4 3", amy: "- -" }));
    await arrive(files("1 2 3", { harry: "4 3 -", amy: "2 2 5" }), ...ALL);
    await send(true);
    expect(await settled()).toEqual(["harry 7", "amy 5"]);
  });

  it("leaves no total for a student whose marks were all taken out, here or one on each computer", async () => {
    await type(files("1 2", { harry: "4 3", amy: "2 2", ben: "1 1" }));
    await send(true);
    await type(files("1 2", { harry: "- 3", amy: "- 2" }, { amy: "Late" }));
    await arrive(files("1 2", { harry: "4 -", amy: "2 -", ben: "1 1" }), ...ALL);
    await send(true);
    // The row goes with the last mark, unless it still holds a comment.
    expect(await settled()).toEqual(["amy - Late"]);
  });

  it("leaves out a mark whose question isn't in the test any more", async () => {
    /** With Harry's mark for a question that was taken out on another computer. */
    const taken = (version: Files) => ({ ...version, question_marks: version.question_marks + "t1,harry,,1,x\r\n" });
    await type(taken(start));
    await send(true);
    await type(taken(files("1 2", { harry: "1 3", amy: "2 2" })));
    await arrive(taken(harrysMark), ...ALL);
    await send(true);
    expect(await settled()).toEqual(["harry 6", "amy 4"]);
  });

  it("keeps a mark's total when the mark was sent before it, and another question was taken out there", async () => {
    // Harry's mark for question 2 changes here. It goes ahead; the totals wait.
    const three = files("1 2 3", { harry: "4 3 -", amy: "2 2 1" });
    await type(three);
    await send(true);
    await type(files("1 2 3", { harry: "4 1 -", amy: "2 2 1" }));
    await sendAllButTotals(false);
    await type(files("1 2 3", { harry: "4 1 5", amy: "2 2 1" }));
    await arrive({ ...files("1 2", { harry: "4 1", amy: "2 2" }), marks: files("1 2", { harry: "4 3", amy: "2 2" }, { amy: "Late" }).marks }, ...ALL);
    await send(true);
    expect(await settled()).toEqual(["harry 5", "amy 4 Late"]);
  });

  it("adds up a total again when a mark both computers changed was sent before it, and has been changed back here since", async () => {
    await type(files("1 2", { harry: "4 1", amy: "2 2" }));
    await arrive(harrysMark, ...ALL);
    await sendAllButTotals(true);
    await type(start);
    await send(true);
    expect(await settled()).toEqual(["harry 7", "amy 4"]);
  });

  describe("in a test with one question", () => {
    const one = files("1", { harry: "4", amy: "2" });
    beforeEach(async () => {
      await type(one);
      await send(true);
    });

    it("keeps an overall mark as it was typed, whichever computer it was typed on", async () => {
      // Older versions leave the question's own mark as it was.
      await type(files("1", { harry: "4", amy: "2" }, {}, { harry: 3 }));
      await arrive(files("1", { harry: "4", amy: "2" }, {}, { amy: 5 }), ...ALL);
      const report = await send(true);
      expect(await settled()).toEqual(["harry 3", "amy 5"]);
      expect(report.clashes).toEqual([]);
    });

    it("keeps an overall mark typed here just after the test's other question was taken out", async () => {
      await type(start);
      await send(true);
      await type(files("1", { harry: "4", amy: "2" }, {}, { harry: 3 }));
      await arrive(files("1 2", { harry: "4 3", amy: "2 2" }, { amy: "Late" }), "marks");
      await send(true);
      expect(await settled()).toEqual(["harry 3", "amy 2 Late"]);
    });

    it("lists an overall mark typed on both", async () => {
      await type(files("1", { harry: "4", amy: "2" }, {}, { harry: 3 }));
      await arrive(files("1", { harry: "4", amy: "2" }, {}, { harry: 1 }), ...ALL);
      const report = await send(true);
      expect(await settled()).toEqual(["harry 3", "amy 2"]);
      expect(report.clashes.map((c) => [c.file, c.clash.ours, c.clash.theirs])).toEqual([["classes/10A/marks.csv", "3", "1"]]);
    });
  });

  it("has the right total for a question left alone in the test here, and marked again there", async () => {
    await type(files("2", { harry: "3", amy: "2" }));
    await arrive(harrysMark, ...ALL);
    await send(true);
    expect(await settled()).toEqual(["harry 5", "amy 2"]);
  });
});

/** What assessments.csv says about test t1: how many questions, what they are out of, and its weight. */
const test1 = (text: string) => {
  const t = parseCsv(text).find((r) => r.assessment_id === "t1")!;
  return `${t.question_count} questions out of ${t.total_marks}, weight ${t.weight}`;
};
/** Test t1's questions: their ids and topics, in order. */
const listed = (text: string) => parseCsv(text).map((r) => r.question_id + (r.topic && ` ${r.topic}`));

describe("what a test is out of, sent in batches", () => {
  const TESTS = `${CLASS}/assessments.csv`;
  const LIST = `${CLASS}/assessment_questions.csv`;
  let stamp = 0;
  const type = (version: Partial<Files>) => write(getFS(), CLASS, version as Files, Object.keys(version) as File[]);
  const arrive = (version: Files, ...which: File[]) => write(disk, CLASS, version, which);
  const pause = () => sendChanges(paths, REAL, `t${++stamp}`, true);
  /** After a pause: the test's questions and details, the same here and in the data folder. */
  const settled = async () => {
    for (const file of [TESTS, LIST]) expect(await getFS().readText(file)).toBe(await disk.readText(file));
    expect(await changedFiles(paths)).toEqual([]);
    return [listed(await disk.readText(LIST)), test1(await disk.readText(TESTS))];
  };
  /** With a topic for question 1. */
  const withTopic = (version: Files): Files => ({ ...version, assessment_questions: version.assessment_questions.replace("t1,1,,", "t1,1,Waves,") });

  beforeEach(async () => {
    await disk.snapshot(REAL, "x", 14, { to: paths.copy, guard: paths.session });
    await startOfflineSession(paths, REAL);
    setFolder(REAL, null, paths.copy);
    await type(start);
    await pause(); // both computers start from this
  });

  it("is what the joined questions add up to when both computers changed them", async () => {
    await type(files("1 2 3", { harry: "4 3 -", amy: "2 2 -" }));
    await arrive(files("2", { harry: "3", amy: "2" }), ...ALL);
    const report = await pause();
    expect(await settled()).toEqual([["2", "3"], "2 questions out of 10, weight 1"]);
    expect(report.clashes).toEqual([]);
    // As the marks do: question 1's went with it.
    expect(totals(await disk.readText(`${CLASS}/marks.csv`))).toEqual(["harry 3", "amy 2"]);
  });

  it("stays right for a question taken out there and the test's weight changed here", async () => {
    await type({ assessments: start.assessments.replace("informal,1", "informal,2") });
    await arrive(files("1", { harry: "4", amy: "2" }), ...ALL);
    expect((await pause()).clashes).toEqual([]);
    expect(await settled()).toEqual([["1"], "1 questions out of 5, weight 2"]);
  });

  it("isn't put back when it arrives before the questions, whatever was typed here meanwhile", async () => {
    await type(files("1 2", { harry: "4 3", amy: "2 5" }));
    await arrive(files("1", { harry: "4", amy: "2" }), "assessments");
    await pause();
    expect(await settled()).toEqual([["1", "2"], "1 questions out of 5, weight 1"]);
    await arrive(files("1", { harry: "4", amy: "2" }), "assessment_questions");
    expect((await pause()).copied).toEqual([]);
    expect(await settled()).toEqual([["1"], "1 questions out of 5, weight 1"]);
  });

  it("comes right with the questions when a save here had put the old one back", async () => {
    const theirs = files("1", { harry: "4", amy: "2" });
    await arrive(theirs, "assessments");
    await pause();
    // The app saves all of a class's tests as they are on screen, where this one still has two questions.
    await type({ assessments: start.assessments.replace("informal,1", "informal,2") });
    await arrive(theirs, "assessment_questions", "question_marks", "marks");
    await pause();
    expect(await settled()).toEqual([["1"], "1 questions out of 5, weight 2"]);
  });

  it("is left to the other computer to send, as the marks are, when only a topic was changed here", async () => {
    await type({ assessment_questions: withTopic(start).assessment_questions });
    const theirs = files("1", { harry: "4", amy: "2" });
    await arrive(theirs, "assessment_questions");
    const report = await pause();
    expect(report.joined).toEqual(["classes/10A/assessment_questions.csv"]);
    expect(await settled()).toEqual([["1 Waves"], "2 questions out of 10, weight 1"]);
    // The rest of its files are as they were, so what it is still sending can't clash with them.
    for (const f of ["assessments", "question_marks", "marks"] as const) expect(await disk.readText(`${CLASS}/${f}.csv`)).toBe(start[f]);
    await arrive(theirs, "assessments", "question_marks", "marks");
    expect((await pause()).copied).toEqual([]);
    expect(await settled()).toEqual([["1 Waves"], "1 questions out of 5, weight 1"]);
  });

  it("goes with this computer's questions where those are kept as a whole", async () => {
    // An older version took question 2 out there, and dropped the ids.
    const older = files("1", { harry: "4", amy: "2" });
    await type({ assessment_questions: withTopic(start).assessment_questions });
    await arrive({ ...older, assessment_questions: older.assessment_questions.replace(",5,,1", ",5,,") }, "assessments", "assessment_questions");
    const report = await pause();
    expect(await settled()).toEqual([["1 Waves", "2"], "2 questions out of 10, weight 1"]);
    expect(report.clashes.map((c) => [c.clash.what, c.clash.ours, c.clash.theirs])).toEqual([["Test", "2 questions", "1 question"]]);
  });

  it("is a clash like any other in a test with one mark per student", async () => {
    const one = (outOf: number) => `${start.assessments}t2,Practical,2026-03-04,${outOf},Test,1,,informal,1\r\n`;
    await type({ assessments: one(20) });
    await pause();
    await type({ assessments: one(25) });
    await arrive({ ...start, assessments: one(30) }, "assessments");
    const report = await pause();
    expect(report.clashes.map((c) => [c.clash.what, c.clash.ours, c.clash.theirs])).toEqual([["Practical (total marks)", "25", "30"]]);
    expect(await disk.readText(TESTS)).toBe(one(25));
  });
});

describe("totals, after working offline", () => {
  const offline = async (version: Files) => {
    await write(disk, CLASS, start);
    await disk.snapshot(REAL, "x", 14, { to: paths.copy, guard: paths.session });
    await startOfflineSession(paths, REAL);
    await write(disk, `${paths.copy}/classes/10A`, version);
    setFolder(REAL, null, paths.copy);
  };
  const comeBack = () => sendChanges(paths, REAL, "s1", true);
  const saved = async () => totals(await disk.readText(`${CLASS}/marks.csv`));

  it("keeps one that is in the data folder before its marks", async () => {
    await offline(files("1 2", { harry: "4 3", amy: "2 3" }));
    await write(disk, CLASS, harrysMark, ["marks"]);
    await comeBack();
    expect(await saved()).toEqual(["harry 9", "amy 5"]);
  });

  it("are out of what the questions add up to, if both computers changed them", async () => {
    await offline(files("1 2 3", { harry: "4 3 5", amy: "2 2 -" }));
    await write(disk, CLASS, files("2", { harry: "3", amy: "2" }));
    const report = await comeBack();
    expect(listed(await disk.readText(`${CLASS}/assessment_questions.csv`))).toEqual(["2", "3"]);
    expect(test1(await disk.readText(`${CLASS}/assessments.csv`))).toBe("2 questions out of 10, weight 1");
    expect(await saved()).toEqual(["harry 8", "amy 2"]);
    expect(report.clashes).toEqual([]);
  });

  it("adds up marks that are there before their total", async () => {
    await offline(files("1 2", { harry: "4 3", amy: "2 2" }, { amy: "Late" }));
    await write(disk, CLASS, harrysMark, ["question_marks"]);
    await comeBack();
    expect(await saved()).toEqual(["harry 9", "amy 4 Late"]);
  });

  it("gets them right the second time if marks.csv couldn't be written the first", async () => {
    await offline(files("1 2", { harry: "1 3", amy: "2 2" }));
    await write(disk, CLASS, harrysMark);
    const save = disk.writeAtomic;
    disk.writeAtomic = (path, text, root) => (path === `${CLASS}/marks.csv` ? Promise.reject(new Error("open in Excel")) : save.call(disk, path, text, root));
    expect((await comeBack()).failed).toEqual([{ file: "classes/10A/marks.csv", error: "open in Excel" }]);
    disk.writeAtomic = save;
    await comeBack();
    expect(await saved()).toEqual(["harry 6", "amy 4"]);
  });
});
