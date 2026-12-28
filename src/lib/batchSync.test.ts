import { beforeEach, describe, expect, it, vi } from "vitest";
import { MemFS, getFS, onWorkWrite, setFS, setFolder } from "./fs";
import { parseCsv, stringifyCsv } from "./csv";
import * as repo from "./repo";
import { LocalPaths, changedFiles, localPaths, startOfflineSession } from "./offline";
import { FolderAway, sendChanges } from "./batchSync";

// Sending changes to the data folder in batches: saves land in this
// computer's copy only; sendChanges copies them across, joining changes made
// on another computer at a pause.

const REAL = "G:/My Drive/ClassKernel";
const CLS = "10A";
const ATT = `${REAL}/classes/${CLS}/attendance.csv`;
const NOTES = `${REAL}/classes/${CLS}/class.md`;
let disk: MemFS;
let paths: LocalPaths;
let writes = 0;

const ATT_COLS = ["date", "student_id", "status", "note"];
const att = (...rows: Array<[string, string, string]>) =>
  stringifyCsv(
    rows.map(([date, student_id, status]) => ({ date, student_id, status, note: "" })),
    ATT_COLS,
  );

beforeEach(async () => {
  disk = new MemFS();
  setFS(disk);
  paths = await localPaths();
  await repo.ensureDataDir(REAL);
  await repo.saveClassInfo(REAL, { name: CLS, year: "10", subject: "PS", room: "Lab 3", notes: "", archived: false, color: "" });
  await disk.writeAtomic(ATT, att(["2026-03-09", "s1", "P"]));
  // As at launch: the copy refreshed from the folder, then work moves into it.
  await disk.snapshot(REAL, "2026-03-09_070000", 14, { to: paths.copy, guard: paths.session });
  await startOfflineSession(paths, REAL);
  writes = 0;
  onWorkWrite(() => writes++);
  setFolder(REAL, null, paths.copy);
});

/** What the data folder itself holds (not the app's view of it). */
const onDrive = (path: string) => disk.readTextIfExists(path);

/**
 * Make reading some files fail, as on Windows: a file that isn't UTF-8 text
 * (desktop.ini, a PDF, Excel's ~$ lock file) can't be read as text, and a CSV
 * open in Excel is locked. Returns a function that lifts it.
 */
function refuseReads(refused: (path: string) => boolean, why = "stream did not contain valid UTF-8"): () => void {
  const { readText, readTextIfExists } = disk;
  disk.readText = (path) => (refused(path) ? Promise.reject(new Error(`${path}: ${why}`)) : readText.call(disk, path));
  disk.readTextIfExists = (path) => (refused(path) ? Promise.reject(new Error(`${path}: ${why}`)) : readTextIfExists.call(disk, path));
  return () => {
    disk.readText = readText;
    disk.readTextIfExists = readTextIfExists;
  };
}

/** Do something else than write a file, until the function this returns is called. */
function insteadOfWriting(path: string, what: () => Promise<void> | void): () => void {
  const { writeAtomic } = disk;
  disk.writeAtomic = async (to, ...rest) => (to === path ? what() : writeAtomic.call(disk, to, ...rest));
  return () => (disk.writeAtomic = writeAtomic);
}
const locked = () => {
  throw new Error("The process cannot access the file because it is being used by another process. (os error 32)");
};

/** Do something once, just after a file has been read. */
function afterReading(path: string, what: () => void) {
  const { readTextIfExists } = disk;
  disk.readTextIfExists = async (from) => {
    const text = await readTextIfExists.call(disk, from);
    if (from === path) {
      disk.readTextIfExists = readTextIfExists;
      what();
    }
    return text;
  };
}

const [QUESTIONS, QUESTION_MARKS, MARKS] = ["assessment_questions", "question_marks", "marks"].map((f) => `${REAL}/classes/${CLS}/${f}.csv`);
const file = (header: string, rows: string[]) => [header, ...rows, ""].join("\r\n");
/** Test t1's questions ("number,id"), Harry's marks for them ("number,mark,id"), his total and a comment. */
const saved = (questions: string[], marks: string[], total: number, comment = ""): Array<[string, string]> => [
  [QUESTIONS, file("assessment_id,q_number,topic,marks,cognitive_level,question_id", questions.map((q) => `t1,${q.replace(",", ",,5,,")}`))],
  [QUESTION_MARKS, file("assessment_id,student_id,q_number,mark,question_id", marks.map((m) => `t1,harry,${m}`))],
  [MARKS, file("assessment_id,student_id,mark,comment", [`t1,harry,${total},${comment}`])],
];
const save = async (fs: { writeAtomic(path: string, text: string): Promise<void> }, files: Array<[string, string]>) => {
  for (const [path, text] of files) await fs.writeAtomic(path, text);
};
/** That these files are the same in the data folder and here, and there's nothing left to send. */
const everywhere = async (files: Array<[string, string]>) => {
  for (const [path, text] of files) {
    expect(await onDrive(path)).toBe(text);
    expect(await getFS().readText(path)).toBe(text);
  }
  expect(await changedFiles(paths)).toEqual([]);
};

describe("saving while changes are sent in batches", () => {
  it("saves to this computer's copy only, and sends just the changed file", async () => {
    await getFS().writeAtomic(ATT, att(["2026-03-09", "s1", "A"]));
    expect(writes).toBe(1);
    expect(await onDrive(ATT)).toContain(",P,");
    expect(await getFS().readText(ATT)).toContain(",A,"); // the app sees its own save

    const report = await sendChanges(paths, REAL, "s1", false);
    expect(report.copied).toEqual([`classes/${CLS}/attendance.csv`]);
    expect(await onDrive(ATT)).toContain(",A,");
    // Nothing left to send.
    expect(await changedFiles(paths)).toEqual([]);
    expect((await sendChanges(paths, REAL, "s2", false)).copied).toEqual([]);
  });

  it("sends a new class's files, folder and all", async () => {
    await repo.saveClassInfo(REAL, { name: "11B", year: "11", subject: "PS", room: "", notes: "", archived: false, color: "" });
    expect(await onDrive(`${REAL}/classes/11B/class.md`)).toBeNull();
    await sendChanges(paths, REAL, "s1", false);
    expect(await onDrive(`${REAL}/classes/11B/class.md`)).toContain("PS");
  });

  it("between pauses, leaves a file changed in both places to wait; at a pause, joins it in both places", async () => {
    await getFS().writeAtomic(ATT, att(["2026-03-09", "s1", "P"], ["2026-03-09", "s2", "L"]));
    // Another computer marks a third student meanwhile.
    await disk.writeAtomic(ATT, att(["2026-03-09", "s1", "P"], ["2026-03-09", "s3", "A"]));

    const readAgain = vi.fn(async () => {});
    const timer = await sendChanges(paths, REAL, "s1", false, readAgain);
    expect(timer.held).toEqual([`classes/${CLS}/attendance.csv`]);
    expect(readAgain).not.toHaveBeenCalled();
    expect(await onDrive(ATT)).not.toContain("s2");

    const pause = await sendChanges(paths, REAL, "s2", true, readAgain);
    expect(pause).toMatchObject({ joined: [`classes/${CLS}/attendance.csv`], held: [], pulled: [] });
    expect(readAgain).toHaveBeenCalledTimes(1);
    for (const text of [await onDrive(ATT), await getFS().readText(ATT)]) {
      expect(text).toContain("s2");
      expect(text).toContain("s3");
    }
    // Both originals are kept.
    expect(await onDrive(`${REAL}/backups/.sync/s2/drive/classes/${CLS}/attendance.csv`)).toContain("s3");
    expect(await onDrive(`${REAL}/backups/.sync/s2/this-computer/classes/${CLS}/attendance.csv`)).toContain("s2");
    expect(await changedFiles(paths)).toEqual([]);
  });

  describe("when one computer takes out a question and the other changes a mark", () => {
    const before = saved(["1,1", "2,2", "3,3"], ["1,4,1", "2,3,2", "3,2,3"], 9);
    const tookOutQ2 = saved(["1,1", "2,3"], ["1,4,1", "2,2,3"], 6);
    const changedQ3 = saved(["1,1", "2,2", "3,3"], ["1,4,1", "2,3,2", "3,5,3"], 12);
    const both = saved(["1,1", "2,3"], ["1,4,1", "2,5,3"], 9);
    const beforeIds = saved(["1,", "2,", "3,"], ["1,4,", "2,3,", "3,2,"], 9);

    it.each([
      ["here", before, tookOutQ2, changedQ3],
      ["there", before, changedQ3, tookOutQ2],
      ["here, in a test from before questions had ids", beforeIds, tookOutQ2, changedQ3],
      ["there, in a test from before questions had ids", beforeIds, changedQ3, tookOutQ2],
    ])("keeps every mark with its question, and the total right, in both places (taken out %s)", async (_, start, here, there) => {
      await save(getFS(), start);
      await sendChanges(paths, REAL, "s1", true); // both computers start from this
      await save(getFS(), here);
      await save(disk, there);
      await sendChanges(paths, REAL, "s2", true);
      await everywhere(both);
    });

    describe("and a question was added on the other computer, whose marks arrive before it does", () => {
      /** Harry's files with Amy's one mark, for question 1, as well. */
      const amyToo = (mark: number, files: Array<[string, string]>) =>
        files.map(([path, text]): [string, string] => [path, text + (path === QUESTIONS ? "" : path === MARKS ? `t1,amy,${mark},\r\n` : `t1,amy,1,${mark},1\r\n`)]);
      const start = saved(["1,1"], ["1,4,1"], 4);
      const added = saved(["1,1", "2,q-a"], ["1,4,1", "2,5,q-a"], 9);

      it("adds them to the total once the question is here", async () => {
        await save(getFS(), amyToo(3, start));
        await sendChanges(paths, REAL, "s1", true);
        await save(getFS(), amyToo(2, start)); // Amy's mark changes here
        await save(disk, amyToo(3, added).slice(1)); // Harry's 5 for question 2 is here, the question isn't yet
        await sendChanges(paths, REAL, "s2", true);
        expect(await onDrive(MARKS)).toContain("t1,harry,4,");
        await save(disk, added.slice(0, 1));
        await sendChanges(paths, REAL, "s3", true);
        await everywhere(amyToo(2, added));
      });

      it("does so on the computer that has the question, too", async () => {
        await save(getFS(), added);
        await sendChanges(paths, REAL, "s1", true);
        await save(disk, saved([], ["1,4,1", ",5,q-a"], 4).slice(1)); // joined on the other before the question arrived there
        await sendChanges(paths, REAL, "s2", true);
        await everywhere(added);
      });
    });
  });

  it("at a pause, takes in a file changed only in the data folder; not before", async () => {
    await disk.writeAtomic(NOTES, (await onDrive(NOTES))!.replace("Lab 3", "Lab 7"));
    expect((await sendChanges(paths, REAL, "s1", false)).pulled).toEqual([]);
    expect(await getFS().readText(NOTES)).toContain("Lab 3");

    const pause = await sendChanges(paths, REAL, "s2", true);
    expect(pause.pulled).toEqual([`classes/${CLS}/class.md`]);
    expect(await getFS().readText(NOTES)).toContain("Lab 7");
    expect(await changedFiles(paths)).toEqual([]);
  });

  it("removes here what was removed in the data folder, but never on a listing that looks incomplete", async () => {
    const tpl = `${REAL}/layouts/Lab/desks.csv`;
    await disk.writeAtomic(tpl, "desk_id\nd1\n");
    await sendChanges(paths, REAL, "s1", true); // taken in
    expect(await getFS().readTextIfExists(tpl)).not.toBeNull();

    await disk.rename(`${REAL}/layouts/Lab`, `${REAL}/layouts/.trash-Lab-1`);
    await sendChanges(paths, REAL, "s2", true);
    expect(await getFS().readTextIfExists(tpl)).toBeNull();

    // A folder that suddenly lists almost nothing (a drive still catching up) empties nothing here.
    await disk.rename(`${REAL}/classes`, `${REAL}/elsewhere`);
    await sendChanges(paths, REAL, "s3", true);
    expect(await getFS().readTextIfExists(ATT)).not.toBeNull();
  });

  it("leaves alone files that aren't ClassKernel's own, in the folder and in the copy", async () => {
    for (const where of [REAL, paths.copy]) {
      await disk.writeAtomic(`${where}/desktop.ini`, "\uFFFE[.ShellClassInfo]");
      await disk.writeAtomic(`${where}/Form F scan.pdf`, "%PDF");
      await disk.writeAtomic(`${where}/classes/${CLS}/~$marks.csv`, "lock");
      await disk.writeAtomic(`${where}/layouts/.trash-Lab-1/desks.csv`, "desk_id\nd1\n");
    }
    refuseReads((path) => /desktop\.ini$|\.pdf$|~\$/.test(path));
    await getFS().writeAtomic(ATT, att(["2026-03-09", "s1", "A"]));
    const report = await sendChanges(paths, REAL, "s1", true);
    expect(report.copied).toEqual([`classes/${CLS}/attendance.csv`]);
    expect(report.failed).toEqual([]);
    expect(report.pulled).toEqual([]);
    expect(await onDrive(ATT)).toContain(",A,");
  });

  it("leaves a file that can't be read just now for next time, and sends the rest", async () => {
    await getFS().writeAtomic(ATT, att(["2026-03-09", "s1", "A"]));
    await getFS().writeAtomic(NOTES, (await getFS().readText(NOTES)).replace("Lab 3", "Lab 7"));
    // Open in Excel on this computer: Windows won't let anything else read it.
    const unlock = refuseReads((path) => path === ATT, "The process cannot access the file because it is being used by another process. (os error 32)");
    const report = await sendChanges(paths, REAL, "s1", true);
    expect(report.copied).toEqual([`classes/${CLS}/class.md`]);
    expect(report.failed).toEqual([{ file: `classes/${CLS}/attendance.csv`, error: expect.stringContaining("os error 32") }]);
    expect(await changedFiles(paths)).toEqual([`classes/${CLS}/attendance.csv`]);

    unlock();
    const next = await sendChanges(paths, REAL, "s2", false);
    expect(next.copied).toEqual([`classes/${CLS}/attendance.csv`]);
    expect(next.failed).toEqual([]);
    expect(await onDrive(ATT)).toContain(",A,");
  });

  it("stops at once if the data folder itself has gone", async () => {
    await getFS().writeAtomic(ATT, att(["2026-03-09", "s1", "A"]));
    await disk.rename(REAL, `${REAL}-gone`);
    await expect(sendChanges(paths, REAL, "s1", true)).rejects.toBeInstanceOf(FolderAway);
    // Still waiting here, not kept aside.
    expect(await changedFiles(paths)).toEqual([`classes/${CLS}/attendance.csv`]);
  });

  it("has nothing left to send once both computers have made the same change", async () => {
    for (const fs of [getFS(), disk]) await fs.writeAtomic(ATT, att(["2026-03-09", "s1", "A"]));
    await sendChanges(paths, REAL, "s1", false);
    expect(await changedFiles(paths)).toEqual([]);
  });

  it("at a pause, gives way to a version in the data folder that can't be joined, and keeps this computer's in the backups", async () => {
    await getFS().writeAtomic(ATT, att(["2026-03-09", "s1", "A"]));
    await disk.writeAtomic(ATT, "");
    const report = await sendChanges(paths, REAL, "s1", true);
    expect(report.keptAside).toEqual([{ file: `classes/${CLS}/attendance.csv`, reason: "the data folder's version is empty" }]);
    expect(await getFS().readText(ATT)).toBe("");
    expect(await onDrive(`${REAL}/backups/.sync/s1/this-computer/classes/${CLS}/attendance.csv`)).toContain(",A,");
  });

  it("at a pause, keeps aside a change to a file the data folder no longer has", async () => {
    await getFS().writeAtomic(ATT, att(["2026-03-09", "s1", "E"]));
    await disk.rename(`${REAL}/classes/${CLS}`, `${REAL}/classes/10A-renamed`);
    expect((await sendChanges(paths, REAL, "s0", false)).keptAside).toEqual([]);
    const report = await sendChanges(paths, REAL, "s1", true);
    expect(report.keptAside.map((k) => k.file)).toEqual([`classes/${CLS}/attendance.csv`]);
    expect(await onDrive(ATT)).toBeNull(); // not re-created
    expect(await onDrive(`${REAL}/backups/.sync/s1/this-computer/classes/${CLS}/attendance.csv`)).toContain(",E,");
  });
});

describe("a class's test files", () => {
  const start = saved(["1,1", "2,2"], ["1,4,1", "2,3,2"], 7);
  const here = saved(["1,1", "2,2"], ["1,4,1", "2,5,2"], 9);
  beforeEach(async () => {
    await save(getFS(), start);
    await sendChanges(paths, REAL, "s0", true); // both computers start from this
    await save(getFS(), here);
  });

  it("wait together, between pauses, once another computer has changed one of them", async () => {
    await save(disk, saved(["1,1", "2,2"], ["1,4,1", "2,3,2"], 7, "Late").slice(2));
    const timer = await sendChanges(paths, REAL, "s1", false);
    expect(timer.held.sort()).toEqual([`classes/${CLS}/marks.csv`, `classes/${CLS}/question_marks.csv`]);
    expect(await onDrive(QUESTION_MARKS)).toBe(start[1][1]);
    await sendChanges(paths, REAL, "s2", true);
    await everywhere(saved(["1,1", "2,2"], ["1,4,1", "2,5,2"], 9, "Late"));
  });

  it.each([
    ["read", () => refuseReads((path) => path === QUESTION_MARKS)],
    ["read, also if it hasn't changed", () => refuseReads((path) => path === QUESTIONS)],
    ["written", () => insteadOfWriting(QUESTION_MARKS, locked)],
  ])("wait together while one of them can't be %s", async (_, lock) => {
    const unlock = lock();
    for (const atPause of [false, true]) {
      expect((await sendChanges(paths, REAL, "s1", atPause)).failed).toHaveLength(1);
      expect(await onDrive(MARKS)).toBe(start[2][1]);
    }
    unlock();
    await sendChanges(paths, REAL, "s2", false);
    await everywhere(here);
  });

  it("are read again if one is saved here while they're joined, and what both computers changed is listed once", async () => {
    await save(disk, saved(["1,1", "2,2"], ["1,4,1", "2,1,2"], 5));
    const later = saved(["1,1", "2,2"], ["1,4,1", "2,2,2"], 6);
    const { writeAtomic } = disk;
    let again = false;
    disk.writeAtomic = async (path, ...rest) => {
      if (path.includes("/backups/.sync/s1/drive/") && !again) {
        again = true;
        void save(getFS(), later);
      }
      return writeAtomic.call(disk, path, ...rest);
    };
    const report = await sendChanges(paths, REAL, "s1", true);
    await everywhere(later);
    expect(report.joined.sort()).toEqual([`classes/${CLS}/marks.csv`, `classes/${CLS}/question_marks.csv`]);
    expect(report.clashes.map(({ clash }) => [clash.ours, clash.theirs])).toEqual([["2", "1"]]);
  });

  it("keeps one aside once, also if it's saved again meanwhile", async () => {
    await disk.writeAtomic(MARKS, "");
    const { writeAtomic } = disk;
    let again = false;
    disk.writeAtomic = async (path, ...rest) => {
      if (path.includes("/backups/.sync/s1/this-computer/") && !again) {
        again = true;
        void save(getFS(), saved(["1,1", "2,2"], ["1,4,1", "2,2,2"], 6));
      }
      return writeAtomic.call(disk, path, ...rest);
    };
    expect((await sendChanges(paths, REAL, "s1", true)).keptAside).toHaveLength(1);
  });

  it("stay here when the data folder shows only one of them for a moment", async () => {
    await sendChanges(paths, REAL, "s1", true);
    for (const path of [...disk.files.keys()]) if (path.startsWith(REAL) && ![MARKS, `${REAL}/behaviours.csv`].includes(path)) disk.files.delete(path);
    await save(disk, saved([], [], 9, "Late").slice(2));
    await sendChanges(paths, REAL, "s2", true);
    for (const [path, text] of saved(["1,1", "2,2"], ["1,4,1", "2,5,2"], 9, "Late")) expect(await getFS().readText(path)).toBe(text);
  });

  it("wait while another computer goes on saving them", async () => {
    const { readTextIfExists } = disk;
    let first = 4;
    disk.readTextIfExists = async (path) => {
      const text = await readTextIfExists.call(disk, path);
      if (path === QUESTION_MARKS) await disk.writeAtomic(path, start[1][1].replace("1,4,1", `1,${(first = first === 1 ? 2 : 1)},1`));
      return text;
    };
    const report = await sendChanges(paths, REAL, "s1", true);
    expect(report.joined).toEqual([]);
    expect(await onDrive(MARKS)).toBe(start[2][1]);
    disk.readTextIfExists = readTextIfExists;
    await sendChanges(paths, REAL, "s2", true);
    await everywhere(saved(["1,1", "2,2"], [`1,${first},1`, "2,5,2"], first + 5));
  });
});

describe("what is saved here while changes are sent", () => {
  const FILE = `classes/${CLS}/attendance.csv`;
  /** The register as the app has it in memory. It saves it as a whole. */
  let register: Record<string, string>;
  const readRegister = async () => {
    register = Object.fromEntries(parseCsv(await getFS().readText(ATT)).map((r) => [r.student_id, r.status]));
  };
  const registerOf = (statuses: Record<string, string>) => att(...Object.entries(statuses).map(([s, status]): [string, string, string] => ["2026-03-09", s, status]));
  const tap = (student: string, status: string) => {
    register[student] = status;
    return getFS().writeAtomic(ATT, registerOf(register));
  };
  beforeEach(readRegister);

  it("is joined at the next pause with what came in, if the app hadn't read that yet", async () => {
    await disk.writeAtomic(ATT, registerOf({ s1: "P", s2: "L" }));
    await sendChanges(paths, REAL, "s1", true, async () => {
      await tap("s1", "A"); // s2 isn't in the register yet
      await readRegister();
    });
    expect(await changedFiles(paths)).toEqual([FILE]);
    await sendChanges(paths, REAL, "s2", true, readRegister);
    expect(register).toEqual({ s1: "A", s2: "L" });
    await everywhere([[ATT, registerOf(register)]]);
  });

  it("goes on from what the app has if that can't read what came in, which it does at the next pause", async () => {
    await tap("s1", "A");
    await disk.writeAtomic(ATT, registerOf({ s1: "L", s2: "P" }));
    const report = await sendChanges(paths, REAL, "s1", true, () => Promise.reject(new Error("disk error")));
    expect(report.failed).toEqual([{ file: FILE, error: "disk error" }]);
    expect(report.clashes.map((c) => c.file)).toEqual([FILE]); // in the data folder they're joined by now
    expect(await getFS().readText(ATT)).toBe(registerOf({ s1: "A" }));
    await tap("s1", "E");
    await sendChanges(paths, REAL, "s2", true, readRegister);
    expect(register).toEqual({ s1: "E", s2: "P" });
  });

  it("isn't listed as joined if that got to neither place", async () => {
    await tap("s1", "A");
    await disk.writeAtomic(ATT, registerOf({ s1: "L", s2: "P" }));
    insteadOfWriting(ATT, locked);
    const report = await sendChanges(paths, REAL, "s1", true, () => Promise.reject(new Error("disk error")));
    expect(report).toMatchObject({ joined: [], clashes: [] });
  });

  it("goes with the same send at a pause, if its file hasn't changed there, and the app needn't read anything", async () => {
    afterReading(`${paths.base}/${FILE}`, () => void tap("s1", "A"));
    const readAgain = vi.fn(readRegister);
    await sendChanges(paths, REAL, "s1", true, readAgain);
    await everywhere([[ATT, registerOf({ s1: "A" })]]);
    expect(readAgain).not.toHaveBeenCalled();
  });

  it("waits if the data folder doesn't show its file just then", async () => {
    const there = (await onDrive(ATT))!;
    disk.files.delete(ATT);
    afterReading(`${paths.base}/${FILE}`, () => void tap("s1", "A"));
    expect(await sendChanges(paths, REAL, "s1", true, readRegister)).toMatchObject({ keptAside: [], failed: [] });
    expect(await changedFiles(paths)).toEqual([FILE]);
    await disk.writeAtomic(ATT, there);
    await sendChanges(paths, REAL, "s2", false);
    await everywhere([[ATT, registerOf({ s1: "A" })]]);
  });
});

it("lists what was joined by the time the data folder went away, and the rest once it's back", async () => {
  // Two files with a value changed on both computers.
  const files = [ATT, `${REAL}/classes/11B/attendance.csv`];
  for (const path of files) await getFS().writeAtomic(path, att(["2026-03-09", "s1", "P"]));
  await sendChanges(paths, REAL, "s0", true);
  for (const path of files) {
    await getFS().writeAtomic(path, att(["2026-03-09", "s1", "A"]));
    await disk.writeAtomic(path, att(["2026-03-09", "s1", "L"]));
  }
  const { writeAtomic } = disk;
  const written: string[] = [];
  disk.writeAtomic = async (path, ...rest) => {
    if (files.includes(path) && written.push(path) === 2) await disk.rename(REAL, `${REAL}-gone`);
    return writeAtomic.call(disk, path, ...rest);
  };
  const away: FolderAway = await sendChanges(paths, REAL, "s1", true).then(() => expect.unreachable(), (e) => e);
  expect(away).toBeInstanceOf(FolderAway);
  const [first, second] = written.map((path) => path.slice(REAL.length + 1));
  expect(away.report!.joined).toEqual([first]);
  expect(away.report!.clashes.map((c) => c.file)).toEqual([first]);

  disk.writeAtomic = writeAtomic;
  await disk.rename(`${REAL}-gone`, REAL);
  expect((await sendChanges(paths, REAL, "s2", true)).clashes.map((c) => c.file)).toEqual([second]);
});
