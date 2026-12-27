// The totals of tests marked per question, once a class's files are joined with
// another computer's work. A test's questions, their marks and the totals are in
// three files, which are joined one by one and also arrive one by one: the
// totals often before the marks they were added up from. So a total that isn't
// the sum of the marks here can still be right, and adding those up again would
// bring back the old one. It goes with the marks it was added up from instead.
// The same holds for what a test is out of, in a fourth file, and its questions.

import { getFS } from "./fs";
import type { SyncReport } from "./offline";
import { markKey, markSums, questionCounts, sameCount, sameMark } from "./questionMarks";
import * as repo from "./repo";

/** A file before it was joined: when the two copies parted, on this computer, and in the data folder. */
export interface Versions {
  base: string | null;
  ours: string | null;
  theirs: string | null;
}

/** One version of the three files: each student's total for a test, and what their marks add up to. */
function readTotals([questions, questionMarks, marks]: Array<string | null>) {
  const sums = markSums(repo.parseQuestionMarks(questionMarks, repo.parseAssessmentQuestions(questions)));
  const totals = new Map<string, number | null>();
  for (const m of repo.parseMarks(marks)) if (!totals.has(markKey(m))) totals.set(markKey(m), m.mark);
  const total = (k: string) => totals.get(k) ?? null;
  const sum = (k: string) => sums.get(k)?.counted ?? null;
  return {
    keys: [...sums.keys()],
    total,
    sum,
    /** Whether the total is what these marks add up to, with or without those for a question that was taken out. */
    addedUp: (k: string) => [sum(k), sums.get(k)?.all ?? null].some((n) => sameMark(n, total(k))),
  };
}

/**
 * Put right what joining a class's files one by one leaves out of step.
 * `before` has the files as they were read for the join, by their path in the
 * data folder; one that isn't there hadn't changed. Returns whether it changed
 * a file.
 */
export async function settleTests(dir: string, cls: string, before: Map<string, Versions>, report: SyncReport): Promise<boolean> {
  const counts = await settleCounts(dir, cls, before, report);
  const totals = await settleTotals(dir, cls, before, report);
  return counts || totals;
}

/** The number of questions and the total in assessments.csv, for the tests that have a list of questions. */
async function settleCounts(dir: string, cls: string, before: Map<string, Versions>, report: SyncReport): Promise<boolean> {
  const [QUESTIONS, ASSESSMENTS] = ["assessment_questions.csv", "assessments.csv"].map((name) => `classes/${cls}/${name}`);
  const questions = await getFS().readTextIfExists(`${dir}/${QUESTIONS}`);
  const [joined, theirs] = [questions, before.has(QUESTIONS) ? before.get(QUESTIONS)!.theirs : questions].map((text) =>
    questionCounts(repo.parseAssessmentQuestions(text)),
  );

  // Not a clash of their own: the questions are, and are listed themselves.
  const counted = ["total_marks", "question_count"];
  report.clashes = report.clashes.filter(
    ({ file, clash }) => file !== ASSESSMENTS || !clash.columns?.every((c) => counted.includes(c)) || !joined.has(clash.row?.assessment_id ?? ""),
  );

  const [was, ours] = (["base", "ours"] as const).map((side) => new Map(repo.parseAssessments(before.get(ASSESSMENTS)?.[side] ?? null).map((a) => [a.id, a])));
  const assessments = await repo.loadAssessments(dir, cls);
  const next = assessments.map((a) => {
    const count = joined.get(a.id);
    // Not changed here, for questions as the other computer has them: its file has this right, or will once it arrives.
    const isTheirs = sameCount(ours.get(a.id), was.get(a.id)) && sameCount(count, theirs.get(a.id));
    return !count || isTheirs || sameCount(a, count) ? a : { ...a, ...count };
  });
  if (next.every((a, i) => a === assessments[i])) return false;
  await repo.saveAssessments(dir, cls, next);
  return true;
}

/** The numbers of the questions the marks are for, and the students' totals. */
async function settleTotals(dir: string, cls: string, before: Map<string, Versions>, report: SyncReport): Promise<boolean> {
  const files = ["assessment_questions.csv", "question_marks.csv", "marks.csv"].map((name) => `classes/${cls}/${name}`);
  const [QUESTIONS, QUESTION_MARKS, MARKS] = files;
  const changed = (side: "ours" | "theirs", some = files) =>
    some.map((f) => before.get(f)).some((v) => v !== undefined && v[side] !== null && v[side] !== v.base);
  if (!changed("theirs")) return false;
  // Marks that came before their question, which is here now: a total added up in between left them out.
  const late = new Set((await repo.marksToNumber(dir, cls)).map(markKey));
  // With nothing changed here, what is out of step comes right as the rest arrives.
  if (!changed("ours") && late.size === 0) return false;

  const now = await Promise.all(files.map((f) => getFS().readTextIfExists(`${dir}/${f}`)));
  const at = (side: keyof Versions) => readTotals(files.map((f, i) => (before.has(f) ? before.get(f)![side] : now[i])));
  const [base, ours, theirs, joined] = [at("base"), at("ours"), at("theirs"), readTotals(now)];

  /** Whether a file has something new, here or from the other computer. If not, what's due in it comes with theirs. */
  const isNew = (file: string) => changed("ours", [file]) || changed("theirs", [file]);

  /** Whether a student's total stays as joining marks.csv left it, and isn't added up again. */
  const stays = (k: string) => {
    if (late.has(k)) return false;
    if (!isNew(MARKS)) return true;
    const [changedHere, changedThere] = [ours, theirs].map((side) => !sameMark(side.total(k), base.total(k)));
    // Changed, but not to the sum of the marks with it: typed on its own, or ahead of them.
    if (changedHere) return !ours.addedUp(k);
    if (changedThere) return !theirs.addedUp(k);
    // Not changed, so it can be ahead of its marks still, unless those have come now.
    return sameMark(joined.sum(k), ours.sum(k));
  };
  const keys = new Set([joined, ours, theirs].flatMap((v) => v.keys));
  const addedUp = new Map([...keys].filter((k) => !stays(k)).map((k) => [k, joined.sum(k)]));

  // Two totals that were both added up from marks aren't a clash: the marks are, and are listed themselves.
  report.clashes = report.clashes.filter(({ file, clash }) => {
    if (file !== MARKS || !clash.row || !clash.columns?.includes("mark")) return true;
    const k = `${clash.row.assessment_id}|${clash.row.student_id}`;
    return !(ours.addedUp(k) && theirs.addedUp(k)) && (!addedUp.has(k) || sameMark(addedUp.get(k)!, ours.total(k)));
  });

  // With all the changes from the other computer, its marks have their numbers right already, or will once they arrive.
  const questions = repo.parseAssessmentQuestions(now[0]);
  const renumbered =
    (late.size > 0 || (changed("ours", [QUESTIONS, QUESTION_MARKS]) && isNew(QUESTION_MARKS))) &&
    (await repo.renumberQuestionMarks(dir, cls, repo.parseQuestionMarks(now[1], questions), questions));
  const marks = repo.parseMarks(now[2]);
  const hasRow = new Set(marks.map(markKey));
  const next = marks.flatMap((m) => {
    const total = addedUp.get(markKey(m));
    if (total === undefined || sameMark(total, m.mark)) return [m];
    // The row goes with the last mark, unless it still holds a comment (as in the marking grid).
    return total === null && !m.comment ? [] : [{ ...m, mark: total }];
  });
  for (const [k, total] of addedUp) {
    const [assessmentId, studentId] = k.split("|");
    if (total !== null && !hasRow.has(k)) next.push({ assessmentId, studentId, mark: total, comment: "" });
  }
  const same = next.length === marks.length && next.every((m, i) => m === marks[i]);
  if (!same) await repo.saveMarks(dir, cls, next);
  return renumbered || !same;
}
