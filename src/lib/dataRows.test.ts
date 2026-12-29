import { beforeEach, describe, expect, it } from "vitest";
import { num, numOrNull, parseCsv } from "./csv";
import { readRows, unreadableIn } from "./dataRows";
import { MemFS, setFS } from "./fs";
import { mergeFile } from "./merge";
import * as repo from "./repo";

// Data files that were corrected in Excel. With South African settings it
// saves decimal commas, slashed dates and semicolons between the columns.

const DIR = "/data";
const lines = (...rows: string[]) => rows.join("\r\n") + "\r\n";
let disk: MemFS;
beforeEach(() => setFS((disk = new MemFS())));
const put = (name: string, ...rows: string[]) => disk.writeAtomic(`${DIR}/classes/10A/${name}`, lines(...rows));

describe("numbers", () => {
  it.each([
    ["12.5", 12.5],
    ["12,5", 12.5],
    [" 7,5 ", 7.5],
    ["-0,5", -0.5],
    [",5", 0.5],
    ["1 250,5", 1250.5],
    ["1\u00a0250", 1250],
    ["0", 0],
    ["1e3", 1000],
  ])("reads %j", (text, n) => expect(numOrNull(text)).toBe(n));

  it.each(["", " ", "abs", "12,5,1", "1,250.5", "12;5", ",", "1 25", "Infinity"])("doesn't guess at %j", (text) => {
    expect(numOrNull(text)).toBeNull();
    expect(num(text, 7)).toBe(7);
  });
});

describe("columns", () => {
  it("can have semicolons between them, with decimal commas in the values", () => {
    expect(parseCsv(lines("assessment_id;student_id;mark;comment", "t1;s1;12,5;Good, but slow", 't1;s2;7,5;"One; two"'))).toEqual([
      { assessment_id: "t1", student_id: "s1", mark: "12,5", comment: "Good, but slow" },
      { assessment_id: "t1", student_id: "s2", mark: "7,5", comment: "One; two" },
    ]);
  });
  it("are found by the names, not by what's in the rows", () => {
    expect(parseCsv(lines("id,flags", "s1,SEN;Medical;EAL", "s2,SEN;Medical;EAL"))[0]).toEqual({ id: "s1", flags: "SEN;Medical;EAL" });
    expect(parseCsv(lines("name", "Work; ethic"))).toEqual([{ name: "Work; ethic" }]);
  });
});

describe("a class corrected in Excel", () => {
  it("keeps its marks, totals and weights", async () => {
    await put("assessments.csv", "assessment_id;title;date;total_marks;question_count;kind;weight", "t1;Test 1;2026/03/02;37,5;1;Exam;0,5");
    await put("marks.csv", "assessment_id;student_id;mark;comment", "t1;s1;12,5;", "t1;s2;;");
    expect((await repo.loadAssessments(DIR, "10A"))[0]).toMatchObject({ date: "2026-03-02", totalMarks: 37.5, kind: "exam", weight: 0.5 });
    expect((await repo.loadMarks(DIR, "10A")).map((m) => m.mark)).toEqual([12.5, null]);
  });

  it("keeps its register, in any capitals or words", async () => {
    await put("attendance.csv", "date;student_id;status;note", "2026/03/02;s1;a;", "2026/3/2;s2;Absent;", "2026-03-02;s3;A ;", "2026/03/02;s4;l;", "2026/03/02;s5;P;");
    const register = await repo.loadAttendance(DIR, "10A");
    expect(register.map((r) => r.status).join("")).toBe("AAALP");
    expect(new Set(register.map((r) => r.date))).toEqual(new Set(["2026-03-02"]));
  });

  it("doesn't count a student as present for a status that can't be read", async () => {
    await put("attendance.csv", "date,student_id,status,note", "2026-03-02,s1,sick,", "2026-03-02,s2,P,");
    expect((await repo.loadAttendance(DIR, "10A")).map((r) => r.studentId)).toEqual(["s2"]);
  });

  it("keeps its switches", async () => {
    await disk.writeAtomic(`${DIR}/settings.csv`, lines("key,value", "privacy_mode,FALSE", "seat_points,TRUE", "ui_scale,\"1,25\""));
    expect(await repo.loadUserPrefs(DIR)).toMatchObject({ privacyMode: false, showSeatPoints: true, uiScale: 1.25 });
  });
});

describe("joining a file that Excel saved", () => {
  const rel = "classes/10A/attendance.csv";
  const base = lines("date,student_id,status,note", "2026-03-02,s1,P,", "2026-03-02,s2,P,");

  it("sees only what was corrected", () => {
    const ours = lines("date,student_id,status,note", "2026-03-02,s1,L,", "2026-03-02,s2,P,");
    const excel = lines("date;student_id;status;note", "2026/03/02;s1;P;", "2026/03/02;s2;a;");
    const joined = mergeFile(rel, base, ours, excel);
    expect(joined).toMatchObject({ status: "merged", clashes: [] });
    expect(readRows(rel, (joined as { text: string }).text).map((r) => `${r.date} ${r.student_id} ${r.status}`)).toEqual(["2026-03-02 s1 L", "2026-03-02 s2 A"]);
  });

  it("doesn't take a decimal comma for another mark", () => {
    const marks = (mark: string, sep = ",") => lines(["assessment_id", "student_id", "mark", "comment"].join(sep), ["t1", "s1", mark, ""].join(sep));
    const joined = mergeFile("classes/10A/marks.csv", marks("12.5"), marks("13"), marks("12,5", ";"));
    expect(joined).toMatchObject({ status: "merged", clashes: [] });
    expect(repo.parseMarks((joined as { text: string }).text)[0].mark).toBe(13);
  });
});

describe("what can't be read", () => {
  it("is named, with its row in Excel", () => {
    const text = lines("date;student_id;status;note", "2026/03/02;s1;sick;", ";;;", "02/03/2026;s2;P;", "2026/02/30;s3;P;", "2026/03/02;s4;a;");
    expect(unreadableIn("classes/10A/attendance.csv", text).map((u) => `${u.row} ${u.column} ${u.value}`)).toEqual([
      "2 status sick",
      "4 date 02/03/2026",
      "5 date 2026/02/30",
    ]);
  });
  it("is nothing in the app's own files, or for a value left out", async () => {
    await repo.ensureDataDir(DIR);
    await repo.saveMarks(DIR, "10A", [{ assessmentId: "t1", studentId: "s1", mark: null, comment: "abs" }]);
    for (const [path, text] of disk.files) expect(unreadableIn(path, text), path).toEqual([]);
  });
  it("is told to whoever listens as the files are read", async () => {
    const read: string[] = [];
    repo.watchFiles((path) => void read.push(path));
    await put("marks.csv", "assessment_id,student_id,mark,comment", "t1,s1,abs,");
    await repo.loadMarks(DIR, "10A");
    repo.watchFiles(null);
    expect(read).toEqual([`${DIR}/classes/10A/marks.csv`]);
  });
});
