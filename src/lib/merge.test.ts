import { describe, expect, it } from "vitest";
import { mergeFile } from "./merge";
import { parseCsv, stringifyCsv } from "./csv";

const ATT = "classes/10A/attendance.csv";
const ATT_COLS = ["date", "student_id", "status", "note"];
const att = (...rows: Array<[string, string, string]>) =>
  stringifyCsv(
    rows.map(([date, student_id, status]) => ({ date, student_id, status, note: "" })),
    ATT_COLS,
  );

const merged = (r: ReturnType<typeof mergeFile>) => {
  if (r.status !== "merged") throw new Error(`refused: ${r.reason}`);
  return r;
};
const rowsOf = (text: string) => parseCsv(text);

describe("mergeFile — rows identified by key", () => {
  const base = att(["2026-03-09", "s1", "P"], ["2026-03-09", "s2", "P"]);

  it("keeps rows added on both sides", () => {
    const ours = att(["2026-03-09", "s1", "P"], ["2026-03-09", "s2", "P"], ["2026-03-10", "s1", "P"]);
    const theirs = att(["2026-03-09", "s1", "P"], ["2026-03-09", "s2", "A"], ["2026-03-08", "s1", "L"]);
    const r = merged(mergeFile(ATT, base, ours, theirs));
    expect(rowsOf(r.text).map((x) => `${x.date} ${x.student_id} ${x.status}`)).toEqual([
      "2026-03-09 s1 P",
      "2026-03-09 s2 A",
      "2026-03-08 s1 L",
      "2026-03-10 s1 P",
    ]);
    expect(r.clashes).toEqual([]);
  });

  it("lets this computer win when both changed the same entry, and reports it", () => {
    const ours = att(["2026-03-09", "s1", "A"], ["2026-03-09", "s2", "P"]);
    const theirs = att(["2026-03-09", "s1", "L"], ["2026-03-09", "s2", "P"]);
    const r = merged(mergeFile(ATT, base, ours, theirs));
    expect(rowsOf(r.text).find((x) => x.student_id === "s1")?.status).toBe("A");
    expect(r.clashes).toHaveLength(1);
    expect(r.clashes[0].what).toBe("2026-03-09, s1");
  });

  it("removes a row this computer removed, and keeps a removal over an edit elsewhere", () => {
    const ours = att(["2026-03-09", "s1", "P"]);
    const theirs = att(["2026-03-09", "s1", "P"], ["2026-03-09", "s2", "E"]);
    const r = merged(mergeFile(ATT, base, ours, theirs));
    expect(rowsOf(r.text).map((x) => x.student_id)).toEqual(["s1"]);
    expect(r.clashes).toHaveLength(1);
  });

  it("changes nothing when run again on its own result", () => {
    const ours = att(["2026-03-09", "s1", "A"], ["2026-03-10", "s1", "P"]);
    const theirs = att(["2026-03-09", "s1", "P"], ["2026-03-09", "s2", "P"], ["2026-03-08", "s3", "L"]);
    const once = merged(mergeFile(ATT, base, ours, theirs)).text;
    const twice = merged(mergeFile(ATT, base, ours, once)).text;
    expect(twice).toBe(once);
  });

  it("never counts a behaviour event twice when a join is retried", () => {
    const rel = "classes/10A/behaviour.csv";
    const cols = ["timestamp", "student_id", "code", "points", "note"];
    const ev = (ts: string, id: string) => ({ timestamp: ts, student_id: id, code: "Q+", points: 1, note: "" });
    const b = stringifyCsv([ev("2026-03-09T08:00:00Z", "s1")], cols);
    const o = stringifyCsv([ev("2026-03-09T08:00:00Z", "s1"), ev("2026-03-10T08:00:00Z", "s2")], cols);
    const t = stringifyCsv([ev("2026-03-09T08:00:00Z", "s1"), ev("2026-03-09T19:00:00Z", "s3")], cols);
    const once = merged(mergeFile(rel, b, o, t)).text;
    expect(rowsOf(once)).toHaveLength(3);
    expect(rowsOf(merged(mergeFile(rel, b, o, once)).text)).toHaveLength(3);
  });

  it("treats 1.50 and 1.5 as the same mark", () => {
    const rel = "classes/10A/marks.csv";
    const cols = ["assessment_id", "student_id", "mark", "comment"];
    const b = stringifyCsv([{ assessment_id: "a", student_id: "s1", mark: "1.50", comment: "" }], cols);
    const o = stringifyCsv([{ assessment_id: "a", student_id: "s1", mark: "1.5", comment: "" }], cols);
    const t = stringifyCsv([{ assessment_id: "a", student_id: "s1", mark: "7", comment: "" }], cols);
    expect(rowsOf(merged(mergeFile(rel, b, o, t)).text)[0].mark).toBe("7");
  });

  describe("a mark and the comment on it", () => {
    /** Harry's row, "mark comment"; none for a removed one. Amy's is always there. */
    const row = (text?: string) => {
      const [mark, ...comment] = (text ?? "").split(" ");
      const harry = { assessment_id: "t1", student_id: "harry", mark, comment: comment.join(" ") };
      const amy = { assessment_id: "t1", student_id: "amy", mark: "2", comment: "" };
      return stringifyCsv(text === undefined ? [amy] : [harry, amy], ["assessment_id", "student_id", "mark", "comment"]);
    };
    const join = (base: string | undefined, ours: string | undefined, theirs: string | undefined) => {
      const r = merged(mergeFile("classes/10A/marks.csv", row(base), row(ours), row(theirs)));
      const harry = rowsOf(r.text).find((x) => x.student_id === "harry");
      return { harry: harry && `${harry.mark} ${harry.comment}`.trim(), clashes: r.clashes.map((c) => `${c.what} ${c.columns}: ${c.ours}, not ${c.theirs}`) };
    };

    it("are joined each on its own", () => {
      expect(join("5", "5 Late", "7")).toEqual({ harry: "7 Late", clashes: [] });
      expect(join("5", "7", "5 Late")).toEqual({ harry: "7 Late", clashes: [] });
      expect(join(undefined, " Absent", "7")).toEqual({ harry: "7 Absent", clashes: [] });
    });

    it("clash one by one too", () => {
      expect(join("5", "6 Late", "7")).toEqual({ harry: "6 Late", clashes: ["t1, harry mark: 6, not 7"] });
      expect(join("5", "6 Late", "7 Absent")).toEqual({ harry: "6 Late", clashes: ["t1, harry mark: 6, not 7", "t1, harry comment: Late, not Absent"] });
      expect(join("5", "7", "7.0 Late")).toEqual({ harry: "7 Late", clashes: [] });
    });

    it("keep the row while there is one of them, and no longer", () => {
      expect(join("5", undefined, "5 Late").harry).toBe("Late");
      expect(join("5 Late", "5", " Late").harry).toBeUndefined();
    });
  });

  it("ignores a report comment's 'updated' time, so an untouched comment never reverts an edit elsewhere", () => {
    const rel = "classes/10A/report_comments.csv";
    const cols = ["student_id", "comment", "updated"];
    const c = (id: string, comment: string, updated: string) => ({ student_id: id, comment, updated });
    const b = stringifyCsv([c("s1", "Friday", "t0"), c("s2", "Friday", "t0")], cols);
    const o = stringifyCsv([c("s1", "Monday at school", "t2"), c("s2", "Friday", "t2")], cols);
    const t = stringifyCsv([c("s1", "Friday", "t0"), c("s2", "Sunday at home", "t1")], cols);
    const r = rowsOf(merged(mergeFile(rel, b, o, t)).text);
    expect(r.map((x) => x.comment)).toEqual(["Monday at school", "Sunday at home"]);
  });

  it("keeps notes that run over several lines", () => {
    const rel = "classes/10A/students.csv";
    const cols = ["id", "first_name", "last_name", "adam_no", "gender", "flags", "notes"];
    const s = (id: string, notes: string) => ({ id, first_name: "A", last_name: "B", adam_no: "", gender: "", flags: "", notes });
    const b = stringifyCsv([s("s1", "line one")], cols);
    const o = stringifyCsv([s("s1", "line one\nline two, with a comma")], cols);
    const t = stringifyCsv([s("s1", "line one"), s("s2", "")], cols);
    const r = rowsOf(merged(mergeFile(rel, b, o, t)).text);
    expect(r[0].notes).toBe("line one\nline two, with a comma");
    expect(r).toHaveLength(2);
  });

  it("joins a file that is new on both sides", () => {
    const r = merged(mergeFile(ATT, null, att(["2026-03-10", "s1", "P"]), att(["2026-03-10", "s2", "A"])));
    expect(rowsOf(r.text)).toHaveLength(2);
  });

  it("keeps a column a newer version of the app added", () => {
    const t = "date,student_id,status,note,minutes_late\r\n2026-03-09,s1,L,,5\r\n2026-03-09,s2,P,,\r\n";
    const r = rowsOf(merged(mergeFile(ATT, base, base, t)).text);
    expect(r[0].minutes_late).toBe("5");
  });
});

describe("mergeFile — a test's questions and their marks", () => {
  const QM = "classes/10A/question_marks.csv";
  /** Harry's marks, "id@number=mark" each ("@2=4" without an id). */
  const marks = (...list: string[]) =>
    stringifyCsv(
      list.map((m) => m.split(/[@=]/)).map(([question_id, q_number, mark]) => ({ assessment_id: "t1", student_id: "harry", q_number, mark, question_id })),
      ["assessment_id", "student_id", "q_number", "mark", "question_id"],
    );
  const marksOf = (text: string) => rowsOf(text).map((r) => `${r.question_id}@${r.q_number}=${r.mark}`);

  const six = marks("1@1=4", "2@2=4", "3@3=4", "4@4=6", "5@5=2", "6@6=5");
  /** Question 2 taken out, so the ones after it moved up. */
  const withoutQ2 = marks("1@1=4", "3@2=4", "4@3=6", "5@4=2", "6@5=5");
  /** Harry's mark for question 5 changed from 2 to 3. */
  const changedQ5 = marks("1@1=4", "2@2=4", "3@3=4", "4@4=6", "5@5=3", "6@6=5");

  it("keeps a changed mark with its question when a question before it was taken out on the other computer", () => {
    for (const [ours, theirs] of [[withoutQ2, changedQ5], [changedQ5, withoutQ2]]) {
      const r = merged(mergeFile(QM, six, ours, theirs));
      // Their numbers are put right once the questions are joined too (totals.ts).
      expect(marksOf(r.text).map((m) => m.replace(/@\d/, "")).sort()).toEqual(["1=4", "3=4", "4=6", "5=3", "6=5"]);
      expect(r.clashes).toEqual([]);
      expect(merged(mergeFile(QM, six, ours, r.text)).text).toBe(r.text);
    }
  });

  it("reports a mark changed for a question this computer took out", () => {
    const r = merged(mergeFile(QM, six, withoutQ2, six.replace("harry,2,4,2", "harry,2,1,2")));
    expect(marksOf(r.text)).not.toContain("2@2=1");
    expect(r.clashes).toEqual([{ what: "t1, harry, 2", ours: "(removed)", theirs: "t1, harry, 2, 1" }]);
  });

  it("doesn't mix up the marks of questions added on both computers", () => {
    const r = merged(mergeFile(QM, marks("1@1=4"), marks("1@1=4", "q-a@2=3"), marks("1@1=4", "q-b@2=5")));
    expect(marksOf(r.text)).toEqual(["1@1=4", "q-b@2=5", "q-a@2=3"]);
    expect(r.clashes).toEqual([]);
  });

  it("does so the first time as well: a question's first id was its number", () => {
    const base = six.replace(/,\d\r/g, ",\r"); // from before they had ids
    expect(marksOf(base)[4]).toBe("@5=2");
    for (const [ours, theirs] of [[withoutQ2, changedQ5], [changedQ5, withoutQ2]]) {
      const r = merged(mergeFile(QM, base, ours, theirs));
      expect(marksOf(r.text).map((m) => m.replace(/@\d/, "")).sort()).toEqual(["1=4", "3=4", "4=6", "5=3", "6=5"]);
      expect(r.clashes).toEqual([]);
    }
  });

  it("knows a question that had moved before an older version dropped the ids", () => {
    const base = marks("@1=4", "@2=4", "@3=6", "@4=2", "@5=5");
    const changed = marks("1@1=4", "3@2=4", "4@3=6", "5@4=3", "6@5=5");
    for (const [ours, theirs] of [[withoutQ2, changed], [changed, withoutQ2]]) {
      const r = merged(mergeFile(QM, base, ours, theirs));
      expect(marksOf(r.text)).toEqual(marksOf(changed));
      expect(r.clashes).toEqual([]);
    }
  });

  it("trusts the ids the base has, even with another question at that number on both computers", () => {
    // Question 2 is out on both, and each gave one student a first mark for question 3, now the second.
    const olivia = (text: string) => text.split("\r\n").slice(1).join("\r\n").replace(/harry/g, "olivia");
    const here = marks("1@1=4", "3@2=5");
    const there = marks("1@1=4") + olivia(marks("3@2=2"));
    for (const [ours, theirs] of [[here, there], [there, here]]) {
      const r = merged(mergeFile(QM, marks("1@1=4", "2@2=4"), ours, theirs));
      expect(rowsOf(r.text).map((m) => `${m.student_id} ${m.question_id}@${m.q_number}=${m.mark}`).sort()).toEqual(["harry 1@1=4", "harry 3@2=5", "olivia 3@2=2"]);
      expect(r.clashes).toEqual([]);
    }
  });

  it("isn't held back by a mark left from a question taken out long ago", () => {
    const left = (text: string) => text + marks("@7=1").split("\r\n")[1] + "\r\n";
    const r = merged(mergeFile(QM, left(six), withoutQ2, left(changedQ5)));
    expect(marksOf(r.text).map((m) => m.replace(/@\d/, "")).sort()).toEqual(["1=4", "3=4", "4=6", "5=3", "6=5"]);
    expect(marksOf(merged(mergeFile(QM, left(six), left(six), left(changedQ5))).text)).toContain("@7=1");
  });

  it("goes by number while a version has rows without ids, and drops the ids, which may not fit", () => {
    const r = merged(mergeFile(QM, marks("@1=4", "@2=4"), marks("1@1=4", "2@2=5"), marks("@1=3", "@2=4")));
    expect(marksOf(r.text)).toEqual(["@1=3", "@2=5"]);
    expect(r.clashes).toEqual([]);
    // Another test in the same file isn't held back by it.
    const test2 = (n: number, mark: number) => ({ assessment_id: "t2", student_id: "harry", q_number: String(n), mark: String(mark), question_id: "3" });
    const add = (text: string, row: Record<string, string>) => stringifyCsv([...rowsOf(text), row], ["assessment_id", "student_id", "q_number", "mark", "question_id"]);
    const both = merged(mergeFile(QM, add(marks("@1=4"), test2(3, 1)), add(marks("1@1=5"), test2(2, 1)), add(marks("@1=4"), test2(3, 2))));
    expect(marksOf(both.text)).toEqual(["@1=5", "3@3=2"]);
  });

  it("keeps the marks of a question that isn't in the test here", () => {
    const [base, ours, theirs] = [marks("1@1=4", "2@=1"), marks("1@1=5", "2@=1"), marks("1@1=4", "2@=1", "q-x@=3")];
    expect(marksOf(merged(mergeFile(QM, base, ours, theirs)).text)).toEqual(["1@1=5", "2@=1", "q-x@=3"]);
    // With the others going by number as well.
    const byNumber = merged(mergeFile(QM, marks("@1=4", "2@=1"), marks("@1=5", "2@=1"), marks("@1=4", "2@=2")));
    expect(marksOf(byNumber.text)).toEqual(["@1=5", "2@=2"]);
  });

  const QUESTIONS = "classes/10A/assessment_questions.csv";
  /** The questions of a test, "id@number topic" each. */
  const questions = (...list: string[]) =>
    stringifyCsv(
      list.map((q) => q.split(/[@ ]/)).map(([question_id, q_number, topic]) => ({ assessment_id: "t1", q_number, topic, marks: 5, cognitive_level: "L1", question_id })),
      ["assessment_id", "q_number", "topic", "marks", "cognitive_level", "question_id"],
    );

  it("doesn't count giving a test's questions their ids as a change to them", () => {
    const base = questions("@1 Forces", "@2 Energy");
    const given = questions("1@1 Forces", "2@2 Energy");
    const edited = questions("@1 Forces", "@2 Momentum");
    for (const [ours, theirs] of [[given, edited], [edited, given]]) {
      const r = merged(mergeFile(QUESTIONS, base, ours, theirs));
      expect(rowsOf(r.text).map((q) => q.topic)).toEqual(["Forces", "Momentum"]);
      expect(r.clashes).toEqual([]);
    }
  });

  it("keeps a test's questions as a whole when both computers changed them", () => {
    const base = questions("1@1 Forces", "2@2 Energy");
    const r = merged(mergeFile(QUESTIONS, base, questions("2@1 Energy"), questions("1@1 Forces", "2@2 Energy", "q-x@3 Momentum")));
    expect(rowsOf(r.text).map((q) => `${q.question_id}@${q.q_number}`)).toEqual(["2@1"]);
    expect(r.clashes).toHaveLength(1);
  });
});

describe("mergeFile — files it won't join on its own", () => {
  it("refuses when the data folder's copy is empty but wasn't before", () => {
    const base = att(["2026-03-09", "s1", "P"]);
    const r = mergeFile(ATT, base, att(["2026-03-09", "s1", "A"]), "");
    expect(r.status).toBe("refused");
  });

  it("refuses when a version can't be read", () => {
    const r = mergeFile(ATT, att(["2026-03-09", "s1", "P"]), att(["2026-03-09", "s1", "A"]), 'date,student_id\r\n"2026-03-09,s1\r\n');
    expect(r.status).toBe("refused");
  });
});

describe("mergeFile — units that move as a whole", () => {
  const SEAT = "classes/10A/seating.csv";
  const cols = ["plan_name", "desk_id", "seat_index", "student_id"];
  const plan = (name: string, ...ids: string[]) => ids.map((id, i) => ({ plan_name: name, desk_id: "d1", seat_index: i, student_id: id }));

  it("never seats a student twice when both computers rearranged the same plan", () => {
    const b = stringifyCsv(plan("Default", "s1", "s2", "s3"), cols);
    const o = stringifyCsv(plan("Default", "s3", "s1", "s2"), cols);
    const t = stringifyCsv(plan("Default", "s2", "s3", "s1"), cols);
    const r = merged(mergeFile(SEAT, b, o, t));
    expect(rowsOf(r.text).map((x) => x.student_id)).toEqual(["s3", "s1", "s2"]);
    expect(r.clashes).toHaveLength(1);
  });

  it("keeps changes to different plans from each side", () => {
    const b = stringifyCsv([...plan("Default", "s1"), ...plan("Test", "s1")], cols);
    const o = stringifyCsv([...plan("Default", "s2"), ...plan("Test", "s1")], cols);
    const t = stringifyCsv([...plan("Default", "s1"), ...plan("Test", "s3")], cols);
    const r = rowsOf(merged(mergeFile(SEAT, b, o, t)).text);
    expect(r.map((x) => `${x.plan_name}:${x.student_id}`)).toEqual(["Default:s2", "Test:s3"]);
  });

  it("takes this computer's room layout when both changed it", () => {
    const rel = "classes/10A/desks.csv";
    const r = merged(mergeFile(rel, "desk_id\r\nd1\r\n", "desk_id\r\nd1\r\nd2\r\n", "desk_id\r\nd9\r\n"));
    expect(r.text).toBe("desk_id\r\nd1\r\nd2\r\n");
    expect(r.clashes).toHaveLength(1);
  });

  it("takes the data folder's layout when only it changed", () => {
    const rel = "classes/10A/desks.csv";
    expect(merged(mergeFile(rel, "a\r\n", "a\r\n", "b\r\n")).text).toBe("b\r\n");
  });
});

describe("mergeFile — class.md", () => {
  it("joins the class details field by field", () => {
    const rel = "classes/10A/class.md";
    const md = (archived: boolean, notes: string) =>
      `---\nname: 10A\nyear: 10\nsubject: PS\nroom: Lab 3\narchived: ${archived}\ncolor: \n---\n${notes}`;
    const r = merged(mergeFile(rel, md(false, "old"), md(false, "new notes"), md(true, "old")));
    expect(r.text).toContain("archived: true");
    expect(r.text).toContain("new notes");
    expect(r.clashes).toEqual([]);
  });
});
