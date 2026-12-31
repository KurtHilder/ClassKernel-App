import { describe, expect, it } from "vitest";
import { readTables, studentsIn } from "./classList";
import { NO_CHOICES, changesOf, planImport } from "./importPlan";
import { rosterFileName, rosterWorkbook } from "./rosterSheet";
import { readXlsx } from "./xlsxRead";
import { buildXlsx } from "./xlsx";
import { ClassInfo, Student } from "./types";

const cls = (name: string, year = "", room = ""): ClassInfo => ({ name, year, subject: "Physical Science", room, notes: "", archived: false, color: "" });
const stu = (id: string, firstName: string, lastName: string, extra: Partial<Student> = {}): Student => ({ id, firstName, lastName, adamNo: "", gender: "", flags: "", notes: "", ...extra });

const classes = [cls("G10 - Key L", "10", "M6"), cls("G12 - Key C", "12", "M6")];
const students = new Map([
  ["G10 - Key L", [stu("s1", "Aidan", "Carter", { gender: "M" }), stu("s2", "Tye", "Daniel", { flags: "SEN" })]],
  ["G12 - Key C", [stu("s3", "Lebo", "Mokoena")]],
]);

describe("the template", () => {
  it("lists every class and its students, and importing it as it is changes nothing", async () => {
    const sheets = await readXlsx(buildXlsx(rosterWorkbook(classes, students, false)));
    expect(sheets.map((s) => s.name)).toEqual(["Students", "Classes", "About"]);
    expect(sheets[0].rows[0]).toEqual(["Class", "Surname", "Name", "Adam number", "Gender", "Flags", "Notes", "Student ID"]);
    expect(sheets[0].rows[2]).toEqual(["G10 - Key L", "Daniel", "Tye", "", "", "SEN", "", "s2"]);
    expect(sheets[1].rows[1]).toEqual(["G10 - Key L", "10", "Physical Science", "M6"]);
    for (const oneClass of [null, "G12 - Key C"]) {
      const some = oneClass ? classes.filter((c) => c.name === oneClass) : classes;
      const list = readTables(await readXlsx(buildXlsx(rosterWorkbook(some, students, !!oneClass))), "", new Set(), new Set(["s1", "s2", "s3"]));
      const found = studentsIn(list);
      const now = { classes, students };
      const plan = planImport(found.classes, now, NO_CHOICES, "2026-08-20", { isExact: found.isOwn, openClass: oneClass });
      expect(plan.map((p) => [p.info.name, p.isNew, p.problem, p.missing.length])).toEqual(some.map((c) => [c.name, false, "", 0]));
      expect(changesOf(plan, now, new Set())).toEqual([]);
      expect([...list.leftOut, ...found.leftOut].filter((l) => !l.where.startsWith("About"))).toEqual([]);
    }
  });

  it("is named for one class or all", () => {
    expect(rosterFileName("G10 / Key L")).toBe("Students - G10  Key L.xlsx");
    expect(rosterFileName()).toBe("Classes and students.xlsx");
  });
});
