import { beforeEach, describe, expect, it } from "vitest";
import { MemFS, setFS } from "../lib/fs";
import * as repo from "../lib/repo";
import { useApp } from "./appStore";

// Each question has an id that never changes, so its marks stay with it when
// two computers' work is joined. A class from before that gets them for all its
// questions at once, in both files, the first time its marks or questions are saved.

const DIR = "/data";
const CLS = "10A";
const file = (name: string) => `${DIR}/classes/${CLS}/${name}.csv`;

let disk: MemFS;
const rows = async (name: string) => (await disk.readText(file(name))).trim().split("\r\n").slice(1);

beforeEach(async () => {
  disk = new MemFS();
  setFS(disk);
  await repo.ensureDataDir(DIR);
  await repo.saveClassInfo(DIR, { name: CLS, year: "10", subject: "", room: "", notes: "", archived: false, color: "" });
  await disk.writeAtomic(
    file("assessment_questions"),
    "assessment_id,q_number,topic,marks,cognitive_level\r\nt1,1,Forces,5,L1\r\nt1,2,Energy,5,L2\r\nt2,1,Waves,5,L1\r\n",
  );
  await disk.writeAtomic(file("question_marks"), "assessment_id,student_id,q_number,mark\r\nt1,harry,1,4\r\nt1,harry,2,3\r\nt2,harry,1,5\r\n");
  useApp.setState({ dataDir: DIR, classes: await repo.listClasses(DIR), currentClass: null, folderStatus: null, toast: null, saveError: null });
  await useApp.getState().openClass(CLS);
});

describe("a class whose questions have no ids yet", () => {
  it("isn't changed by opening it", async () => {
    expect(useApp.getState().assessmentQuestions.map((q) => q.id)).toEqual(["", "", ""]);
    expect(await rows("question_marks")).toEqual(["t1,harry,1,4", "t1,harry,2,3", "t2,harry,1,5"]);
  });

  it("gets them with the first marks saved", async () => {
    const { questionMarks, setQuestionMarks } = useApp.getState();
    await setQuestionMarks(questionMarks.map((m) => (m.assessmentId === "t1" && m.number === 2 ? { ...m, mark: 3.5 } : m)));
    expect(await rows("assessment_questions")).toEqual(["t1,1,Forces,5,L1,1", "t1,2,Energy,5,L2,2", "t2,1,Waves,5,L1,1"]);
    expect(await rows("question_marks")).toEqual(["t1,harry,1,4,1", "t1,harry,2,3.5,2", "t2,harry,1,5,1"]);
    expect(useApp.getState().assessmentQuestions.map((q) => q.id)).toEqual(["1", "2", "1"]);
    // From then on only the marks are written.
    await disk.writeAtomic(file("assessment_questions"), "untouched");
    await useApp.getState().setQuestionMarks([]);
    expect(await disk.readText(file("assessment_questions"))).toBe("untouched");
    expect(await rows("question_marks")).toEqual([]);
  });

  it("gets them with the first change to its questions, and the marks go along", async () => {
    const { assessmentQuestions, questionMarks, setAssessmentQuestions } = useApp.getState();
    // Question 1 of t1 taken out: the second one is number 1 now, and keeps its id.
    const left = [{ ...assessmentQuestions[1], id: "2", number: 1 }, assessmentQuestions[2]];
    await setAssessmentQuestions(left, questionMarks.filter((_, i) => i !== 0).map((m) => ({ ...m, number: 1 })));
    expect(await rows("assessment_questions")).toEqual(["t1,1,Energy,5,L2,2", "t2,1,Waves,5,L1,1"]);
    expect(await rows("question_marks")).toEqual(["t1,harry,1,3,2", "t2,harry,1,5,1"]);
    expect(useApp.getState().saveError).toBeNull();
  });
});
