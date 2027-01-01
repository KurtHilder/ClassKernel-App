import { describe, expect, it } from "vitest";
import { readTables, studentsIn } from "./classList";
import { Choices, ClassPlan, Classes, NO_CHOICES, changesOf, inWords, leaverKey, planImport, questionsIn, schoolYear, withChange, withoutChange } from "./importPlan";
import { rowsOfText } from "./listFile";
import { rosterWorkbook } from "./rosterSheet";
import { ClassInfo, Student } from "./types";
import { ReadSheet, readXlsx } from "./xlsxRead";
import { buildXlsx } from "./xlsx";

const cls = (name: string, more: Partial<ClassInfo> = {}): ClassInfo => ({ name, year: "", subject: "", room: "", notes: "", archived: false, color: "", ...more });
/** "s1 Ben Baker 20451" */
const stu = (text: string, more: Partial<Student> = {}): Student => {
  const [id, firstName, lastName, adamNo = ""] = text.split(" ");
  return { id, firstName, lastName, adamNo, gender: "", flags: "", notes: "", ...more };
};
/** A class for each name, with its students. */
const having = (...all: Array<[ClassInfo | string, Student[]]>): Classes => {
  const classes = all.map(([c, students]) => [typeof c === "string" ? cls(c) : c, students] as const);
  return { classes: classes.map(([c]) => c), students: new Map(classes.map(([c, s]) => [c.name, s])) };
};

interface With {
  choices?: Partial<Choices>;
  openClass?: string;
  today?: string;
}
const TODAY = "2026-08-20";
function planOf(list: string | ReadSheet[], now: Classes, { choices = {}, openClass, today = TODAY }: With = {}): ClassPlan[] {
  const ids = new Set([...now.students.values()].flat().map((s) => s.id));
  const { classes, isOwn } = studentsIn(readTables(typeof list === "string" ? [{ name: "", rows: rowsOfText(list) }] : list, "", new Set(), ids));
  return planImport(classes, now, { ...NO_CHOICES, ...choices }, today, { isExact: isOwn, openClass: openClass ?? null });
}
/** "10A 2027 (new): new Baker Ben; same Clark Jane" */
const told = (plan: ClassPlan[]) => plan.map((p) => `${p.info.name}${p.isNew ? " (new)" : ""}: ${p.students.map((s) => `${s.what} ${s.line.last} ${s.line.first}`).join("; ")}`);
/** Made-up names, each its own. */
const FIRST = ["Ben", "Jane", "Liam", "Thabo", "Sipho", "Anika", "Lebo", "Priya", "Tendai", "Ruan", "Mpho", "Kyle"];
const LAST = ["Adams", "Botha", "Cele", "Dube", "Evans", "Fourie", "Govender", "Hugo", "Isaacs", "Jacobs", "Khoza", "Louw"];
const pupils = (from: number, to: number, turn = 0) => LAST.slice(from, to).map((last, i) => ({ last, first: FIRST[(from + i + turn) % 12], no: String(20400 + turn * 100 + from + i) }));
const inClass = (of: ReturnType<typeof pupils>, prefix = "s") => of.map((p) => stu(`${prefix}${p.no} ${p.first} ${p.last} ${p.no}`));
const asText = (of: ReturnType<typeof pupils>) => of.map((p) => `${p.last}\t${p.first}\t${p.no}`).join("\n");
const HEAD = "Surname\tName\tAdam no\n";

describe("which class a list goes into", () => {
  it("makes a new class, with the year behind its name", () => {
    const [p] = planOf(`10A PHSC\n${HEAD}${asText(pupils(0, 6))}`, having());
    expect(p).toMatchObject({ isNew: true, info: { name: "10A 2026", year: "10", subject: "Physical Sciences" }, problem: "" });
    // From November on, a new class is for next year.
    expect(planOf("10A\nBaker, Ben\nClark, Jane", having(), { today: "2026-11-02" })[0].info.name).toBe("10A 2027");
    expect([schoolYear("2026-10-31"), schoolYear("2026-11-01"), schoolYear("2027-01-12")]).toEqual(["2026", "2027", "2027"]);
  });

  it("leaves the year out during the year if the other classes do, unless last year's class has the name", () => {
    const now = having([cls("11B", { year: "11" }), inClass(pupils(0, 6))]);
    const nameIn = (today: string) => planOf("10A\nBaker, Ben\nClark, Jane", now, { today })[0].info.name;
    expect(["2026-08-20", "2026-11-30", "2027-01-12", "2027-02-28", "2027-03-01"].map(nameIn)).toEqual(["10A", "10A 2027", "10A 2027", "10A 2027", "10A"]);
    // (An 11B with other students in it.)
    expect(planOf(`11B\n${HEAD}${asText(pupils(6, 12, 3))}`, now)[0]).toMatchObject({ isNew: true, info: { name: "11B 2026" } });
    expect(planOf("10A\nBaker, Ben\nClark, Jane", now, { choices: { withYear: true } })[0].info.name).toBe("10A 2026");
    expect(planOf("10A 2027\nBaker, Ben\nClark, Jane", now)[0].info.name).toBe("10A 2027");
    expect(planOf("10A 2027\nBaker, Ben\nClark, Jane", now, { choices: { withYear: false } })[0].info.name).toBe("10A");
  });

  it("finds the class that mostly has the same students, whatever the list calls it", () => {
    const now = having([cls("Key L", { year: "10" }), inClass(pupils(0, 8))], [cls("9A", { year: "9" }), inClass(pupils(0, 8), "x")]);
    const [p] = planOf(`10A PHSC\n${HEAD}${asText([...pupils(0, 7), ...pupils(9, 10)])}`, now);
    expect(p).toMatchObject({ isNew: false, info: { name: "Key L" } });
    expect(p.students.filter((s) => s.what === "new").map((s) => s.line.last)).toEqual(["Jacobs"]);
    expect(p.missing.map((s) => s.lastName)).toEqual(["Hugo"]);
  });

  it("isn't taken in by a student who's in another class as well", () => {
    const now = having(["10A", inClass(pupils(0, 2))], ["10C", inClass(pupils(4, 12))]);
    expect(planOf(`10B\n${HEAD}${asText(pupils(1, 6))}`, now)[0]).toMatchObject({ isNew: true, info: { name: "10B" } });
    // Nor by all of them: 10A is another class.
    const moved = planOf(`10B\n${HEAD}${asText(pupils(0, 2))}`, now)[0];
    expect(moved).toMatchObject({ isNew: true, info: { name: "10B" } });
    expect(moved.students.map((s) => s.alsoIn[0]?.className)).toEqual(["10A", "10A"]);
  });

  it("makes a new class for the new year, though most of its students were in one together", () => {
    const now = having([cls("9A 2026", { year: "9" }), inClass(pupils(0, 8))]);
    expect(planOf(`10A\n${HEAD}${asText(pupils(0, 8))}`, now, { today: "2027-01-12" })[0]).toMatchObject({ isNew: true, info: { name: "10A 2027" } });
    // The same letter, and other students.
    const last = having([cls("10A 2026", { year: "10" }), inClass(pupils(0, 8))]);
    expect(planOf(`10A\n${HEAD}${asText(pupils(8, 12, 5))}`, last, { today: "2027-01-12" })[0]).toMatchObject({ isNew: true, info: { name: "10A 2027" } });
  });

  it("knows its class by the year in the name, or when the first names are written differently", () => {
    const people = [stu("s1 Christopher Adams"), stu("s2 Matthew Botha"), stu("s3 Liam Cele")];
    const now = having([cls("10A", { year: "10" }), people], [cls("11C 2026", { year: "11", subject: "Physical Sciences" }), inClass(pupils(0, 8))]);
    const [p] = planOf("10A PHSC\nAdams, Chris\nBotha, Matt\nCele, Liam", now);
    expect(p).toMatchObject({ isNew: false, info: { name: "10A" } });
    expect(p.students.map((s) => s.what)).toEqual(["ask", "ask", "same"]);
    // Everyone in it is another one: that's worth a second look.
    expect(planOf(`11C\n${HEAD}${asText(pupils(6, 12, 4))}`, now)[0]).toMatchObject({ isNew: false, info: { name: "11C 2026" }, warning: expect.stringMatching(/^None of the 8 students/) });
    // Not for another subject, nor for the next year.
    expect(planOf(`11C Maths\n${HEAD}${asText(pupils(6, 12, 4))}`, now)[0]).toMatchObject({ isNew: true, info: { name: "11C Maths 2026", subject: "Mathematics" } });
    expect(planOf(`11C\n${HEAD}${asText(pupils(6, 12, 4))}`, now, { today: "2026-12-01" })[0]).toMatchObject({ isNew: true, info: { name: "11C 2027" } });
  });

  it("goes into a class with that name that has nobody in it yet", () => {
    const now = having([cls("G10A", { year: "10" }), []], ["G10B", []]);
    expect(planOf("10A PHSC\nBaker, Ben\nClark, Jane", now)[0]).toMatchObject({ isNew: false, info: { name: "G10A" } });
  });

  it("goes into the class it was opened from, unless it's another class's", () => {
    const now = having(["10A", inClass(pupils(0, 8))], ["10B", inClass(pupils(8, 12))], ["Physics", []]);
    const into = (list: string, openClass: string) => planOf(list, now, { openClass })[0].info.name;
    expect(into("Moyo, Tendai", "10A")).toBe("10A");
    expect(into("10A\nMoyo, Tendai", "10A")).toBe("10A");
    // Two names, one of a student who's in 10B now.
    expect(into("Isaacs, Tendai\nMoyo, Ben", "10A")).toBe("10A");
    expect(into(`${HEAD}${asText(pupils(8, 12))}`, "10A")).toBe("10B");
    expect(into("10C\nMoyo, Tendai\nMoyo, Ben", "Physics")).toBe("Physics");
    expect(into("10C\nMoyo, Tendai\nMoyo, Ben", "10A")).toBe("10C");
    // From Home, it can't be known.
    const [p] = planOf("Moyo, Tendai\nMoyo, Ben", now);
    expect(p).toMatchObject({ isNew: true, info: { name: "" }, problem: "This class needs a name." });
  });

  it("goes into an empty class that it was opened from, though the same students are in another", () => {
    const people = inClass(pupils(0, 8));
    const now = having([cls("10A", { year: "10" }), people], ["11A Maths 2027", inClass(pupils(0, 8), "m")], [cls("11A 2027", { year: "11" }), []], ["Physics", []]);
    const plan = (title: string, openClass: string) => planOf(`${title}\n${HEAD}${asText(pupils(0, 8))}`, now, { openClass, today: "2027-01-14" })[0];
    const p = plan("", "11A 2027");
    expect(p).toMatchObject({ isNew: false, info: { name: "11A 2027" } });
    expect(p.students.map((s) => s.what)).toEqual(people.map(() => "new"));
    expect(["", "11A", "11A PHSC"].map((title) => plan(title, "11A 2027").info.name)).toEqual(["11A 2027", "11A 2027", "11A 2027"]);
    expect(plan("", "Physics").info.name).toBe("Physics");
    // A row without a name is nobody.
    now.students.set("Physics", [{ ...stu("e1"), firstName: "", lastName: "" }]);
    expect(plan("", "Physics").info.name).toBe("Physics");
    // Not if the list has another one's name, or that of one that isn't there yet.
    expect(plan("11A Maths", "Physics").info.name).toBe("11A Maths 2027");
    expect(plan("11B", "11A 2027")).toMatchObject({ isNew: true, info: { name: "11B 2027" } });
  });

  it("goes into the open class if that has as many of its students on the list as another", () => {
    const now = having([cls("10A", { year: "10" }), inClass(pupils(0, 8))], [cls("11A 2027", { year: "11" }), inClass(pupils(0, 2), "x")], ["Extra lessons", inClass(pupils(0, 3), "y")]);
    const into = (from: number, to: number, openClass?: string) => planOf(`${HEAD}${asText(pupils(from, to))}`, now, { openClass, today: "2027-01-14" })[0].info.name;
    expect(into(0, 9, "11A 2027")).toBe("11A 2027");
    expect(into(0, 9)).toBe("10A");
    // One of its three, and all of 10A.
    const other = having(["10A", inClass(pupils(0, 8))], ["Extra lessons", [...inClass(pupils(0, 2), "y"), ...inClass(pupils(9, 10), "y")]]);
    expect(planOf(`${HEAD}${asText(pupils(0, 8))}`, other, { openClass: "Extra lessons" })[0].info.name).toBe("10A");
  });

  it("isn't for a class of a year that's over, unless it has its name or was opened from it", () => {
    const now = having([cls("10A 2026", { year: "10" }), inClass(pupils(0, 8))]);
    const into = (title: string, today: string, openClass?: string) => planOf(`${title}\n${HEAD}${asText(pupils(0, 8))}`, now, { today, openClass })[0].info.name;
    expect(["2026-08-20", "2026-12-20", "2027-01-14"].map((today) => into("", today))).toEqual(["10A 2026", "10A 2026", ""]);
    // (The school's lists can still be last year's.)
    expect([into("10A", "2027-01-14"), into("", "2027-01-14", "10A 2026"), into("11A", "2027-01-14")]).toEqual(["10A 2026", "10A 2026", "11A 2027"]);
  });

  it("tells another class by its letter, whatever else is in the names", () => {
    const into = (title: string, className: string) => planOf(`${title}\n${HEAD}${asText(pupils(0, 8))}`, having([className, inClass(pupils(0, 8))]))[0].info.name;
    expect([into("7C", "7B-Science"), into("10B", "G10A"), into("10B", "10A/B"), into("10 PHSC 1", "10A"), into("Key L", "10A")]).toEqual(["7C", "10B", "10A/B", "10A", "10A"]);
  });

  it("names every class of a list, and tells two for the same class apart by their subject", () => {
    expect(planOf("Class,Surname,Name\n10A PHSC,Baker,Ben\n10B PHSC,Clark,Jane", having()).map((p) => p.info.name)).toEqual(["10A 2026", "10B 2026"]);
    expect(planOf("Class,Surname,Name\n10A PHSC,Baker,Ben\n10A Maths,Clark,Jane", having()).map((p) => [p.info.name, p.info.subject])).toEqual([
      ["10A PHSC 2026", "Physical Sciences"],
      ["10A Maths 2026", "Mathematics"],
    ]);
    // Once they're there, with the same students in both, each list still goes into its own.
    const both = having(["10A PHSC 2026", inClass(pupils(0, 6))], ["10A Maths 2026", inClass(pupils(0, 6), "m")]);
    const lines = (name: string) => pupils(0, 6).map((p) => `${name},${p.last},${p.first}`).join("\n");
    expect(told(planOf(`Class,Surname,Name\n${lines("10A Maths")}\n${lines("10A PHSC")}`, both)).map((t) => t.split(";")[0])).toEqual(["10A Maths 2026: same Adams Ben", "10A PHSC 2026: same Adams Ben"]);
  });

  it("suggests what's filled in for one new class for the others", () => {
    const list = "Class,Surname,Name\n10A,Baker,Ben\n10B,Clark,Jane\n9A,Dube,Sipho";
    const [first] = planOf(list, having());
    const lists = { [first.list.key]: { subject: "Physical Sciences", room: "M6" } };
    expect(planOf(list, having(), { choices: { lists } }).map((p) => [p.info.subject, p.info.room])).toEqual([
      ["Physical Sciences", "M6"],
      ["Physical Sciences", "M6"],
      ["", "M6"],
    ]);
  });

  it("suggests the subject and the room of the other classes, where there's just one", () => {
    const now = having([cls("10B 2026", { year: "10", subject: "Physical Sciences", room: "M6" }), []], [cls("9A 2026", { year: "9", subject: "Natural Sciences", room: "M6" }), []]);
    expect(planOf("10A\nBaker, Ben\nClark, Jane", now)[0].info).toMatchObject({ subject: "Physical Sciences", room: "M6" });
    expect(planOf("12A\nBaker, Ben\nClark, Jane", now)[0].info).toMatchObject({ subject: "Physical Sciences", room: "M6" });
    expect(planOf("8A\nBaker, Ben\nClark, Jane", now)[0].info).toMatchObject({ subject: "Natural Sciences", room: "M6" });
    // A list without a title has them from the name that the teacher gives it.
    const [plain] = planOf("Baker, Ben\nClark, Jane", now);
    expect(plain.info).toMatchObject({ name: "", year: "", subject: "" });
    expect(planOf("Baker, Ben\nClark, Jane", now, { choices: { lists: { [plain.list.key]: { name: "11C 2027" } } } })[0].info).toMatchObject({ year: "11", subject: "Physical Sciences" });
    // One that has none says nothing about the others; two that differ don't either.
    const mixed = having([cls("10B 2026", { year: "10", subject: "Physical Sciences", room: "M6" }), []], [cls("11A 2026", { year: "11", subject: "Physics" }), []]);
    expect(planOf("10A\nBaker, Ben\nClark, Jane", mixed)[0].info).toMatchObject({ subject: "", room: "M6" });
  });

  it("does what the teacher chose, and says what's in the way", () => {
    const now = having(["10A", inClass(pupils(0, 8))], [cls("Old", { archived: true }), []]);
    const list = "10C\nMoyo, Tendai\nMoyo, Ben";
    const [{ list: found }] = planOf(list, now);
    const choose = (choice: Choices["lists"][string]) => planOf(list, now, { choices: { lists: { [found.key]: choice } } })[0];
    expect(choose({ into: "10A" })).toMatchObject({ isNew: false, info: { name: "10A" } });
    expect(choose({ name: "10C: new?", grade: "10", room: "M6" })).toMatchObject({ isNew: true, info: { name: "10C new", year: "10", room: "M6" }, problem: "" });
    expect(choose({ name: "10a" }).problem).toBe("There is already a class called 10A. Give this one another name, or choose that one.");
    expect(choose({ name: "old" }).problem).toMatch(/Old \(archived\)/);
    expect(choose({ name: " " }).problem).toBe("This class needs a name.");
  });

  it("warns when hardly anybody of the class is on the list", () => {
    const now = having(["10A", inClass(pupils(0, 8))]);
    const list = `10A\n${HEAD}${asText(pupils(6, 12, 4))}`;
    const key = planOf(list, now)[0].list.key;
    expect(planOf(list, now, { choices: { lists: { [key]: { into: "10A" } } } })[0].warning).toBe("None of the 8 students in 10A are on this list. Is it the right class?");
    // A few names to add are no reason for it.
    expect(planOf("Moyo, Tendai", now, { openClass: "10A" })[0].warning).toBe("");
  });
});

describe("who is who", () => {
  const now = having(["10A", [stu("s1 Ben Baker 20451"), stu("s2 Zoë Clark"), stu("s3 Sipho Dube 20465", { gender: "M" })]]);
  const from10A = { openClass: "10A" };

  it("knows a student by their number, then by their name", () => {
    const [p] = planOf(`Surname\tName\tAdam no\tGender\nBaker\tBenjamin\t020451\t\nclark\tZoe\t20458\tF\nDube\tSipho\t20465\tMale\nEvans\tKyle\t20470\tM`, now, from10A);
    expect(p.students.map((s) => [s.what, s.now?.id, s.changed, s.otherName])).toEqual([
      // The name that ClassKernel has stays, unless the teacher takes the list's.
      ["same", "s1", [], "Benjamin Baker"],
      ["changed", "s2", ["Adam number", "Gender"], ""],
      ["same", "s3", [], ""],
      ["new", undefined, [], ""],
    ]);
    expect(p.students[1].student).toMatchObject({ firstName: "Zoë", lastName: "Clark", adamNo: "20458", gender: "F" });
    expect(p.missing).toEqual([]);
    const key = p.students[0].line.key;
    const renamed = planOf(`Surname\tName\tAdam no\nBaker\tBenjamin\t20451`, now, { ...from10A, choices: { renamed: new Set([key]) } })[0].students[0];
    expect(renamed).toMatchObject({ what: "changed", changed: ["First name"], student: { firstName: "Benjamin", adamNo: "20451" } });
  });

  it("asks about a student who may be there already, and never decides it", () => {
    const [p] = planOf("Baker, Benjamin\nEvans, Kyle", now, from10A);
    expect(p.students.map((s) => [s.what, s.maybe.map((m) => m.id)])).toEqual([["ask", ["s1"]], ["new", []]]);
    expect(questionsIn([p])).toBe(1);
    // Nor is the one it may be "not on the list".
    expect(p.missing.map((s) => s.id)).toEqual(["s2", "s3"]);
    const key = p.students[0].line.key;
    const say = (who: string) => planOf("Baker, Benjamin\nEvans, Kyle", now, { ...from10A, choices: { who: { [key]: who } } })[0];
    expect(say("s1").students[0]).toMatchObject({ what: "same", now: { id: "s1" }, otherName: "Benjamin Baker" });
    expect(say("").students[0].what).toBe("new");
    expect(say("").missing.map((s) => s.id)).toEqual(["s1", "s2", "s3"]);
  });

  it("asks when the name is the same and the number isn't, or the other way round", () => {
    expect(planOf(`${HEAD}Baker\tBen\t99999`, now, from10A)[0].students[0]).toMatchObject({ what: "ask", maybe: [{ id: "s1" }] });
    expect(planOf(`${HEAD}Zulu\tThemba\t20451`, now, from10A)[0].students[0]).toMatchObject({ what: "ask", maybe: [{ id: "s1" }] });
    // Nearly the same name, and both numbers known: they're two people.
    expect(planOf(`${HEAD}Baker\tBenjamin\t20452`, now, from10A)[0].students[0].what).toBe("new");
  });

  describe("a class that an older version took down wrong", () => {
    const list = `10A PHSC\n${HEAD}Baker\tBen\t20451\nClark\tJane\t20452\nvan der Merwe\tPieter\t20453\ndu Toit\tJean Pierre\t20454\nNaidoo\tLiam\t20455`;
    const right = [["Baker", "Ben"], ["Clark", "Jane"], ["van der Merwe", "Pieter"], ["du Toit", "Jean Pierre"], ["Naidoo", "Liam"]];
    const taken = (as: (last: string, first: string, i: number) => [first: string, last: string]) =>
      having([cls("10A", { year: "10" }), right.map(([last, first], i) => ({ ...stu(`s${i}`), firstName: as(last, first, i)[0], lastName: as(last, first, i)[1] }))]);
    const cut = (name: string): [string, string] => [name.split(" ")[0], name.split(" ").slice(1).join(" ")];

    it.each<[string, Parameters<typeof taken>[0]]>([
      ["the surname as the first name", (last, first) => [last, first]],
      ["cut behind the first word", (last, first) => cut(`${last} ${first}`)],
      ["the number as the first name", (last, first, i) => [`${i + 1}.`, `${last} ${first}`]],
    ])("%s: it's known, and can be put right", (_, as) => {
      const now = taken(as);
      const [p] = planOf(list, now);
      expect(p).toMatchObject({ isNew: false, info: { name: "10A" }, warning: "", missing: [] });
      expect(p.students.map((s) => [s.what, s.maybe.map((m) => m.id)])).toEqual(right.map((_, i) => ["ask", [`s${i}`]]));
      const keys = p.students.map((s) => s.line.key);
      const [put] = planOf(list, now, { choices: { who: Object.fromEntries(keys.map((k, i) => [k, `s${i}`])), renamed: new Set(keys) } });
      expect(put.students.map((s) => [s.student.id, s.student.lastName, s.student.firstName, s.student.adamNo])).toEqual(right.map(([last, first], i) => [`s${i}`, last, first, String(20451 + i)]));
    });

    it("with everybody in it twice: the list is for one of each, without a question", () => {
      const once = right.map(([last, first], i) => ({ ...stu(`s${i}`), firstName: first, lastName: last }));
      // (The second Jane has something more.)
      const again = once.map((s, i) => ({ ...s, id: `t${i}`, flags: i === 1 ? "SEN" : "" }));
      const [p] = planOf(list, having([cls("10A", { year: "10" }), [...once, ...again]]));
      expect(p.students.map((s) => [s.what, s.now?.id])).toEqual([["changed", "s0"], ["changed", "t1"], ["changed", "s2"], ["changed", "s3"], ["changed", "s4"]]);
      expect(p.missing.map((s) => s.id).sort()).toEqual(["s1", "t0", "t2", "t3", "t4"]);
      expect(p.warning).toMatch(/^Most students are in 10A twice\./);
      expect(p.isTwice).toBe(true);
      // It's found with somebody new on the list and somebody gone, whatever the list calls it.
      const newer = `Key L\n${HEAD}Baker\tBen\t20451\nClark\tJane\t20452\nvan der Merwe\tPieter\t20453\nMoyo\tAnn\t20460`;
      expect(planOf(newer, having([cls("10A", { year: "10" }), [...once, ...again]]))[0]).toMatchObject({ isNew: false, info: { name: "10A" } });
      // Two with the same name in a class are two students, though.
      const [asked] = planOf(list, having([cls("10A", { year: "10" }), [...once, again[0]]]));
      expect(asked).toMatchObject({ warning: "", isTwice: false, missing: [] });
      expect(asked.students[0]).toMatchObject({ what: "ask", maybe: [{ id: "s0" }, { id: "t0" }] });
      // And rows without a name aren't one student.
      const empty = ["e1", "e2", "e3", "e4", "e5", "e6"].map((id) => ({ ...stu(id), firstName: "", lastName: "" }));
      expect(planOf(list, having([cls("10A", { year: "10" }), [...once.slice(0, 3), ...empty]]))[0].warning).toBe("");
    });
  });

  it("leaves a line out, and takes what the teacher put right", () => {
    const list = "Baker, Ben\nReed, K\nEvans, Kile";
    const lines = planOf(list, now, from10A)[0].students.map((s) => s.line.key);
    const [p] = planOf(list, now, { ...from10A, choices: { skipped: new Set([lines[1]]), lines: { [lines[2]]: { first: "Kyle", adamNo: "20470" } } } });
    expect(told([p])).toEqual(["10A: same Baker Ben; skipped Reed K; new Evans Kyle"]);
    expect(p.students[2].student.adamNo).toBe("20470");
  });
});

describe("students from other classes", () => {
  const now = having(
    [cls("9A 2026", { year: "9", archived: true }), [stu("a1 Ben Baker 20451", { gender: "M", flags: "SEN", notes: "Sits in front" }), stu("a2 Liam Naidoo")]],
    [cls("8C 2025", { year: "8", archived: true }), [stu("b1 Ben Baker 20451", { notes: "Old note" }), stu("b2 Liam Naidoo"), stu("b3 Sam Smith"), stu("b4 Sam Smith")]],
    [cls("12B 2026", { year: "12" }), [stu("c1 Zoe Clark", { flags: "Medical" })]],
    [cls("10A 2027", { year: "10" }), [stu("d1 Thabo Mokoena 20480", { gender: "M", flags: "Medical" })]],
    [cls("10A 2026", { year: "10" }), [stu("e1 Kyle Evans 20470")]],
  );
  const plan = planOf("10B\nSurname\tName\tAdam no\tNotes\nBaker\tBenjamin\t20451\t\nNaidoo\tLiam\t\t\nSmith\tSam\t\t\nClark\tZoe\t\t\nMokoena\tThabo\t20480\tMoves on Monday\nEvans\tKyle\t20470\t", now, { today: "2027-01-12" });
  const [baker, naidoo, smith, clark, mokoena, evans] = plan[0].students;

  it("brings along what's known about them, from the latest class", () => {
    expect(plan[0].info.name).toBe("10B 2027");
    expect(baker).toMatchObject({ what: "new", student: { firstName: "Benjamin", gender: "M", flags: "SEN", notes: "Sits in front" }, before: { className: "9A 2026", brought: ["Gender", "Flags", "Notes"], isSure: true } });
    // By the name alone, if there's just one with it.
    expect(naidoo.before).toEqual({ className: "9A 2026", brought: [], isSure: false });
    expect(smith.before).toBeNull();
    // Nobody goes down a grade: that's somebody else.
    expect(clark).toMatchObject({ before: null, student: { flags: "" } });
    expect(mokoena.student).toMatchObject({ flags: "Medical", notes: "Moves on Monday" });
  });

  it("offers to take a student out of another class of the grade, but not of last year's", () => {
    expect(mokoena.alsoIn.map((a) => a.className)).toEqual(["10A 2027"]);
    expect(evans).toMatchObject({ alsoIn: [], before: { className: "10A 2026" } });
    expect(baker.alsoIn).toEqual([]);
  });

  it("doesn't, when the teacher says it's somebody else", () => {
    const list = `10B\n${HEAD}Mokoena\tThabo\t20480\nMoyo\tTendai\t20490\nMoyo\tBen\t20491`;
    const [p] = planOf(list, now, { today: "2027-01-12", choices: { strangers: new Set([planOf(list, now)[0].students[0].line.key]) } });
    expect(p.students[0]).toMatchObject({ what: "new", before: null, alsoIn: [], student: { flags: "" } });
  });

  it("knows from the other class's list that a student is still in it", () => {
    const both = "Class\tSurname\tName\tAdam no\n10B\tMokoena\tThabo\t20480\n10B\tBaker\tBen\t20451\n10A\tMokoena\tThabo\t20480";
    expect(planOf(both, now, { today: "2027-01-12" })[0].students[0].alsoIn).toEqual([]);
  });
});

describe("two lists for one class", () => {
  it("puts them together, each student once", () => {
    const now = having(["10A", inClass(pupils(0, 4))]);
    const list = `Boys 10A\n${HEAD}${asText(pupils(0, 2))}\nMoyo\tTendai\t20490\n\nGirls 10A\n${HEAD}${asText(pupils(1, 3))}\nMoyo\tTendai\t20490`;
    const keys = planOf(list, now).map((p) => p.list.key);
    expect(keys).toHaveLength(2);
    const plan = planOf(list, now, { choices: { lists: Object.fromEntries(keys.map((k) => [k, { into: "10A" }])) } });
    expect(told(plan)).toEqual(["10A: same Adams Ben; same Botha Jane; new Moyo Tendai", "10A: twice Botha Jane; same Cele Liam; twice Moyo Tendai"]);
    // Who isn't on either is said once.
    expect(plan.map((p) => p.missing.map((s) => s.lastName))).toEqual([["Dube"], []]);
    expect(changesOf(plan, now, new Set())).toMatchObject([{ name: "10A", added: [{ lastName: "Moyo" }], left: [] }]);
  });
});

describe("ClassKernel's own workbook", () => {
  const now = having(
    [cls("G10 - Key L", { year: "10", subject: "Physical Science", room: "M6" }), [stu("s1 Aidan CARTER 004512", { gender: "Male" }), stu("s2 tye Daniel", { flags: "SEN; Medical", notes: "Glasses,  left" })]],
    [cls("G12 - Key C", { year: "12" }), [stu("s3 Lebo Mokoena")]],
    [cls("Empty"), []],
  );
  const workbook = async (edit: (sheets: ReadSheet[]) => void = () => {}) => {
    const sheets = await readXlsx(buildXlsx(rosterWorkbook(now.classes, now.students, false)));
    edit(sheets);
    return sheets;
  };

  it("changes nothing when it comes back as it was", async () => {
    const plan = planOf(await workbook(), now);
    expect(plan.map((p) => [p.info.name, p.isNew, p.changed, p.problem])).toEqual([
      ["G10 - Key L", false, [], ""],
      ["G12 - Key C", false, [], ""],
      ["Empty", false, [], ""],
    ]);
    expect(changesOf(plan, now, new Set())).toEqual([]);
  });

  it("adds, updates and renames by the ids in it, and makes a class for each new name", async () => {
    const plan = planOf(
      await workbook(([students, classes]) => {
        students.rows[1][1] = "Carter-Jones";
        students.rows[2][6] = "Left-handed";
        students.rows.push(["G10 - Key L", "Ndlovu", "Sipho", "", "M", "SEN, Medical", "", ""], ["10A 2026", "Smith", "Ann", "", "F", "", "", ""]);
        classes.rows[2][3] = "L3";
        classes.rows.push(["10D", "10", "", ""]);
      }),
      now,
    );
    const changes = changesOf(plan, now, new Set());
    expect(changes.map((c) => c.name)).toEqual(["G10 - Key L", "G12 - Key C", "10A 2026", "10D"]);
    expect(changes[0].changed.map((c) => [c.after.lastName, c.after.gender, c.after.flags, c.after.notes])).toEqual([
      ["Carter-Jones", "Male", "", ""],
      ["Daniel", "", "SEN; Medical", "Left-handed"],
    ]);
    expect(changes[0].added).toMatchObject([{ firstName: "Sipho", flags: "SEN;Medical" }]);
    expect(changes[1].info).toMatchObject({ before: { room: "" }, after: { name: "G12 - Key C", year: "12", room: "L3" } });
    // (The names in it are the names that the classes get, without a year behind them. The grade is in the name.)
    expect(changes.slice(2).map((c) => [c.isNew, c.info?.after.year, c.added.length])).toEqual([[true, "10", 1], [true, "10", 0]]);
    expect(inWords(changes)).toBe("2 new classes, 2 new students, 2 changed, details of 1 class changed");
  });

  it("takes rows without a class for the one that it was opened from", async () => {
    const sheets = await workbook(([students]) => students.rows.push(["", "Zulu", "Nandi", "", "", "", "", ""]));
    const zulu = (openClass?: string) => planOf(sheets, now, { openClass }).find((p) => p.students.some((s) => s.line.last === "Zulu"));
    expect(zulu("G12 - Key C")).toMatchObject({ isNew: false, info: { name: "G12 - Key C" }, students: [{ what: "new" }] });
    expect(zulu()).toMatchObject({ problem: "This class needs a name." });
  });
});

describe("carrying it out, and taking it back", () => {
  const now = having([cls("10A", { year: "10" }), [stu("s1 Ben Baker"), stu("s2 Jane Clark 20458"), stu("s3 Liam Naidoo")]], [cls("10B", { year: "10" }), [stu("t1 Sipho Dube 20465")]]);
  const plan = planOf(`10A\n${HEAD}Baker\tBen\t20451\nClark\tJane\t20458\nDube\tSipho\t20465`, now);
  const leaving = new Set([leaverKey("10A", "s3"), leaverKey("10B", "t1")]);

  it("takes out only those who are ticked, wherever they are", () => {
    expect(changesOf(plan, now, new Set()).map((c) => c.left.length)).toEqual([0]);
    const changes = changesOf(plan, now, leaving);
    expect(changes.map((c) => [c.name, c.added.length, c.changed.length, c.left.map((s) => s.id)])).toEqual([["10A", 1, 1, ["s3"]], ["10B", 0, 0, ["t1"]]]);
    expect(inWords(changes)).toBe("1 new student, 1 changed, 2 taken out");
    // (A tick for somebody who isn't a question any more does nothing.)
    expect(changesOf(plan, now, new Set([leaverKey("10A", "s1")])).flatMap((c) => c.left)).toEqual([]);
  });

  it("puts new students where the alphabet has them, if the class is in its order", () => {
    const [{ added }] = changesOf(plan, now, leaving);
    const change = { ...changesOf(plan, now, leaving)[0], added };
    expect(withChange(now.students.get("10A")!, change).map((s) => s.lastName)).toEqual(["Baker", "Clark", "Dube"]);
    const mixed = [stu("s3 Liam Naidoo"), stu("s1 Ben Baker"), stu("s2 Jane Clark 20458")];
    expect(withChange(mixed, { ...change, left: [] }).map((s) => s.lastName)).toEqual(["Naidoo", "Baker", "Clark", "Dube"]);
  });

  it("is taken back exactly, but for what was changed since", () => {
    const before = now.students.get("10A")!;
    const [change] = changesOf(plan, now, leaving);
    const after = withChange(before, change);
    expect(withoutChange(after, change, before)).toEqual(before);
    // A note written since, a number put right since, and a student added since.
    const since = [...after.map((s) => (s.id === "s1" ? { ...s, notes: "New note", adamNo: "20999" } : s)), stu("s9 Ann Zulu")];
    expect(withoutChange(since, change, before)).toEqual([{ ...before[0], notes: "New note", adamNo: "20999" }, before[1], before[2], stu("s9 Ann Zulu")]);
  });
});
