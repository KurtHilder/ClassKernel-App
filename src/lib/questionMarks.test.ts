import { describe, expect, it } from "vitest";
import { moveQuestionMarks, onlyQuestion, withQuestionMark } from "./questionMarks";
import { Assessment, AssessmentQuestion, Mark, QuestionMark } from "./types";

/** One student's marks for a test's questions, 1 onwards. */
const paper = (studentId: string, marks: Array<number | null>, assessmentId = "t1"): QuestionMark[] =>
  marks.map((mark, i) => ({ assessmentId, studentId, number: i + 1, mark }));
const total = (studentId: string, mark: number | null, comment = "", assessmentId = "t1"): Mark => ({ assessmentId, studentId, mark, comment });
const marksOf = (qm: QuestionMark[], studentId: string, assessmentId = "t1") =>
  qm.filter((m) => m.assessmentId === assessmentId && m.studentId === studentId).map((m) => [m.number, m.mark]);

describe("withQuestionMark", () => {
  it("sets one mark, in place of the one there was, or takes it out", () => {
    const marks = paper("harry", [4, 3]);
    expect(marksOf(withQuestionMark(marks, "t1", "harry", 1, 2.5), "harry")).toEqual([[2, 3], [1, 2.5]]);
    expect(marksOf(withQuestionMark(marks, "t1", "harry", 1, 0), "harry")).toEqual([[2, 3], [1, 0]]);
    expect(marksOf(withQuestionMark(marks, "t1", "harry", 1, null), "harry")).toEqual([[2, 3]]);
    expect(withQuestionMark(marks, "t1", "amy", 1, 5)).toEqual([...marks, ...paper("amy", [5])]);
  });
});

describe("onlyQuestion", () => {
  const test = (questionCount: number): Assessment => ({ id: "t1", title: "", date: "", totalMarks: 10, category: "Test", questionCount, contentArea: "", kind: "informal", weight: 1 });
  const question = (number: number, assessmentId = "t1"): AssessmentQuestion => ({ assessmentId, number, topic: "", marks: 5, cognitiveLevel: "" });

  it("is the question a test was cut down to, and only then", () => {
    expect(onlyQuestion(test(1), [question(1, "t2"), question(1)])).toEqual(question(1));
    expect(onlyQuestion(test(1), [question(1, "t2")])).toBeNull(); // made with one overall mark: no questions
    expect(onlyQuestion(test(2), [question(1), question(2)])).toBeNull();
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
