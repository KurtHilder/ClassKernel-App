// Marks are kept by question number, so when a test's questions change after
// marking has started, its marks have to move with them.

import { Mark, QuestionMark } from "./types";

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
    if (m.assessmentId !== assessmentId) {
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
