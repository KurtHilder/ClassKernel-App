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

/** What a test's questions come to: how many there are, and the marks they are out of together. */
export type QuestionCount = Pick<Assessment, "questionCount" | "totalMarks">;

/** That of each test with a list of questions, by its id. */
export function questionCounts(questions: AssessmentQuestion[]): Map<string, QuestionCount> {
  const counts = new Map<string, QuestionCount>();
  for (const { assessmentId, marks } of questions) {
    const { questionCount, totalMarks } = counts.get(assessmentId) ?? { questionCount: 0, totalMarks: 0 };
    counts.set(assessmentId, { questionCount: questionCount + 1, totalMarks: totalMarks + marks });
  }
  return counts;
}

export const sameCount = (a: QuestionCount | undefined, b: QuestionCount | undefined) =>
  a?.questionCount === b?.questionCount && sameMark(a?.totalMarks ?? null, b?.totalMarks ?? null);

/**
 * The tests, each with the number of questions and the total that its list of
 * questions comes to. assessments.csv has them too, but comes from another
 * computer as a file of its own, sooner or later than the questions, and on
 * screen the two must agree. A test without a list keeps what's there: it has
 * one mark per student, or its questions are still to be set up.
 */
export function withQuestionCounts(assessments: Assessment[], questions: AssessmentQuestion[]): Assessment[] {
  const counts = questionCounts(questions);
  return assessments.map((a) => (!counts.has(a.id) || sameCount(a, counts.get(a.id)) ? a : { ...a, ...counts.get(a.id) }));
}

/**
 * A test's questions as they are on its questions page, with what came in from
 * another computer while the page was open (`was` until then, `now`). They are
 * joined question by question, as the files are (merge.ts), and what was
 * changed on the page stands.
 */
export function joinWithPage<Q extends { id: string }>(was: Q[], page: Q[], now: Q[]): Q[] {
  // A new test, set up on both at once: this one's, as a whole.
  if (was.length === 0) return page;
  const [before, here] = [was, page].map((questions) => new Map(questions.map((q) => [q.id, q])));
  const joined = now.flatMap((q) => {
    const [b, p] = [before.get(q.id), here.get(q.id)];
    if (!b) return [q];
    if (!p) return []; // taken out on the page
    const changed = (Object.keys(p) as Array<keyof Q>).filter((k) => p[k] !== b[k]);
    return [{ ...q, ...Object.fromEntries(changed.map((k) => [k, p[k]])) }];
  });
  const questions = [...joined, ...page.filter((q) => !before.has(q.id))];
  return questions.length > 0 ? questions : page;
}

/** What a student's question marks for a test add up to. */
export interface MarkSum {
  assessmentId: string;
  studentId: string;
  /** Those for the questions in the test, which is their total. Null for none. */
  counted: number | null;
  /** With those for a question that was taken out on another computer. */
  all: number;
}

export const markKey = (m: { assessmentId: string; studentId: string }) => `${m.assessmentId}|${m.studentId}`;

/** Every student's question marks added up, by test and student (markKey). */
export function markSums(questionMarks: QuestionMark[]): Map<string, MarkSum> {
  const sums = new Map<string, MarkSum>();
  for (const { assessmentId, studentId, number, mark } of questionMarks) {
    if (mark === null) continue;
    const k = markKey({ assessmentId, studentId });
    const { counted, all } = sums.get(k) ?? { counted: null, all: 0 };
    sums.set(k, { assessmentId, studentId, counted: number === null ? counted : (counted ?? 0) + mark, all: all + mark });
  }
  return sums;
}

/**
 * The marks, with the totals of tests marked per question as their question
 * marks add up. marks.csv has them too, but comes from another computer as a
 * file of its own, sooner or later than the question marks, and on screen the
 * two must agree. A student without question marks keeps the total that's there.
 * So does one in a test with one mark each, unless it still counts a question
 * that was taken out on another computer.
 */
export function withQuestionTotals(assessments: Assessment[], questionMarks: QuestionMark[], marks: Mark[]): Mark[] {
  const perQuestion = new Set(assessments.filter((a) => a.questionCount > 1).map((a) => a.id));
  const sums = markSums(questionMarks);
  const next = marks.map((m) => {
    const sum = sums.get(markKey(m));
    if (!sum) return m;
    sums.delete(markKey(m));
    const addedUp = (perQuestion.has(m.assessmentId) && sum.counted !== null) || sameMark(m.mark, sum.all);
    return !addedUp || sameMark(m.mark, sum.counted) ? m : { ...m, mark: sum.counted };
  });
  const missing = [...sums.values()].filter((sum) => perQuestion.has(sum.assessmentId) && sum.counted !== null);
  if (missing.length === 0 && next.every((m, i) => m === marks[i])) return marks;
  return [...next, ...missing.map(({ assessmentId, studentId, counted }) => ({ assessmentId, studentId, mark: counted, comment: "" }))];
}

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
