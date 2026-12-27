import { beforeEach, expect, it } from "vitest";
import { MemFS, setFS } from "../lib/fs";
import * as repo from "../lib/repo";
import { useApp } from "./appStore";

// marks.csv can come from another computer before or after the question marks
// its totals were added up from. The app shows them added up all the same.

const DIR = "/data";
const CLS = "10A";
const MARKS = `${DIR}/classes/${CLS}/marks.csv`;
const oldTotals = "assessment_id,student_id,mark,comment\r\nt1,harry,7,Late\r\nt1,amy,2,\r\n";
let disk: MemFS;

beforeEach(async () => {
  disk = new MemFS();
  setFS(disk);
  await repo.ensureDataDir(DIR);
  await repo.saveClassInfo(DIR, { name: CLS, year: "10", subject: "", room: "", notes: "", archived: false, color: "" });
  const questions = ["1", "2"].map((id, i) => ({ assessmentId: "t1", id, number: i + 1, topic: "", marks: 5, cognitiveLevel: "" }));
  await repo.saveAssessments(DIR, CLS, [{ id: "t1", title: "Test", date: "2026-03-02", totalMarks: 10, category: "Test", questionCount: 2, contentArea: "", kind: "informal", weight: 1 }]);
  await repo.saveAssessmentQuestions(DIR, CLS, questions);
  await repo.saveQuestionMarks(DIR, CLS, [4, 5].map((mark, i) => ({ assessmentId: "t1", studentId: "harry", number: i + 1, mark })), questions);
  await disk.writeAtomic(MARKS, oldTotals);
  useApp.setState({ dataDir: DIR, classes: await repo.listClasses(DIR), currentClass: null, folderStatus: null, toast: null, saveError: null });
  await useApp.getState().openClass(CLS);
});

it("shows a class's totals added up, and saves them so with the next mark or comment", async () => {
  const { marks, setMarks } = useApp.getState();
  expect(marks.map((m) => [m.studentId, m.mark, m.comment])).toEqual([["harry", 9, "Late"], ["amy", 2, ""]]);
  // Opening the class is no reason to write to its files.
  expect(await disk.readText(MARKS)).toBe(oldTotals);
  await setMarks(marks.map((m) => (m.studentId === "amy" ? { ...m, comment: "Absent" } : m)));
  expect(await disk.readText(MARKS)).toBe("assessment_id,student_id,mark,comment\r\nt1,harry,9,Late\r\nt1,amy,2,Absent\r\n");
});
