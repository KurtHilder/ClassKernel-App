// What was changed on both computers, as the list after a join shows it. The
// files go by ids ("a-9z2zkw04, s-moyygg2u"); a teacher knows the student's
// name, the test's title and the question's number.

import { CsvRecord, parseCsv } from "./csv";
import { getFS } from "./fs";
import { inWords } from "./merge";
import type { SyncReport } from "./offline";
import * as repo from "./repo";
import type { Versions } from "./totals";

/** The columns that say which row it is, in the order to say them, where that isn't simply its key. */
const ABOUT: Record<string, string[]> = {
  "assessment_questions.csv": ["assessment_id", "q_number"],
  "attendance.csv": ["student_id", "date"],
  "behaviour.csv": ["student_id", "timestamp", "code"],
  "lessons.csv": ["student_id", "timestamp"],
  "marks.csv": ["student_id", "assessment_id"],
  "notes.csv": ["student_id", "timestamp"],
  "question_marks.csv": ["student_id", "assessment_id", "q_number"],
  "school_calendar.csv": ["kind", "name", "from"],
};

function aboutColumns(file: string): string[] {
  const rule = repo.mergeRuleFor(file);
  const key = rule.kind === "keyed" ? rule.key : rule.kind === "grouped" ? rule.group : [];
  return ABOUT[file.slice(file.lastIndexOf("/") + 1)] ?? key;
}

const folderOf = (file: string) => file.slice(0, file.lastIndexOf("/") + 1);

/**
 * Say in words what each clash is about. `before` has the files as they were
 * read for the join. An id with no name in them stays as it is.
 */
export async function nameClashes(dir: string, before: Map<string, Versions>, report: SyncReport): Promise<void> {
  /** A file as it is now. One that can't be read just now is only names less. */
  const read = (rel: string) => getFS().readTextIfExists(`${dir}/${rel}`).catch(() => null);
  /** Names by id: also of a student or test that was taken out since the two copies parted. */
  const names = async (rel: string, id: string, name: (row: CsvRecord) => string) => {
    const rows = [before.get(rel)?.base, await read(rel)].flatMap((text) => parseCsv(text ?? ""));
    return new Map(rows.map((row) => [row[id], name(row)]));
  };

  const clashes = report.clashes.filter(({ clash }) => clash.row);
  for (const folder of new Set(clashes.map(({ file }) => folderOf(file)))) {
    const [students, tests, behaviours, questions] = await Promise.all([
      names(`${folder}students.csv`, "id", (r) => `${r.first_name ?? ""} ${r.last_name ?? ""}`.trim()),
      names(`${folder}assessments.csv`, "assessment_id", (r) => r.title),
      names("behaviours.csv", "code", (r) => r.label),
      read(`${folder}assessment_questions.csv`).then(repo.parseAssessmentQuestions),
    ]);
    const numberIn = repo.questionNumbers(questions);
    /** By its number in the test now, which the row may have been saved before. */
    const question = (row: CsvRecord) => {
      const inTest = questions.filter((q) => q.assessmentId === row.assessment_id);
      const number = numberIn(row);
      if (inTest.some((q) => q.number === number)) return `question ${number}`;
      return `question ${row.q_number}${inTest.length > 0 ? " (taken out)" : ""}`;
    };
    const say: Record<string, (row: CsvRecord) => string | undefined> = {
      id: (row) => students.get(row.id),
      student_id: (row) => students.get(row.student_id),
      assessment_id: (row) => tests.get(row.assessment_id),
      code: (row) => behaviours.get(row.code),
      q_number: question,
      day: (row) => `Day ${row.day}`,
    };
    for (const { file, clash } of clashes.filter((c) => folderOf(c.file) === folder)) {
      const row = clash.row!;
      // A clash about a test's questions as a whole names none of them.
      const about = aboutColumns(file).filter((c) => row[c] !== undefined);
      const words = about.map((c) => say[c]?.(row) || inWords(row[c] ?? "")).filter(Boolean);
      clash.what = words.join(", ") + (clash.columns ? ` (${clash.columns.map((c) => c.replace(/_/g, " ")).join(", ")})` : "");
      clash.student = about.some((c) => (c === "id" || c === "student_id") && row[c] !== "");
    }
  }
}
