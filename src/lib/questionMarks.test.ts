import { describe, expect, it } from "vitest";
import {
  joinWithPage,
  moveQuestionMarks,
  onlyQuestion,
  questionTotal,
  withOverallMarks,
  withQuestionCounts,
  withQuestionIds,
  withQuestionMark,
  withQuestionTotals,
} from "./questionMarks";
import { Assessment, AssessmentQuestion, Mark, QuestionMark } from "./types";

/** One student's marks for a test's questions, 1 onwards. */
const paper = (studentId: string, marks: Array<number | null>, assessmentId = "t1"): QuestionMark[] =>
  marks.map((mark, i) => ({ assessmentId, studentId, number: i + 1, mark }));
const total = (studentId: string, mark: number | null, comment = "", assessmentId = "t1"): Mark => ({ assessmentId, studentId, mark, comment });
const marksOf = (qm: QuestionMark[], studentId: string, assessmentId = "t1") =>
  qm.filter((m) => m.assessmentId === assessmentId && m.studentId === studentId).map((m) => [m.number, m.mark]);

const question = (number: number, assessmentId = "t1", id = ""): AssessmentQuestion => ({ assessmentId, id, number, topic: "", marks: 5, cognitiveLevel: "" });

describe("withQuestionIds", () => {
  const ids = (questions: AssessmentQuestion[]) => withQuestionIds(questions).map((q) => `${q.assessmentId}:${q.id}@${q.number}`);

  it("gives each question without an id its number, so every computer gives it the same one", () => {
    expect(ids([question(1), question(2), question(1, "t2")])).toEqual(["t1:1@1", "t1:2@2", "t2:1@1"]);
  });

  it("never changes an id, nor gives out one the test has already", () => {
    expect(ids([question(1, "t1", "1"), question(2, "t1", "3"), question(3), question(4, "t1", "q-x")])).toEqual(["t1:1@1", "t1:3@2", "t1:3+@3", "t1:q-x@4"]);
    expect(ids([question(3), question(3)])).toEqual(["t1:3@3", "t1:3+@3"]);
  });
});

describe("questionTotal", () => {
  it("adds up a student's marks for the test's questions", () => {
    const elsewhere: QuestionMark = { assessmentId: "t1", studentId: "harry", number: null, mark: 9, questionId: "2" };
    const marks = [...paper("harry", [4, null, 2.5]), elsewhere, ...paper("amy", [5]), ...paper("harry", [1], "t2")];
    expect(questionTotal(marks, "t1", "harry")).toBe(6.5);
    expect(questionTotal([...paper("harry", [0, null])], "t1", "harry")).toBe(0);
    expect(questionTotal([...paper("harry", [null]), elsewhere], "t1", "harry")).toBeNull();
  });
});

describe("withQuestionMark", () => {
  it("sets one mark, in place of the one there was, or takes it out", () => {
    const marks = paper("harry", [4, 3]);
    expect(marksOf(withQuestionMark(marks, "t1", "harry", 1, 2.5), "harry")).toEqual([[2, 3], [1, 2.5]]);
    expect(marksOf(withQuestionMark(marks, "t1", "harry", 1, 0), "harry")).toEqual([[2, 3], [1, 0]]);
    expect(marksOf(withQuestionMark(marks, "t1", "harry", 1, null), "harry")).toEqual([[2, 3]]);
    expect(withQuestionMark(marks, "t1", "amy", 1, 5)).toEqual([...marks, ...paper("amy", [5])]);
  });
});

const test = (questionCount: number): Assessment => ({ id: "t1", title: "", date: "", totalMarks: 10, category: "Test", questionCount, contentArea: "", kind: "informal", weight: 1 });

describe("onlyQuestion", () => {
  it("is the question a test was cut down to, and only then", () => {
    expect(onlyQuestion(test(1), [question(1, "t2"), question(1)])).toEqual(question(1));
    expect(onlyQuestion(test(1), [question(1, "t2")])).toBeNull(); // made with one overall mark: no questions
    expect(onlyQuestion(test(2), [question(1), question(2)])).toBeNull();
  });
});

describe("withQuestionCounts", () => {
  const outOf = (marks: number, q: AssessmentQuestion) => ({ ...q, marks });
  const counts = (tests: Assessment[], questions: AssessmentQuestion[]) => withQuestionCounts(tests, questions).map((t) => [t.questionCount, t.totalMarks]);

  it("goes by a test's list of questions, whatever the file says", () => {
    const other = { ...test(2), id: "t2" };
    expect(counts([test(5), other], [question(1), outOf(2.5, question(2)), question(1, "t2")])).toEqual([[2, 7.5], [1, 5]]);
    // Also if just one of the two differs: in the file it's two questions, out of 10.
    expect(counts([test(2)], [question(1), outOf(8, question(2))])).toEqual([[2, 13]]);
    expect(counts([test(2)], [outOf(10, question(1))])).toEqual([[1, 10]]);
  });

  it("leaves a test without a list as it is: one mark per student, or its questions still to be set up", () => {
    const [one, setUp] = [test(1), { ...test(6), totalMarks: 0 }];
    expect(withQuestionCounts([one, setUp], [question(1, "t2")])).toEqual([one, setUp]);
  });
});

describe("joinWithPage", () => {
  /** Questions, "id topic marks" each. */
  const list = (...questions: string[]) => questions.map((q) => q.split(" ")).map(([id, topic, marks]) => ({ id, topic, marks }));
  const was = list("1 Forces 5", "2 Energy 5", "3 Waves 5");

  it("shows what changed on another computer, and keeps what was changed on the page", () => {
    const page = list("1 Work 5", "2 Energy 5", "3 Waves 8", "q-a Light 5");
    const now = list("1 Forces 6", "3 Sound 5", "q-b Circuits 5");
    expect(joinWithPage(was, page, now)).toEqual(list("1 Work 6", "3 Sound 8", "q-b Circuits 5", "q-a Light 5"));
  });

  it("keeps the page's for a value that both changed, and leaves out a question taken out on the page", () => {
    expect(joinWithPage(was, list("1 Work 5", "3 Waves 5"), list("1 Momentum 5", "2 Heat 8", "3 Waves 5"))).toEqual(list("1 Work 5", "3 Waves 5"));
  });

  it("leaves the page alone if nothing came in, for a test set up on both, and if no question would be left", () => {
    const page = list("1 Work 5", "2 Energy ");
    expect(joinWithPage(was.slice(0, 2), page, was.slice(0, 2))).toEqual(page);
    expect(joinWithPage([], page, was)).toEqual(page);
    expect(joinWithPage(was, list("1 Forces 5"), list("2 Energy 5"))).toEqual(list("1 Forces 5"));
  });
});

describe("withQuestionTotals", () => {
  /** A mark for a question that was taken out on another computer. */
  const takenOut = (studentId: string, mark: number): QuestionMark => ({ assessmentId: "t1", studentId, number: null, mark, questionId: "q-x" });

  it("adds up the marks of a test marked per question, whatever the file says", () => {
    const qm = [...paper("harry", [4, 5]), ...paper("amy", [null, 2.5]), ...paper("ben", [0, null]), takenOut("ben", 3)];
    const next = withQuestionTotals([test(2)], qm, [total("harry", 7, "Late"), total("ben", null, "Absent")]);
    expect(next).toEqual([total("harry", 9, "Late"), total("ben", 0, "Absent"), total("amy", 2.5)]);
  });

  it("changes nothing if they are right already", () => {
    const marks = [total("harry", 3.3000000000000003), total("amy", null, "Absent"), total("ben", 6, "", "t2")];
    expect(withQuestionTotals([test(3)], [...paper("harry", [1.1, 2.2]), ...paper("amy", [null, null])], marks)).toBe(marks);
  });

  it("leaves a student without question marks the total they have", () => {
    const marks = [total("harry", 7)];
    expect(withQuestionTotals([test(2)], paper("amy", [null, null]), marks)).toBe(marks);
    expect(withQuestionTotals([test(2)], [takenOut("harry", 3)], marks)).toBe(marks);
  });

  it("leaves one mark per student as it was typed", () => {
    const marks = [total("harry", 5), total("amy", 2)];
    expect(withQuestionTotals([test(1)], [...paper("harry", [3]), ...paper("amy", [2]), ...paper("ben", [1])], marks)).toBe(marks);
  });

  it("doesn't count a question that was taken out on another computer, in any test", () => {
    const [harry, amy] = [[...paper("harry", [4]), takenOut("harry", 3)], [takenOut("amy", 2)]];
    for (const count of [1, 2]) {
      expect(withQuestionTotals([test(count)], [...harry, ...amy], [total("harry", 7), total("amy", 2, "Late")])).toEqual([total("harry", 4), total("amy", null, "Late")]);
    }
  });
});

describe("withOverallMarks", () => {
  const q1 = [question(1)];

  it("gives the question the marks an older version typed as overall marks only", () => {
    const qm = [...paper("harry", [3]), ...paper("ben", [2]), ...paper("harry", [1], "t2")];
    // Harry's was typed again, Amy's for the first time, Ben's was cleared.
    const next = withOverallMarks(test(1), q1, qm, [total("harry", 5), total("amy", 4.5), total("ben", null), total("harry", 9, "", "t2")]);
    expect(marksOf(next, "harry")).toEqual([[1, 5]]);
    expect(marksOf(next, "amy")).toEqual([[1, 4.5]]);
    expect(marksOf(next, "ben")).toEqual([]);
    expect(marksOf(next, "harry", "t2")).toEqual([[1, 1]]);
  });

  it("changes nothing when the marks are the same already, or for any other test", () => {
    const qm = paper("harry", [5]);
    expect(withOverallMarks(test(1), q1, qm, [total("harry", 5)])).toBe(qm);
    expect(withOverallMarks(test(1), q1, qm, [])).toBe(qm); // no overall mark yet
    expect(withOverallMarks(test(2), [question(1), question(2)], qm, [total("harry", 9)])).toBe(qm);
    expect(withOverallMarks(test(1), [], [], [total("harry", 9)])).toEqual([]); // made with one overall mark
  });

  it("keeps the marks an older version left behind for the questions it took out, unless the student was marked since", () => {
    const qm = [...paper("harry", [4, 4, 2.5]), ...paper("amy", [null, 1.1, 2.2]), ...paper("ben", [4, 4, 2.5])];
    // Harry and Amy still have the totals from before; Ben got another mark.
    const next = withOverallMarks(test(1), q1, qm, [total("harry", 10.5), total("amy", 3.3), total("ben", 5)]);
    expect(marksOf(next, "harry")).toEqual([[1, 4], [2, 4], [3, 2.5]]);
    expect(marksOf(next, "amy")).toEqual([[1, null], [2, 1.1], [3, 2.2]]);
    expect(marksOf(next, "ben")).toEqual([[1, 5]]);
  });

  it("doesn't take a total from before the others went for a mark for the one that's left", () => {
    // Out of 5: Harry's old total can't be for this question.
    const qm = paper("harry", [4]);
    expect(withOverallMarks(test(1), q1, qm, [total("harry", 9)])).toBe(qm);
    expect(marksOf(withOverallMarks(test(1), q1, qm, [total("harry", 5)]), "harry")).toEqual([[1, 5]]);
  });

  it("leaves a mark whose question isn't in the test here where it is", () => {
    const elsewhere: QuestionMark = { assessmentId: "t1", studentId: "harry", number: null, mark: 3, questionId: "q-x" };
    expect(withOverallMarks(test(1), q1, [...paper("harry", [4]), elsewhere], [total("harry", 5)])).toEqual([elsewhere, ...paper("harry", [5])]);
  });

  it("goes by a student's first overall mark if the file has two, as the marking screens do", () => {
    expect(marksOf(withOverallMarks(test(1), q1, [], [total("harry", 5), total("harry", 2)]), "harry")).toEqual([[1, 5]]);
  });
});

/** Six questions with question 2 taken out: 3 to 6 become 2 to 5. */
const withoutQ2 = new Map<number, number | null>([[1, 1], [2, null], [3, 2], [4, 3], [5, 4], [6, 5]]);

describe("moveQuestionMarks", () => {
  it("moves each mark with its question, and adds the total up again", () => {
    const next = moveQuestionMarks("t1", withoutQ2, paper("harry", [4, 4, 4, 6, 2, 5]), [total("harry", 25)]);
    expect(marksOf(next.questionMarks, "harry")).toEqual([[1, 4], [2, 4], [3, 6], [4, 2], [5, 5]]);
    expect(next.marks).toEqual([total("harry", 21)]);
  });

  it("changes nothing when every question kept its number", () => {
    const qm = paper("harry", [4, 4]);
    const marks = [total("harry", 8)];
    // Topics or marks edited, or a question added after them.
    const next = moveQuestionMarks("t1", new Map([[1, 1], [2, 2]]), qm, marks);
    expect(next.questionMarks).toBe(qm);
    expect(next.marks).toBe(marks);
  });

  it("takes out the last question's marks as well", () => {
    const next = moveQuestionMarks("t1", new Map([[1, 1], [2, 2], [3, null]]), paper("harry", [4, 3, 2.5]), [total("harry", 9.5)]);
    expect(marksOf(next.questionMarks, "harry")).toEqual([[1, 4], [2, 3]]);
    expect(next.marks).toEqual([total("harry", 7)]);
  });

  it("leaves other tests, and students marked with one overall mark, as they are", () => {
    const other = paper("harry", [1, 2, 3], "t2");
    const marks = [total("harry", 6, "", "t2"), total("harry", 25), total("amy", 30)];
    const next = moveQuestionMarks("t1", withoutQ2, [...other, ...paper("harry", [4, 4, 4, 6, 2, 5])], marks);
    expect(marksOf(next.questionMarks, "harry", "t2")).toEqual([[1, 1], [2, 2], [3, 3]]);
    expect(next.marks).toEqual([total("harry", 6, "", "t2"), total("harry", 21), total("amy", 30)]);
  });

  it("keeps a mark whose question isn't in the test here, and leaves it out of the total", () => {
    const elsewhere: QuestionMark = { assessmentId: "t1", studentId: "harry", number: null, mark: 3, questionId: "q-x" };
    const next = moveQuestionMarks("t1", withoutQ2, [...paper("harry", [4, 4, 4]), elsewhere], [total("harry", 12)]);
    expect(next.questionMarks).toEqual([...paper("harry", [4, 4]), elsewhere]);
    expect(next.marks).toEqual([total("harry", 8)]);
  });

  it("drops the total of a student with no marks left, but keeps a comment", () => {
    const qm = [...paper("amy", [null, 3]), ...paper("ben", [null, 2])];
    const next = moveQuestionMarks("t1", new Map([[1, 1], [2, null]]), qm, [total("amy", 3), total("ben", 2, "see me")]);
    expect(next.marks).toEqual([total("ben", null, "see me")]);
  });

  it("keeps a nought: it is a mark", () => {
    const next = moveQuestionMarks("t1", new Map([[1, null], [2, 1]]), paper("amy", [3, 0]), [total("amy", 3)]);
    expect(marksOf(next.questionMarks, "amy")).toEqual([[1, 0]]);
    expect(next.marks).toEqual([total("amy", 0)]);
  });
});
