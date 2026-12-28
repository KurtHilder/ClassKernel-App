import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { MemFS, setFS, setFolder } from "./fs";
import { CopyBackIncomplete, LocalPaths, SyncReport, localPaths, startOfflineSession, syncBack } from "./offline";
import { sendChanges } from "./batchSync";
import { setTimeZone } from "./time";

// What the list after a join says when both computers changed the same thing.

const REAL = "G:/My Drive/ClassKernel";
/** The data folder both computers start from. */
const FOLDER: Record<string, string> = {
  "behaviours.csv": "code,label\nDIS,Disruption\n",
  "settings.csv": "key,value\ntime_zone,Africa/Johannesburg\n",
  "classes/10A/class.md": "---\nname: 10A\nroom: Lab 3\n---\n",
  "classes/10A/students.csv": "id,first_name,last_name,notes\ns-1,Harry,Baker,\ns-2,Amy,Dlamini,\n",
  "classes/10A/attendance.csv": "date,student_id,status,note\n2026-03-09,s-1,P,\n",
  "classes/10A/behaviour.csv": "timestamp,student_id,code,points,note\n2026-03-09T08:15:00.000Z,s-1,DIS,-1,\n",
  "classes/10A/bathroom.csv": "date,student_id,start,end,duration_seconds\n2026-03-09,s-1,2026-03-09T08:20:00.000Z,,\n",
  "classes/10A/lessons.csv": "session_id,date,timestamp,student_id,points\nl-1,2026-03-09,2026-03-09T08:00:00.000Z,s-1,0\n",
  "classes/10A/notes.csv":
    "id,timestamp,student_id,kind,section,text\nn-1,2026-03-09T08:30:00.000Z,s-1,quick,,Seen\nn-2,2026-03-09T08:45:00.000Z,,quick,,Projector\n",
  "classes/10A/seating.csv": "plan_name,desk_id,seat_index,student_id\nDefault,d1,0,s-1\n",
  "classes/10A/report_comments.csv": "student_id,comment,updated\ns-1,Fair,2026-03-01\n",
  "classes/10A/assessments.csv": "assessment_id,title,date,question_count\na-1,Forces test,2026-03-02,2\na-2,Practical,2026-03-04,1\n",
  "classes/10A/assessment_questions.csv": "assessment_id,q_number,topic,marks,question_id\na-1,1,,5,1\na-1,2,,5,2\n",
  "classes/10A/question_marks.csv": "assessment_id,student_id,q_number,mark,question_id\na-1,s-1,1,4,1\na-1,s-1,2,3,2\n",
  "classes/10A/marks.csv": "assessment_id,student_id,mark,comment\na-1,s-1,7,\na-2,s-1,6,\n",
};

/** Changes to those files: by file (of the class, unless it's there itself), what is replaced by what. */
type Edits = Record<string, Array<[string, string]>>;

let disk: MemFS;
let paths: LocalPaths;

/** Let the two computers make their changes, join them, and give the report. */
type Route = (here: Edits, there: Edits) => Promise<SyncReport>;
const edit = async (dir: string, edits: Edits) => {
  for (const [name, changes] of Object.entries(edits)) {
    const rel = name in FOLDER ? name : `classes/10A/${name}`;
    let text = FOLDER[rel];
    for (const [from, to] of changes) {
      expect(text).toContain(from);
      text = text.replace(from, to);
    }
    await disk.writeAtomic(`${dir}/${rel}`, text);
  }
};
const routes: Array<[string, Route]> = [
  [
    "sent in batches",
    async (here, there) => {
      setFolder(REAL, null, paths.copy);
      await edit(paths.copy, here);
      await edit(REAL, there);
      return sendChanges(paths, REAL, "s1", true);
    },
  ],
  [
    "copied back after working offline",
    async (here, there) => {
      await edit(paths.copy, here);
      await edit(REAL, there);
      return syncBack(paths, REAL, "s1");
    },
  ],
];

/** The list as the banner has it (FolderBanner). */
const list = (report: SyncReport) =>
  report.clashes.map(({ clash: { what, ours, theirs, keptTheirs } }) => {
    if (keptTheirs) return `${what}: the other computer's ${theirs}, not ${ours}`;
    return `${what && `${what}: `}${ours || theirs ? `${ours}, not ${theirs}` : "this computer's version"}`;
  });

beforeEach(async () => {
  disk = new MemFS();
  setFS(disk);
  setTimeZone("Africa/Johannesburg");
  paths = await localPaths();
  for (const [rel, text] of Object.entries(FOLDER)) await disk.writeAtomic(`${REAL}/${rel}`, text);
  await disk.snapshot(REAL, "x", 14, { to: paths.copy, guard: paths.session });
  await startOfflineSession(paths, REAL);
});
afterAll(() => setTimeZone(""));

describe.each(routes)("what both computers changed, %s", (_, join) => {
  it.each([
    ["a question's mark", "question_marks.csv", "1,2,3,2", "1,2,1.5,2", "1,2,5,2", "Harry Baker, Forces test, question 2: 1,5, not 5"],
    ["a test's one mark", "marks.csv", "a-2,s-1,6", "a-2,s-1,7.5", "a-2,s-1,8", "Harry Baker, Practical (mark): 7,5, not 8"],
    ["the comment on a mark", "marks.csv", "7,\n", "7,Late\n", "7,Absent\n", "Harry Baker, Forces test (comment): Late, not Absent"],
    ["a register entry", "attendance.csv", "P,", "A,", "L,", "Harry Baker, 2026-03-09 (status): A, not L"],
    ["a register entry and its note", "attendance.csv", "P,", "A,Ill", "L,", "Harry Baker, 2026-03-09 (status, note): A, Ill, not L"],
    ["a register entry's note only", "attendance.csv", "P,", "L,", "L,Bus", "Harry Baker, 2026-03-09 (note): (none), not Bus"],
    ["a behaviour's note", "behaviour.csv", "DIS,-1,", "DIS,-1,Talking", "DIS,-1,Shouting", "Harry Baker, 2026-03-09 10:15, Disruption (note): Talking, not Shouting"],
    [
      "the end of a trip outside",
      "bathroom.csv",
      "Z,,",
      "Z,2026-03-09T08:24:00.000Z,240",
      "Z,2026-03-09T08:26:00.000Z,360",
      "Harry Baker, 2026-03-09 10:20 (end, duration seconds): 2026-03-09 10:24, 240, not 2026-03-09 10:26, 360",
    ],
    ["points in a lesson", "lessons.csv", "s-1,0", "s-1,1", "s-1,2", "Harry Baker, 2026-03-09 10:00 (points): 1, not 2"],
    ["a report comment", "report_comments.csv", "Fair,2026-03-01", "Good,2026-03-02", "Weak,2026-03-03", "Harry Baker: Good, not Weak"],
    ["a student's notes", "students.csv", "Baker,", "Baker,Glasses", "Baker,Left-handed", "Harry Baker (notes): Glasses, not Left-handed"],
    ["a note on a student", "notes.csv", "Seen", "Seen twice", "Not seen", "Harry Baker, 2026-03-09 10:30: this computer's version"],
    ["a note on a lesson", "notes.csv", "Projector", "New projector", "No projector", "2026-03-09 10:45: this computer's version"],
    ["a note taken out here", "notes.csv", "n-1,2026-03-09T08:30:00.000Z,s-1,quick,,Seen\n", "", "n-1,2026-03-09T08:30:00.000Z,s-1,quick,,Not seen\n", "Harry Baker, 2026-03-09 10:30: (removed), not changed"],
    ["a test's date", "assessments.csv", "03-02", "03-03", "03-05", "Forces test (date): 2026-03-03, not 2026-03-05"],
    ["the topic of a question", "assessment_questions.csv", "1,,", "1,Force,", "1,Work,", "Forces test, question 1 (topic): Force, not Work"],
    ["a question taken out here", "assessment_questions.csv", "a-1,2,,5,2\n", "", "a-1,2,Work,8,2\n", "Forces test, question 2 (taken out): (removed), not Work, 8"],
    ["a question taken out there", "assessment_questions.csv", "a-1,2,,5,2\n", "a-1,2,,8,2\n", "", "Forces test, question 2 (taken out): the other computer's (removed), not 8"],
    // Saved there by an older version, which drops their ids.
    ["a test's questions as a whole", "assessment_questions.csv", "5,1\na-1,2,,5,2\n", "5,1\na-1,2,,8,2\na-1,3,,5,3\n", "5,\n", "Forces test: 3 questions, not 1 question"],
    ["a seating plan", "seating.csv", "d1,0,s-1\n", "d1,0,s-2\n", "d1,0,s-1\nDefault,d1,1,s-2\n", "Default: 1 student, not 2 students"],
    ["a class's room", "class.md", "Lab 3", "Lab 1", "Lab 2", "class room: Lab 1, not Lab 2"],
    ["a setting", "settings.csv", "Africa/Johannesburg", "Africa/Harare", "Africa/Maputo", "time_zone: Africa/Harare, not Africa/Maputo"],
    ["a file that is kept whole", "behaviours.csv", "Disruption", "Disturbance", "Noise", "this computer's version"],
  ])("names %s", async (_, file, was, here, there, line) => {
    expect(list(await join({ [file]: [[was, here]] }, { [file]: [[was, there]] }))).toEqual([line]);
  });

  // Question 1 is taken out, so question 2 moves up; its mark changes on both computers.
  const withoutQ1: Edits = {
    "assessment_questions.csv": [["a-1,1,,5,1\n", ""], ["a-1,2", "a-1,1"]],
    "question_marks.csv": [["a-1,s-1,1,4,1\n", ""], ["s-1,2,3,2", "s-1,1,1,2"]],
    "marks.csv": [["a-1,s-1,7", "a-1,s-1,1"]],
  };
  const marked: Edits = { "question_marks.csv": [["1,2,3,2", "1,2,5,2"]], "marks.csv": [["a-1,s-1,7", "a-1,s-1,9"]] };
  it.each([
    ["here", withoutQ1, marked, "1, not 5"],
    ["there", marked, withoutQ1, "5, not 1"],
  ])("goes by the question's number in the test now: one before it taken out %s", async (_, here, there, marks) => {
    expect(list(await join(here, there))).toEqual([`Harry Baker, Forces test, question 1: ${marks}`]);
  });

  it("goes by a question's own number in the test now as well", async () => {
    const outOf = (marks: number): [string, string] => ["a-1,2,,5,2\n", `a-1,2,,${marks},2\n`];
    const report = await join({ "assessment_questions.csv": [["a-1,1,,5,1\na-1,2,,5,2\n", "a-1,1,,6,2\n"]] }, { "assessment_questions.csv": [outOf(8)] });
    expect(list(report)).toEqual(["Forces test, question 1 (marks): 6, not 8"]);
  });

  it("says so when the question was taken out", async () => {
    const withoutQ2: Edits = { "assessment_questions.csv": [["a-1,2,,5,2\n", ""]], "question_marks.csv": [["a-1,s-1,2,3,2\n", ""]] };
    const report = await join(withoutQ2, { "question_marks.csv": [["1,2,3,2", "1,2,5,2"]] });
    expect(list(report)).toEqual(["Harry Baker, Forces test, question 2 (taken out): (removed), not 5"]);
  });

  it("gives the name a student has now", async () => {
    const report = await join({ "attendance.csv": [["P,", "A,"]] }, { "attendance.csv": [["P,", "L,"]], "students.csv": [["Harry", "Harrison"]] });
    expect(list(report)).toEqual(["Harrison Baker, 2026-03-09 (status): A, not L"]);
  });

  it("finds the name of a student or test that the other computer took out", async () => {
    const report = await join(
      { "marks.csv": [["a-2,s-1,6", "a-2,s-1,7"]], "question_marks.csv": [["1,2,3,2", "1,2,4,2"]] },
      {
        "students.csv": [["s-1,Harry,Baker,\n", ""]],
        "assessments.csv": [["a-2,Practical,2026-03-04,1\n", ""], ["a-1,Forces test,2026-03-02,2\n", ""]],
        "assessment_questions.csv": [["a-1,1,,5,1\na-1,2,,5,2\n", "a-9,1,,5,1\n"]],
        "marks.csv": [["a-2,s-1,6", "a-2,s-1,8"]],
        "question_marks.csv": [["1,2,3,2", "1,2,5,2"]],
      },
    );
    expect(list(report).sort()).toEqual(["Harry Baker, Forces test, question 2: 4, not 5", "Harry Baker, Practical (mark): 7, not 8"]);
  });

  it("tells the ones about one student apart, which privacy mode covers", async () => {
    const changed = (to: string): Edits => ({
      "attendance.csv": [["P,", `P,${to}`]],
      "students.csv": [["Baker,", `Baker,${to}`]],
      "notes.csv": [["Seen", to], ["Projector", to]],
      "seating.csv": [["d1", to]],
      "assessments.csv": [["Forces test", to]],
      "settings.csv": [["Africa/Johannesburg", to]],
      "behaviours.csv": [["Disruption", to]],
    });
    const { clashes } = await join(changed("Here"), changed("There"));
    expect(clashes).toHaveLength(8);
    expect(clashes.filter((c) => c.clash.student).map((c) => c.clash.what).sort()).toEqual([
      "Harry Baker (notes)",
      "Harry Baker, 2026-03-09 (note)",
      "Harry Baker, 2026-03-09 10:30",
    ]);
  });
});

it("a file that can't be read just then costs only a name", async () => {
  const [, copyBack] = routes[1];
  const read = disk.readTextIfExists.bind(disk);
  disk.readTextIfExists = async (path) => {
    if (path === `${REAL}/behaviours.csv`) throw new Error("open in Excel");
    return read(path);
  };
  const report = await copyBack({ "behaviour.csv": [["DIS,-1", "DIS,-2"]] }, { "behaviour.csv": [["DIS,-1", "DIS,-3"]] });
  expect(list(report)).toEqual(["Harry Baker, 2026-03-09 10:15, DIS (points): -2, not -3"]);
});

it("an incomplete copy-back has the names too", async () => {
  const [, copyBack] = routes[1];
  const write = disk.writeAtomic.bind(disk);
  disk.writeAtomic = async (path, text, ...rest) => {
    if (path === `${REAL}/classes/10A/seating.csv`) throw new Error("open in Excel");
    return write(path, text, ...rest);
  };
  const report = await copyBack(
    { "attendance.csv": [["P,", "A,"]], "seating.csv": [["s-1", "s-2"]] },
    { "attendance.csv": [["P,", "L,"]] },
  ).catch((e: unknown) => (e as CopyBackIncomplete).report);
  expect(report.failed.map((f) => f.file)).toEqual(["classes/10A/seating.csv"]);
  expect(list(report)).toEqual(["Harry Baker, 2026-03-09 (status): A, not L"]);
});
