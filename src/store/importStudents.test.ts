import { beforeEach, describe, expect, it } from "vitest";
import { readTables, studentsIn } from "../lib/classList";
import { MemFS, setFS, setFolder } from "../lib/fs";
import { Choices, NO_CHOICES, leaverKey } from "../lib/importPlan";
import { rowsOfText } from "../lib/listFile";
import * as repo from "../lib/repo";
import { SeatAssignment, Student } from "../lib/types";
import { folderTiming, readAgain, useApp } from "./appStore";
import { Import, importStudents, loadClasses, planFor, takeBackImport, useLastImport } from "./importStudents";
import { REAL, app, close, disk as drive, launch, newComputer, open, useSettings } from "./testFolder";

const DIR = "/data";
class Disk extends MemFS {
  /** Writes to paths with this in them fail, as a full drive would, and reads as of a file that another program has open. */
  failing: string | null = null;
  shut: string | null = null;
  renameFails = false;
  override async writeAtomic(path: string, contents: string, root?: string) {
    if (this.failing && path.includes(this.failing)) throw new Error("The drive is full");
    return super.writeAtomic(path, contents, root);
  }
  override async readTextIfExists(path: string) {
    if (this.shut && path.includes(this.shut)) throw new Error("Access denied");
    return super.readTextIfExists(path);
  }
  override async rename(from: string, to: string) {
    if (this.renameFails) throw new Error("The folder is in use");
    return super.rename(from, to);
  }
}
let disk: Disk;

/** "ben Ben Baker 20451" */
const student = (text: string, more: Partial<Student> = {}): Student => {
  const [id, firstName, lastName, adamNo = ""] = text.split(" ");
  return { id, firstName, lastName, adamNo, gender: "", flags: "", notes: "", ...more };
};
const sit = (studentId: string, deskId: string, planName = "Main"): SeatAssignment => ({ planName, deskId, seatIndex: 0, studentId });
const info = (name: string, room = "") => ({ name, year: "10", subject: "PS", room, notes: "", archived: false, color: "" });
const inFile = async (cls: string) => (await repo.loadStudents(DIR, cls)).map((s) => [s.firstName, s.lastName, s.adamNo].filter(Boolean).join(" "));
const seats = async (cls: string) => (await repo.loadSeating(DIR, cls)).map((s) => `${s.planName} ${s.studentId} ${s.deskId}`);
const classes = async () => (await repo.listClasses(DIR)).map((c) => c.name);

/** Read a list, and import it with these choices. Resolves false if there was something to look at again. */
function listOf(text: string, choices: Partial<Choices> = {}, openClass: string | null = null): Import {
  const { classes: lists, isOwn } = studentsIn(readTables([{ name: "", rows: rowsOfText(text) }]));
  return { lists, choices: { ...NO_CHOICES, withYear: false, ...choices }, isExact: isOwn, openClass };
}
async function run(what: Import): Promise<boolean> {
  return (await importStudents(what, planFor(what, await loadClasses()))) === null;
}
const undo = async () => {
  const { toast } = app();
  expect(toast?.actionLabel).toBe("Undo");
  toast!.onAction!();
  await expect.poll(() => app().toast?.message, { interval: 1 }).toMatch(/taken back/);
};

/** 10A is open, with three students in seats; 10B has one. */
beforeEach(async () => {
  disk = new Disk();
  setFS(disk);
  setFolder(null, null);
  folderTiming.lookAgainMs = 1;
  await repo.ensureDataDir(DIR);
  await repo.saveClassInfo(DIR, info("10A", "M6"));
  await repo.saveStudents(DIR, "10A", [student("ben Ben Baker"), student("jane Jane Clark 20458"), student("liam Liam Naidoo 20465")]);
  await repo.saveSeating(DIR, "10A", [sit("ben", "d1"), sit("liam", "d2"), sit("liam", "d3", "Test"), sit("jane", "d3")]);
  await repo.saveClassInfo(DIR, info("10B", "M6"));
  await repo.saveStudents(DIR, "10B", [student("thabo Thabo Mokoena 20480", { gender: "M", flags: "SEN" })]);
  await repo.saveSeating(DIR, "10B", [sit("thabo", "d9")]);
  useApp.setState({ dataDir: DIR, currentClass: "10A", folderStatus: null, saveError: null, toast: null, notices: [], sharedRooms: [], sharedRoom: null, lostRoom: null });
  useLastImport.setState({ done: null });
  await readAgain();
});

const NEW = "10C\nSurname\tName\tAdam no\nDube\tSipho\t20491\nEvans\tKyle\t20492";
/** For 10A: Ben gets his number, Liam isn't on it, and Thabo comes from 10B. */
const UPDATE = "10A\nSurname\tName\tAdam no\nBaker\tBen\t20451\nClark\tJane\t20458\nMokoena\tThabo\t20480";
const both = { leaving: new Set([leaverKey("10A", "liam"), leaverKey("10B", "thabo")]) };

describe("importing", () => {
  it("makes a class with its students, and opens it", async () => {
    expect(await run(listOf(NEW))).toBe(true);
    expect(app()).toMatchObject({ currentClass: "10C", toast: { message: "New class 10C, with 2 students" } });
    expect(app().students.map((s) => s.lastName)).toEqual(["Dube", "Evans"]);
    expect(await inFile("10C")).toEqual(["Sipho Dube 20491", "Kyle Evans 20492"]);
    expect(await repo.loadClassInfo(DIR, "10C")).toMatchObject({ year: "10", subject: "PS", room: "M6" });
  });

  it("changes the class on screen, and frees the seats of those who go", async () => {
    expect(await run(listOf(UPDATE, both))).toBe(true);
    expect(app().toast?.message).toBe("10A: 1 new student, 1 changed, 1 taken out, 1 taken out of 10B");
    expect(app().students.map((s) => `${s.firstName} ${s.adamNo} ${s.flags}`)).toEqual(["Ben 20451 ", "Jane 20458 ", "Thabo 20480 SEN"]);
    expect(await seats("10A")).toEqual(["Main ben d1", "Main jane d3"]);
    expect(app().seating).toHaveLength(2);
    expect(await inFile("10B")).toEqual([]);
    expect(await seats("10B")).toEqual([]);
  });

  it("stays in the open class when there are several", async () => {
    await run(listOf("Class,Surname,Name\n10C,Dube,Sipho\n10D,Evans,Kyle\n10D,Moyo,Ann"));
    expect(app()).toMatchObject({ currentClass: "10A", toast: { message: "2 new classes, 3 new students" } });
    useApp.setState({ currentClass: null });
    await run(listOf("Class,Surname,Name\n10E,Dube,Sipho\n10F,Evans,Kyle"));
    expect(app().currentClass).toBe("10E");
  });

  it("asks again if the classes have changed since the plan was made", async () => {
    const what = listOf(UPDATE);
    const shown = planFor(what, await loadClasses());
    await repo.saveStudents(DIR, "10A", [student("ben Ben Baker"), student("jane Jane Clark 20458")]); // on another computer
    const now = await importStudents(what, shown);
    expect(now?.students.get("10A")).toHaveLength(2);
    expect(await inFile("10A")).toHaveLength(2);
    expect(await importStudents(what, planFor(what, now!))).toBeNull();
    expect(await inFile("10A")).toHaveLength(3);
  });

  it("does nothing while there's a question, or a class can't be read", async () => {
    expect(await run(listOf("10A\nBaker, Benjamin\nClark, Jane\nNaidoo, Liam"))).toBe(false);
    disk.shut = "10B/students.csv";
    const now = await loadClasses();
    expect([...now.students.keys()]).toEqual(["10A"]);
    const what = listOf("Dube, Sipho", { lists: { "||": { into: "10B" } } });
    expect(planFor(what, now)[0].problem).toBe("The students in 10B can't be read just now. Try again in a moment.");
    expect(await run(what)).toBe(false);
  });

  it("saves the classes that it can, and the rest later", async () => {
    disk.failing = "10C/class.md";
    await run(listOf("Class,Surname,Name\n10C,Dube,Sipho\n10D,Evans,Kyle"));
    expect(app().saveError).toEqual({ label: "classes and students" });
    expect(await inFile("10D")).toEqual(["Kyle Evans"]);
    disk.failing = null;
    await app().retrySave();
    expect(app().saveError).toBeNull();
    expect(await classes()).toEqual(["10A", "10B", "10C", "10D"]);
  });
});

describe("Undo", () => {
  it("takes a new class away again, and goes back to the one that was open", async () => {
    await run(listOf(NEW));
    await undo();
    expect(await classes()).toEqual(["10A", "10B"]);
    expect(app()).toMatchObject({ currentClass: "10A", toast: { message: "The import is taken back" } });
    // Nothing is deleted for good, and the name is free again.
    const kept = [...disk.files].filter(([f]) => /^\/data\/\.trash-10C-\d+\/students\.csv$/.test(f));
    expect(kept).toEqual([[expect.anything(), expect.stringMatching(/Sipho,Dube[^]*Kyle,Evans/)]]);
    await run(listOf(NEW));
    expect(await inFile("10C")).toHaveLength(2);
  });

  it("puts everybody back where they were, seats and details too", async () => {
    const files = () => [...disk.files].filter(([path]) => /10[AB]\/(students|seating|class)/.test(path)).sort();
    const before = files();
    await run(listOf(UPDATE, both));
    expect(files()).not.toEqual(before);
    await undo();
    expect((await repo.loadStudents(DIR, "10A")).map((s) => s.id)).toEqual(["ben", "jane", "liam"]);
    expect(await inFile("10A")).toEqual(["Ben Baker", "Jane Clark 20458", "Liam Naidoo 20465"]);
    expect((await seats("10A")).sort()).toEqual(["Main ben d1", "Main jane d3", "Main liam d2", "Test liam d3"]);
    expect(await inFile("10B")).toEqual(["Thabo Mokoena 20480"]);
    expect(await seats("10B")).toEqual(["Main thabo d9"]);
    expect(app().students).toHaveLength(3);
  });

  it("keeps what was changed since: a note, a seat, and a class that has more in it", async () => {
    await run(listOf(UPDATE, both));
    const done = useLastImport.getState().done!;
    await repo.saveStudents(DIR, "10A", (await repo.loadStudents(DIR, "10A")).map((s) => (s.id === "ben" ? { ...s, notes: "New glasses" } : s)));
    await repo.saveSeating(DIR, "10A", [sit("jane", "d2")]);
    await takeBackImport(done);
    expect((await repo.loadStudents(DIR, "10A"))[0]).toMatchObject({ id: "ben", adamNo: "", notes: "New glasses" });
    expect(await seats("10A")).toEqual(["Main jane d2", "Test liam d3"]);

    await run(listOf(NEW));
    const { done: second } = useLastImport.getState();
    await repo.saveSeating(DIR, "10C", [sit(app().students[0].id, "d1")]);
    await takeBackImport(second!);
    expect(await classes()).toContain("10C");
    expect(await inFile("10C")).toEqual([]);
    expect(await seats("10C")).toEqual([]);
    expect(app()).toMatchObject({ currentClass: "10C", students: [] });
  });

  it("works once, and not in another data folder", async () => {
    await run(listOf(NEW));
    const done = useLastImport.getState().done!;
    useApp.setState({ dataDir: "/other" });
    await takeBackImport(done);
    useApp.setState({ dataDir: DIR });
    expect(await classes()).toContain("10C");
    await takeBackImport(done);
    await run(listOf(NEW));
    await takeBackImport(done);
    expect(await classes()).toContain("10C");
  });

  it("says what it couldn't take back", async () => {
    await run(listOf(NEW));
    disk.renameFails = true;
    await undo();
    expect(app().toast?.message).toBe("The import is taken back. 10C is still there, without students");
    expect(await inFile("10C")).toEqual([]);
    expect(app()).toMatchObject({ currentClass: "10A" });
    disk.renameFails = false;

    await run(listOf(UPDATE));
    await repo.renameClass(DIR, "10A", "10X");
    await undo();
    expect(app().toast?.message).toBe("The import is taken back. Not in 10A, which can't be found any more");
  });
});

describe("with a data folder in Google Drive", () => {
  useSettings();
  const there = (cls: string) => drive.files.get(`${REAL}/classes/${cls}/students.csv`) ?? "";
  const lists = "Class,Surname,Name\n10C,Dube,Sipho\n10D,Evans,Kyle";

  it("sends an import there, and its Undo", async () => {
    await open();
    await run(listOf(lists));
    await app().sendNow();
    expect(there("10C")).toContain("Dube");
    await undo();
    await app().sendNow();
    expect(app().classes.map((c) => c.name)).toEqual(["10A", "11B"]);
    expect([...drive.files.keys()].filter((f) => f.includes("/10C/") || f.includes("/10D/"))).toEqual([]);
    // Nor do they come back at the next start, with a message that something is missing.
    await close();
    await launch();
    expect(app().classes.map((c) => c.name)).toEqual(["10A", "11B"]);
    expect(app().notices).toEqual([]);
  });

  it("imports a class again under a name that was taken back", async () => {
    await newComputer();
    await launch();
    await run(listOf(lists));
    await undo();
    await run(listOf(lists));
    await app().sendNow();
    expect(there("10D")).toContain("Evans");
    expect(app().notices).toEqual([]);
  });
});
