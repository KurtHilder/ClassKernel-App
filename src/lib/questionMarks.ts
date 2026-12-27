// While the app runs, marks are kept by question number, so when a test's
// questions change after marking has started, its marks have to move with them.
// In the files each mark also has its question's id, which never changes: that
// is what keeps it with its question when two computers' work is joined.

import { Assessment, AssessmentQuestion, Mark, QuestionMark } from "./types";

/**
 * The questions with an id each. One without (saved before questions had ids,
 * or added to the file by hand) gets its number, so every computer gives it the
 * same id, with a "+" if another question in the test has that id already.
 */
export function withQuestionIds(questions: AssessmentQuestion[]): AssessmentQuestion[] {
  const taken = new Set(questions.filter((q) => q.id).map((q) => `${q.assessmentId}|${q.id}`));
  return questions.map((q) => {
    if (q.id) return q;
    let id = String(q.number);
    while (taken.has(`${q.assessmentId}|${id}`)) id += "+";
    taken.add(`${q.assessmentId}|${id}`);
    return { ...q, id };
  });
}

/** A student's total for a test marked per question, or null with no marks: the sum of their marks for its questions. */
export function questionTotal(questionMarks: QuestionMark[], assessmentId: string, studentId: string): number | null {
  const mine = questionMarks.filter((m) => m.assessmentId === assessmentId && m.studentId === studentId && m.number !== null && m.mark !== null);
  return mine.length === 0 ? null : mine.reduce((sum, m) => sum + (m.mark as number), 0);
}

/** The question marks with one student's mark for a question set, or taken out (null). */
export function withQuestionMark(questionMarks: QuestionMark[], assessmentId: string, studentId: string, number: number, mark: number | null): QuestionMark[] {
  const rest = questionMarks.filter((m) => !(m.assessmentId === assessmentId && m.studentId === studentId && m.number === number));
  return mark === null ? rest : [...rest, { assessmentId, studentId, number, mark }];
}

/**
 * The question left in a test that was cut down to one, else null. Such a test
 * is marked with one overall mark, so that is its question's mark as well:
 * whatever sets the one sets the other.
 */
export function onlyQuestion(a: Assessment, questions: AssessmentQuestion[]): AssessmentQuestion | null {
  const mine = questions.filter((q) => q.assessmentId === a.id);
  return a.questionCount <= 1 && mine.length === 1 ? mine[0] : null;
}

/** The same mark, or none in both: adding them up can leave a tiny difference. */
export const sameMark = (a: number | null, b: number | null) => (a === null || b === null ? a === b : Math.abs(a - b) < 1e-9);

/**
 * The question marks of a test cut down to one question, for when it gets more:
 * an overall mark typed since the others went is that question's mark. Older
 * versions set only the overall one, and left the marks of the questions they
 * took out behind: a student marked since has just the mark typed. One whose
 * overall mark is still what all their question marks add up to wasn't, and
 * keeps them for when those questions are put back. Nor was one with more than
 * the question is out of: that is a total from before the others went.
 */
export function withOverallMarks(a: Assessment, questions: AssessmentQuestion[], questionMarks: QuestionMark[], marks: Mark[]): QuestionMark[] {
  const question = onlyQuestion(a, questions);
  if (!question) return questionMarks;
  const overall = new Map<string, number | null>();
  for (const m of marks) if (m.assessmentId === a.id && !overall.has(m.studentId)) overall.set(m.studentId, m.mark);
  const typed = [...overall].filter(([studentId, mark]) => (mark ?? 0) <= question.marks && !sameMark(questionTotal(questionMarks, a.id, studentId), mark));
  if (typed.length === 0) return questionMarks;
  const students = new Set(typed.map(([studentId]) => studentId));
  return [
    ...questionMarks.filter((m) => m.assessmentId !== a.id || m.number === null || !students.has(m.studentId)),
    ...typed.flatMap(([studentId, mark]) => (mark === null ? [] : [{ assessmentId: a.id, studentId, number: question.number, mark }])),
  ];
}

/**
 * A test's marks after some of its questions were taken out. `moved` gives, for
 * each question there was, its number now (null for one taken out). Each mark
 * goes with its question, a question taken out takes its marks with it, and the
 * students' totals are added up again (their comments stay).
 *
 * When every question kept its number nothing changes, whatever was added after
 * them or edited in them.
 */
export function moveQuestionMarks(
  assessmentId: string,
  moved: Map<number, number | null>,
  questionMarks: QuestionMark[],
  marks: Mark[],
): { questionMarks: QuestionMark[]; marks: Mark[] } {
  if ([...moved].every(([was, now]) => was === now)) return { questionMarks, marks };

  // The totals of the students marked question by question; null for one with no marks left.
  const totals = new Map<string, number | null>();
  const nextQM: QuestionMark[] = [];
  for (const m of questionMarks) {
    if (m.assessmentId !== assessmentId || m.number === null) {
      nextQM.push(m);
      continue;
    }
    const total = totals.get(m.studentId) ?? null;
    const number = moved.get(m.number) ?? null;
    if (number !== null) nextQM.push({ ...m, number });
    totals.set(m.studentId, number === null || m.mark === null ? total : (total ?? 0) + m.mark);
  }

  const nextMarks = marks.flatMap((m) => {
    if (m.assessmentId !== assessmentId || !totals.has(m.studentId)) return [m];
    const mark = totals.get(m.studentId) ?? null;
    // No marks left: the row goes, unless it still holds a comment (as in the marking grid).
    return mark === null && !m.comment ? [] : [{ ...m, mark }];
  });
  return { questionMarks: nextQM, marks: nextMarks };
}
