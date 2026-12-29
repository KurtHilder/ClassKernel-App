import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MemFS, getFS, onWorkWrite, setFS, setFolder } from "./fs";
import { parseCsv, stringifyCsv } from "./csv";
import * as repo from "./repo";
import { LocalPaths, changedFiles, localPaths, startOfflineSession } from "./offline";
import { FolderAway, Missing, countAsRemoved, sendChanges, takeInFirst } from "./batchSync";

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
    await disk.writeAtomic(ATT, att()); // only its column names
    const report = await sendChanges(paths, REAL, "s1", true);
    expect(report.keptAside).toEqual([{ file: `classes/${CLS}/attendance.csv`, reason: "the data folder's version is empty" }]);
    expect(await getFS().readText(ATT)).toBe(att());
    expect(await onDrive(`${REAL}/backups/.sync/s1/this-computer/classes/${CLS}/attendance.csv`)).toContain(",A,");
  });
});

describe.each([
  ["empty", ""],
  ["full of zero bytes", "\0".repeat(64)],
])("a file that's %s in the data folder", (_, blank) => {
  const rel = `classes/${CLS}/attendance.csv`;
  const start = att(["2026-03-09", "s1", "P"]);
  const here = att(["2026-03-09", "s1", "A"]);

  it("isn't taken in, and is listed", async () => {
    await disk.writeAtomic(ATT, blank);
    await takeInFirst(paths, REAL, CLS, Date.now() + 1000);
    const report = await sendChanges(paths, REAL, "s1", true);
    expect(report.emptied).toEqual([rel]);
    expect([report.pulled, report.keptAside, report.failed]).toEqual([[], [], []]);
    expect(await getFS().readText(ATT)).toBe(start);
  });

  it("doesn't take the place of what was changed here, and that waits", async () => {
    await getFS().writeAtomic(ATT, here);
    await disk.writeAtomic(ATT, blank);
    for (const atPause of [false, true]) {
      expect((await sendChanges(paths, REAL, "s1", atPause)).emptied).toEqual([rel]);
      expect(await getFS().readText(ATT)).toBe(here);
      expect(await onDrive(ATT)).toBe(blank);
      expect(await changedFiles(paths)).toEqual([rel]);
    }
    // It was only on its way.
    await disk.writeAtomic(ATT, start);
    expect((await sendChanges(paths, REAL, "s2", true)).emptied).toEqual([]);
    expect(await onDrive(ATT)).toBe(here);
  });

  it.each([
    ["as it was", start],
    ["with what was changed here", here],
  ])("is put back %s once the teacher says so", async (_, text) => {
    await getFS().writeAtomic(ATT, text);
    await disk.writeAtomic(ATT, blank);
    const report = await sendChanges(paths, REAL, "s1", true, undefined, undefined, new Set([rel]));
    expect([report.emptied, report.failed]).toEqual([[], []]);
    for (const fs of [getFS(), disk]) expect(await fs.readText(ATT)).toBe(text);
    expect(await changedFiles(paths)).toEqual([]);
  });

  it("gets what's new here if it never had anything", async () => {
    const notes = `${REAL}/classes/${CLS}/notes.csv`;
    await disk.writeAtomic(notes, blank);
    await getFS().writeAtomic(notes, "id,text\r\nn1,Hello\r\n");
    const report = await sendChanges(paths, REAL, "s1", true);
    expect(report.emptied).toEqual([]);
    expect(await onDrive(notes)).toContain("Hello");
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
    await disk.writeAtomic(MARKS, start[2][1].split("\r\n")[0]); // only its column names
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

describe("what the data folder doesn't show", () => {
  const INFO = `classes/${CLS}/class.md`;
  const FILE = `classes/${CLS}/attendance.csv`;
  const LIST = `${REAL}/classes/${CLS}/students.csv`;
  const missing: Missing = new Map();
  beforeEach(async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    missing.clear();
    // Other classes, so that this one is a small part of the folder.
    for (const cls of [CLS, "11B", "12C", "12D"]) {
      await disk.writeAtomic(`${REAL}/classes/${cls}/students.csv`, `id,first_name\r\n${cls}-1,Harry\r\n`);
      await disk.writeAtomic(`${REAL}/classes/${cls}/bathroom.csv`, "date,student_id\r\n");
    }
    await pause();
  });
  afterEach(() => vi.useRealTimers());

  const send = (atPause: boolean, minutesLater = 0) => {
    vi.setSystemTime(Date.now() + minutesLater * 60_000);
    return sendChanges(paths, REAL, "s1", atPause, undefined, missing);
  };
  const pause = (minutesLater = 0) => send(true, minutesLater);
  const register = (status: string) => att(["2026-03-09", "s1", status]);
  const aside = () => onDrive(`${REAL}/backups/.sync/s1/this-computer/${FILE}`);
  /** Take what `hidden` names out of the data folder. Returns a function that puts it back. */
  const hide = (hidden: (rel: string) => boolean) => {
    const files = [...disk.files].filter(([path]) => path.startsWith(`${REAL}/`) && hidden(path.slice(REAL.length + 1)));
    for (const [path] of files) disk.files.delete(path);
    return () => files.forEach(([path, text]) => disk.files.set(path, text));
  };
  const ofClass = (rel: string) => rel.startsWith(`classes/${CLS}/`);

  it.each([
    ["a file", (rel: string) => rel === FILE],
    ["a class", ofClass],
    ["nearly everything", (rel: string) => rel !== "behaviours.csv"],
  ])("waits for it, with %s hidden for a moment: a change here goes once it's back", async (_, hidden) => {
    await getFS().writeAtomic(ATT, register("A"));
    const show = hide(hidden);
    for (const later of [0, 2, 5]) {
      expect(await pause(later)).toMatchObject({ keptAside: [], pulled: [], copied: [], failed: [{ file: FILE, error: "it isn't in the data folder just now" }] });
      expect(await send(false, 1)).toMatchObject({ keptAside: [], copied: [], held: [FILE] });
    }
    expect(await changedFiles(paths)).toEqual([FILE]);
    show();
    expect((await send(false)).copied).toEqual([FILE]);
    await everywhere([[ATT, register("A")]]);
  });

  it("joins a change here with what another computer put in its place", async () => {
    await getFS().writeAtomic(ATT, att(["2026-03-09", "s1", "A"]));
    hide((rel) => rel === FILE);
    await pause();
    await disk.writeAtomic(ATT, att(["2026-03-09", "s1", "P"], ["2026-03-09", "s2", "L"]));
    expect(await pause(1)).toMatchObject({ joined: [FILE], clashes: [], keptAside: [] });
    await everywhere([[ATT, att(["2026-03-09", "s1", "A"], ["2026-03-09", "s2", "L"])]]);
  });

  it("leaves it here meanwhile, if nothing waits for it", async () => {
    const show = hide(ofClass);
    expect(await pause()).toMatchObject({ pulled: [], failed: [] });
    expect(await pause(9)).toMatchObject({ pulled: [], failed: [] });
    expect(await getFS().readTextIfExists(ATT)).not.toBeNull();
    show();
    // It has been there since, so the time starts again.
    await pause();
    hide(ofClass);
    await pause(5);
    await pause(5);
    expect(await getFS().readTextIfExists(ATT)).not.toBeNull();
  });

  it("starts the time again too if only a send between pauses saw it there", async () => {
    await getFS().writeAtomic(ATT, register("A"));
    const show = hide((rel) => rel === FILE);
    await pause();
    show();
    await send(false, 5);
    await getFS().writeAtomic(ATT, register("L"));
    hide((rel) => rel === FILE);
    expect((await pause(6)).keptAside).toEqual([]);
  });

  it("doesn't put a new file in a hidden class, which would make its folder a second time", async () => {
    const lessons = `${REAL}/classes/${CLS}/lessons.csv`;
    await getFS().writeAtomic(lessons, "session_id\r\nl1\r\n");
    const show = hide(ofClass);
    await send(false);
    await pause();
    expect(await onDrive(lessons)).toBeNull();
    show();
    await send(false);
    await everywhere([[lessons, "session_id\r\nl1\r\n"]]);
  });

  it("waits with a class's test files if one of them is hidden", async () => {
    const start = saved(["1,1", "2,2"], ["1,4,1", "2,3,2"], 7);
    await save(getFS(), start);
    await pause();
    // A mark is changed here, and a comment on another computer.
    await save(getFS(), saved(["1,1", "2,2"], ["1,4,1", "2,5,2"], 9).slice(1));
    const show = hide((rel) => rel.endsWith("question_marks.csv"));
    await save(disk, saved([], [], 7, "Late").slice(2));
    await pause();
    expect(await onDrive(MARKS)).toBe(saved([], [], 7, "Late")[2][1]);
    expect(await getFS().readText(MARKS)).toBe(saved([], [], 9)[2][1]);
    show();
    await pause();
    await everywhere(saved(["1,1", "2,2"], ["1,4,1", "2,5,2"], 9, "Late"));
  });

  it("takes a class as removed once it's been missing for 10 minutes: gone here too, with a change here kept aside", async () => {
    await getFS().writeAtomic(ATT, register("A"));
    hide(ofClass);
    expect((await pause()).keptAside).toEqual([]);
    expect((await pause(9)).keptAside).toEqual([]);
    expect((await send(false, 2)).keptAside).toEqual([]); // not between pauses
    const report = await pause();
    expect(report.keptAside).toEqual([{ file: FILE, reason: 'the class "10A" was renamed or removed on another computer' }]);
    expect(await aside()).toBe(register("A"));
    expect(await getFS().readTextIfExists(ATT)).toBeNull();
    expect(await getFS().readTextIfExists(LIST)).toBeNull();
    expect((await onDrive(ATT)) ?? (await onDrive(LIST))).toBeNull(); // not re-created
    expect(await changedFiles(paths)).toEqual([]);
    expect(await pause(1)).toMatchObject({ keptAside: [], failed: [] });
  });

  it("says so if only a file was removed", async () => {
    await getFS().writeAtomic(ATT, register("A"));
    hide((rel) => rel === FILE);
    await pause();
    expect((await pause(10)).keptAside).toEqual([{ file: FILE, reason: "it was removed on another computer" }]);
    expect(await getFS().readTextIfExists(LIST)).not.toBeNull();
  });

  const isHere = async (cls: string) => (await getFS().readTextIfExists(`${REAL}/classes/${cls}/students.csv`)) !== null;

  it.each([
    ["most classes", (rel: string) => /^classes\/1[012]/.test(rel), [CLS, "11B", "12C", "12D"]],
    ["a class and the behaviour buttons", (rel: string) => rel === "behaviours.csv" || ofClass(rel), [CLS]],
  ])("takes an hour to take much of the folder as removed: a cloud drive can take long to list it all (%s)", async (_, much, classes) => {
    await getFS().writeAtomic(ATT, register("A"));
    hide(much);
    for (const later of [0, 10, 49]) expect(await pause(later)).toMatchObject({ keptAside: [], pulled: [], missing: { classes, isLot: true } });
    for (const cls of classes) expect(await isHere(cls)).toBe(true);
    expect(await pause(1)).toMatchObject({ keptAside: [{ file: FILE }], missing: { classes: [], isLot: false } });
    for (const cls of classes) expect(await isHere(cls)).toBe(false);
  });

  it("gives the last class ten more minutes when a cloud drive has the rest again", async () => {
    await getFS().writeAtomic(ATT, register("A"));
    const show = hide((rel) => /^classes\/1[012]/.test(rel));
    await pause();
    await pause(30);
    show();
    hide(ofClass);
    for (const later of [0, 9]) expect(await pause(later)).toMatchObject({ keptAside: [], missing: { classes: [CLS], isLot: false } });
    expect((await pause(1)).keptAside.map((k) => k.file)).toEqual([FILE]);
  });

  it("starts the ten minutes again once much of the rest has been missing too", async () => {
    await getFS().writeAtomic(ATT, register("A"));
    hide(ofClass);
    await pause();
    const show = hide((rel) => /^classes\/1[12]/.test(rel));
    await pause(9);
    show();
    for (const later of [2, 9]) expect(await pause(later)).toMatchObject({ keptAside: [], missing: { classes: [CLS], isLot: false } });
    expect((await pause(1)).keptAside.map((k) => k.file)).toEqual([FILE]);
  });

  it("takes classes as removed at once if the teacher says that they were", async () => {
    await getFS().writeAtomic(ATT, register("A"));
    hide((rel) => /^classes\/1[012]/.test(rel));
    const { classes } = (await pause()).missing;
    countAsRemoved(missing, classes.slice(0, 2));
    expect(await pause()).toMatchObject({ keptAside: [{ file: FILE }], missing: { classes: ["12C", "12D"], isLot: true } });
    expect(await Promise.all([CLS, "11B", "12C", "12D"].map(isHere))).toEqual([false, false, true, true]);
    // One made under the name of a removed one is new.
    await disk.writeAtomic(LIST, "id,first_name\r\n10A-9,Amy\r\n");
    await pause();
    hide(ofClass);
    expect((await pause()).missing.classes.sort()).toEqual([CLS, "12C", "12D"]);
    expect(await isHere(CLS)).toBe(true);
  });

  it("names the missing classes, but not a class with only a file missing", async () => {
    hide((rel) => rel === FILE || rel.startsWith("classes/12C/") || rel === "topics.csv");
    expect((await pause()).missing.classes).toEqual(["12C"]);
  });

  it("takes classes removed one by one as removed, down to the last", async () => {
    for (const cls of ["11B", "12C", "12D", CLS]) {
      hide((rel) => rel.startsWith(`classes/${cls}/`));
      await pause();
      await pause(10);
      expect(await getFS().readTextIfExists(`${REAL}/classes/${cls}/students.csv`)).toBeNull();
    }
  });

  it("takes a class as renamed at once if there's a new one with its class list", async () => {
    await getFS().writeAtomic(ATT, register("A"));
    await disk.rename(`${REAL}/classes/${CLS}`, `${REAL}/classes/10A Physics`);
    expect((await send(false)).keptAside).toEqual([]);
    const report = await pause();
    expect(report.keptAside).toEqual([{ file: FILE, reason: 'the class "10A" was renamed or removed on another computer' }]);
    expect(await aside()).toBe(register("A"));
    expect(await getFS().readTextIfExists(`${REAL}/${INFO}`)).toBeNull();
    expect(await onDrive(ATT)).toBeNull(); // not re-created
    expect(await getFS().readText(ATT.replace(CLS, "10A Physics"))).toBe(register("P"));
  });

  it("keeps a change made while a renamed class is taken away aside at the next pause", async () => {
    await disk.rename(`${REAL}/classes/${CLS}`, `${REAL}/classes/10A Physics`);
    afterReading(ATT, () => void getFS().writeAtomic(ATT, register("A")));
    await pause();
    expect(await getFS().readTextIfExists(ATT)).toBe(register("A"));
    expect((await pause(1)).keptAside.map((k) => k.file)).toEqual([FILE]);
    expect(await getFS().readTextIfExists(ATT)).toBeNull();
    expect(await onDrive(ATT)).toBeNull();
  });

  it("keeps a class aside whole, with a file that was new here", async () => {
    await getFS().writeAtomic(`${REAL}/classes/${CLS}/lessons.csv`, "session_id\r\nl1\r\n");
    await disk.rename(`${REAL}/classes/${CLS}`, `${REAL}/classes/10A Physics`);
    expect((await pause()).keptAside.map((k) => k.file)).toEqual([`classes/${CLS}/lessons.csv`]);
    expect([...disk.files.keys()].filter((path) => path.startsWith(`${REAL}/classes/${CLS}/`))).toEqual([]);
    expect(await changedFiles(paths)).toEqual([]);
  });

  it("doesn't take a class for renamed when the one with its class list was there before", async () => {
    await disk.writeAtomic(LIST.replace(CLS, "10A Chemistry"), (await onDrive(LIST))!);
    await pause();
    await getFS().writeAtomic(ATT, register("A"));
    hide(ofClass);
    expect((await pause()).keptAside).toEqual([]);
  });

  it.each([
    ["with other students", "id,first_name\r\n10A-1,Harry\r\n", "id,first_name\r\n9C-1,Harry\r\n"],
    ["without students, if it has none itself", "id,first_name\r\n", "id,first_name\r\n"],
  ])("doesn't take a class for renamed when there's a new one %s", async (_, list, newList) => {
    await disk.writeAtomic(LIST, list);
    await pause();
    await getFS().writeAtomic(ATT, register("A"));
    hide(ofClass);
    await disk.writeAtomic(LIST.replace(CLS, "10A Chemistry"), newList);
    expect((await pause()).keptAside).toEqual([]);
  });
});

describe("what the app waits for before it reads this computer's copy", () => {
  const FILE = `classes/${CLS}/attendance.csv`;
  const TOPICS = "topics.csv";
  const soon = () => Date.now() + 5000;
  /** A file as this computer has it now, and as the data folder last had it: the same, once it's taken in. */
  const here = async (rel: string) => [await getFS().readTextIfExists(`${REAL}/${rel}`), await disk.readTextIfExists(`${paths.base}/${rel}`)];
  const theirs = att(["2026-03-09", "s1", "L"]);

  it("is what's newer in the data folder: a class's files, or those of no class and each class's details", async () => {
    const details = `classes/${CLS}/class.md`;
    for (const rel of [FILE, TOPICS, details, "classes/11B/class.md"]) await disk.writeAtomic(`${REAL}/${rel}`, `new ${rel}`);
    const was = await here(FILE);
    await takeInFirst(paths, REAL, null, soon());
    for (const rel of [TOPICS, details, "classes/11B/class.md"]) expect(await here(rel)).toEqual([`new ${rel}`, `new ${rel}`]);
    expect(await here(FILE)).toEqual(was);
    const another = "classes/11B/attendance.csv";
    await disk.writeAtomic(`${REAL}/${another}`, "new");
    await takeInFirst(paths, REAL, CLS, soon());
    expect(await here(FILE)).toEqual([`new ${FILE}`, `new ${FILE}`]);
    expect(await here(another)).toEqual([null, null]); // there's time for that later
    expect(await changedFiles(paths)).toEqual([]);
  });

  it("isn't what was changed here too, or isn't shown just now: that is for the first send", async () => {
    const [ours, base] = [att(["2026-03-09", "s1", "A"]), await onDrive(ATT)];
    await getFS().writeAtomic(ATT, ours);
    await disk.writeAtomic(ATT, theirs);
    await takeInFirst(paths, REAL, CLS, soon());
    expect(await here(FILE)).toEqual([ours, base]);
    disk.files.delete(ATT);
    await takeInFirst(paths, REAL, CLS, soon());
    expect(await here(FILE)).toEqual([ours, base]);
  });

  it("takes a class's test files in together, or none of them", async () => {
    await save(getFS(), saved(["1,1", "2,2"], ["1,4,1", "2,3,2"], 7));
    await sendChanges(paths, REAL, "s1", true);
    await save(disk, saved(["1,1", "2,2"], ["1,5,1", "2,5,2"], 10));
    const marks = disk.files.get(MARKS)!;
    disk.files.delete(MARKS);
    await takeInFirst(paths, REAL, CLS, soon());
    for (const [path, text] of saved(["1,1", "2,2"], ["1,4,1", "2,3,2"], 7)) expect(await getFS().readText(path)).toBe(text);
    disk.files.set(MARKS, marks);
    // With one of them changed here, it takes a send to join them.
    const questionMarks = await getFS().readText(QUESTION_MARKS);
    await getFS().writeAtomic(QUESTION_MARKS, questionMarks.replace("1,4", "1,3"));
    await takeInFirst(paths, REAL, CLS, soon());
    for (const [path, text] of saved(["1,1", "2,2"], ["1,3,1", "2,3,2"], 7)) expect(await getFS().readText(path)).toBe(text);
    await getFS().writeAtomic(QUESTION_MARKS, questionMarks);
    await takeInFirst(paths, REAL, CLS, soon());
    await everywhere(saved(["1,1", "2,2"], ["1,5,1", "2,5,2"], 10));
  });

  it("ends in time if the data folder is slow to answer, and changes nothing after that", async () => {
    await disk.writeAtomic(ATT, theirs);
    const was = await here(FILE);
    const { readTextIfExists } = disk;
    let answer = () => {};
    disk.readTextIfExists = async (path) => {
      if (path === ATT) await new Promise<void>((resolve) => (answer = resolve));
      return readTextIfExists.call(disk, path);
    };
    const began = Date.now();
    await takeInFirst(paths, REAL, CLS, began + 30);
    expect(Date.now() - began).toBeLessThan(1000);
    answer();
    disk.readTextIfExists = readTextIfExists;
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(await here(FILE)).toEqual(was);
    // Nor does it begin once the time is up.
    await takeInFirst(paths, REAL, CLS, Date.now());
    expect(await here(FILE)).toEqual(was);
  });

  it("goes without it if the data folder can't be read", async () => {
    disk.listDir = () => Promise.reject(new Error("The cloud file provider is not running"));
    await takeInFirst(paths, REAL, CLS, soon());
    expect((await here(FILE))[0]).not.toBeNull();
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
    expect(await sendChanges(paths, REAL, "s1", true, readRegister)).toMatchObject({ keptAside: [], failed: [{ file: FILE }] });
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
