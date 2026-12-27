import { beforeEach, describe, expect, it } from "vitest";
import { MemFS, getFS, setFS, setFolder } from "./fs";
import { parseCsv, stringifyCsv } from "./csv";
import * as repo from "./repo";
import { LocalPaths, changedFiles, localPaths, startOfflineSession, syncBack } from "./offline";
import { sendChanges } from "./batchSync";

// The totals of a test marked per question, when this computer's work is joined
// with another's. Its questions, their marks and the totals are three files,
// which can arrive from the other computer in any order.

const REAL = "G:/My Drive/ClassKernel";
const CLASS = `${REAL}/classes/10A`;
const COLUMNS = {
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
    // Harry gets a mark for question 3 here. Between pauses it goes ahead; the totals wait, as the other computer changed them.
    const three = files("1 2 3", { harry: "4 3 -", amy: "2 2 1" });
    await type(three);
    await send(true);
    await type(files("1 2 3", { harry: "4 1 -", amy: "2 2 1" }));
    await arrive(files("1 2 3", { harry: "4 3 -", amy: "2 2 1" }, { amy: "Late" }), "marks");
    expect((await send(false)).held).toEqual(["classes/10A/marks.csv"]);
    await type(files("1 2 3", { harry: "4 1 5", amy: "2 2 1" }));
    await arrive({ ...files("1 2", { harry: "4 1", amy: "2 2" }), marks: files("1 2", { harry: "4 3", amy: "2 2" }, { amy: "Late" }).marks }, ...ALL);
    await send(true);
    expect(await settled()).toEqual(["harry 5", "amy 4 Late"]);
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

describe("totals, after working offline", () => {
  const offline = async (version: Files) => {
    await write(disk, CLASS, start);
    await disk.snapshot(REAL, "x", 14, { to: paths.copy, guard: paths.session });
    await startOfflineSession(paths, REAL);
    await write(disk, `${paths.copy}/classes/10A`, version);
  };
  const saved = async () => totals(await disk.readText(`${CLASS}/marks.csv`));

  it("keeps one that is in the data folder before its marks", async () => {
    await offline(files("1 2", { harry: "4 3", amy: "2 3" }));
    await write(disk, CLASS, harrysMark, ["marks"]);
    await syncBack(paths, REAL, "s1");
    expect(await saved()).toEqual(["harry 9", "amy 5"]);
  });

  it("adds up marks that are there before their total", async () => {
    await offline(files("1 2", { harry: "4 3", amy: "2 2" }, { amy: "Late" }));
    await write(disk, CLASS, harrysMark, ["question_marks"]);
    await syncBack(paths, REAL, "s1");
    expect(await saved()).toEqual(["harry 9", "amy 4 Late"]);
  });

  it("gets them right the second time if marks.csv couldn't be written the first", async () => {
    await offline(files("1 2", { harry: "1 3", amy: "2 2" }));
    await write(disk, CLASS, harrysMark);
    const save = disk.writeAtomic;
    disk.writeAtomic = (path, text, root) => (path === `${CLASS}/marks.csv` ? Promise.reject(new Error("open in Excel")) : save.call(disk, path, text, root));
    await expect(syncBack(paths, REAL, "s1")).rejects.toThrow("open in Excel");
    disk.writeAtomic = save;
    await syncBack(paths, REAL, "s2");
    expect(await saved()).toEqual(["harry 6", "amy 4"]);
  });
});
