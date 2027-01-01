import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getFS } from "../lib/fs";
import { localPaths, readSource } from "../lib/offline";
import { NO_CHOICES } from "../lib/importPlan";
import * as repo from "../lib/repo";
import { folderTiming, sendWhileHidden, useApp } from "./appStore";
import { importStudents, loadClasses, planFor } from "./importStudents";
import { AT_FIRST, REAL, app, atStep, beforeRead, close, cutShort, disk, everywhere, hide, inFiles, launch, newComputer, onScreen, open, sent, type, typeThere, useSettings } from "./testFolder";

// Google Drive may not show a class's files at the very moment that the app
// wants them. A class must never open without its marks: the next one typed
// would take the place of them all.

const AWAY = `${REAL}-signed-out`;
const itsMarks = (rel: string) => /^classes\/10A\/(question_marks|marks)\.csv$/.test(rel);
const itsFiles = (rel: string) => rel.startsWith("classes/10A/");
const settings = useSettings();
const { takeInMs } = folderTiming;
beforeEach(() => void (folderTiming.lookAgainMs = 1));
afterEach(() => {
  folderTiming.takeInMs = takeInMs;
  vi.useRealTimers();
});

describe.each([
  ["every 2 minutes", "2"],
  ["with every save", "now"],
])("with changes sent %s", (_, every) => {
  beforeEach(() => void (settings["classkernel.sendEvery"] = every));

  describe.each([
    ["its marks", itsMarks],
    ["all its files", itsFiles],
    ["nearly everything", (rel: string) => rel !== "behaviours.csv"],
  ])("a class opens with its marks when Google Drive doesn't show %s", (_, which) => {
    it.each(["before a mark is typed", "before it's sent", "after that"])("at the start, until %s", async (until) => {
      await open();
      await close();
      const show = hide(which);
      await launch();
      expect(app().currentClass).toBe("10A");
      expect(onScreen()).toEqual(AT_FIRST);
      if (until === "before a mark is typed") show();
      type("harry", 2, 3);
      if (until === "before it's sent") show();
      await app().sendNow();
      show();
      await app().sendNow();
      await everywhere({ ...AT_FIRST, harry: "2+3=5" }, until);
    });

    it("later on", async () => {
      await open();
      await app().openClass("11B");
      const show = hide(which);
      await app().openClass("10A");
      expect(onScreen()).toEqual(AT_FIRST);
      type("harry", 2, 3);
      await app().sendNow();
      show();
      await app().sendNow();
      await everywhere({ ...AT_FIRST, harry: "2+3=5" }, "shown again");
    });
  });
});

describe("with no copy kept on this computer", () => {
  const notShown = (cls: string) => `Your data folder isn't showing all of ${cls}'s files just now, so it wasn't opened`;
  /** The first start, and the backup made at it. */
  const start = async () => {
    await newComputer();
    await launch();
    await expect.poll(() => [...disk.files.keys()].filter((path) => path.startsWith(`${REAL}/backups/`)).length, { interval: 1 }).toBeGreaterThan(10);
    await new Promise((resolve) => setTimeout(resolve, 5));
  };
  beforeEach(() => void (settings["classkernel.keepLocalCopy"] = "0"));

  it("opens no class without the marks it had, until they're shown again", async () => {
    await start();
    // Not opened yet since the app started: the backup made then has its files.
    const show = hide((rel) => rel === "classes/11B/marks.csv");
    await app().openClass("11B");
    expect(app()).toMatchObject({ currentClass: "10A", toast: { message: notShown("11B"), actionLabel: "Try again" } });
    show();
    app().toast!.onAction!();
    await expect.poll(() => app().currentClass, { interval: 1 }).toBe("11B");
    expect(onScreen()).toEqual(AT_FIRST);
    // Nor one that was open before.
    const showAgain = hide(itsMarks);
    await app().openClass("10A");
    expect(app()).toMatchObject({ currentClass: "11B", toast: { message: notShown("10A") } });
    showAgain();
    await app().openClass("10A");
    expect(onScreen()).toEqual(AT_FIRST);
  });

  it("opens none at the next start either", async () => {
    await start();
    type("harry", 2, 3);
    await close();
    const show = hide(itsMarks);
    await launch();
    expect(app()).toMatchObject({ currentClass: null, folderStatus: null, toast: { message: notShown("10A") } });
    show();
    await app().openClass("10A");
    expect(onScreen()).toEqual({ ...AT_FIRST, harry: "2+3=5" });
  });

  it("waits a little for them", async () => {
    folderTiming.lookAgainMs = 20;
    await start();
    const show = hide((rel) => rel === "classes/11B/marks.csv");
    const opened = app().openClass("11B");
    setTimeout(show, 10);
    await opened;
    expect(app().currentClass).toBe("11B");
    expect(onScreen()).toEqual(AT_FIRST);
  });

  it("opens the class without them once they've been missing for ten minutes: then they were removed", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    await start();
    const hideThem = () => hide((rel) => /^classes\/11B\/(question_)?marks\.csv$/.test(rel));
    const openLater = async (minutes: number) => {
      vi.setSystemTime(Date.now() + minutes * 60_000);
      await app().openClass("10A");
      await app().openClass("11B");
      return app().currentClass;
    };
    const show = hideThem();
    expect(await openLater(0)).toBe("10A");
    show();
    expect(await openLater(9)).toBe("11B");
    hideThem();
    expect(await openLater(2)).toBe("10A");
    expect(await openLater(9)).toBe("10A");
    expect(await openLater(1)).toBe("11B");
    expect(app().marks).toEqual([]);
  });

  it("opens a new class under the name of one that was deleted in the data folder", async () => {
    await start();
    hide(itsFiles);
    await app().openFolder(REAL, { kind: "data" });
    expect(app().classes.map((c) => c.name)).toEqual(["11B"]);
    const info = { name: "10A", year: "10", subject: "PS", room: "", notes: "", archived: false, color: "" };
    expect(await app().createClass(info)).toBe(true);
    expect(app()).toMatchObject({ currentClass: "10A", students: [], marks: [] });
    // The same with an imported class list.
    hide(itsFiles);
    await app().openFolder(REAL, { kind: "data" });
    const zoe = { key: "1", last: "Adams", first: "Zoe", adamNo: "", gender: "", flags: "", notes: "", id: "" };
    const what = { lists: [{ key: "1", title: "10A", grade: "10", subject: "PS", room: "", students: [zoe] }], choices: NO_CHOICES, isExact: true, openClass: null };
    expect(await importStudents(what, planFor(what, await loadClasses()))).toBeNull();
    expect(app()).toMatchObject({ currentClass: "10A", students: [{ firstName: "Zoe", lastName: "Adams" }], marks: [] });
  });
});

describe("at the first start with a folder", () => {
  /** The first copy made, and everything sent. */
  const settled = async () => {
    await expect.poll(() => app().folderStatus?.kind, { interval: 1 }).toBe("batched");
    await app().sendNow();
  };

  it("loses no mark, whichever step one is typed at while this computer's copy is made", { timeout: 60_000 }, async () => {
    for (let step = 1; ; step++) {
      await newComputer();
      await launch();
      const typed = atStep(step, () => type("harry", 2, 3));
      await settled();
      if (!typed()) return expect(step).toBeGreaterThan(100);
      await app().sendNow();
      await everywhere({ ...AT_FIRST, harry: "2+3=5" }, `typed at step ${step}`);
    }
  });

  it("nor another computer's, whichever look at the folder that comes in before", { timeout: 60_000 }, async () => {
    for (let look = 1; ; look++) {
      await newComputer();
      let cameIn = () => false;
      await launch(() => (cameIn = beforeRead(look, () => typeThere("10A", "ben", 1, 5))));
      type("harry", 2, 3);
      await settled();
      if (!cameIn()) return expect(look).toBeGreaterThan(50);
      await app().sendNow();
      await everywhere({ ...AT_FIRST, harry: "2+3=5", ben: "5+2=7" }, `came in before look ${look}`);
    }
  });

  it("nor those of a class that's opened meanwhile, without the marks that Google Drive doesn't show just then", async () => {
    const MARKS = "classes/11B/question_marks.csv";
    const { session } = await localPaths();
    await newComputer();
    let show = () => {};
    await launch(() => {
      const { writeAtomic } = disk;
      disk.writeAtomic = async (path, text) => {
        await writeAtomic.call(disk, path, text);
        if (path !== session) return;
        // The copy has just been made, with them in it.
        show = hide((rel) => rel === MARKS);
        void app().openClass("11B");
      };
    });
    await settled();
    expect(app()).toMatchObject({ currentClass: "11B", questionMarks: [] });
    type("harry", 2, 3);
    show();
    await app().sendNow();
    expect(app().questionMarks).toHaveLength(6);
    expect(onScreen()).toEqual({ ...AT_FIRST, harry: "2+3=5" });
    expect(disk.files.get(`${REAL}/${MARKS}`)).toBe(disk.files.get(`${(await localPaths()).copy}/${MARKS}`));
  });

  it("sends what was typed meanwhile by itself", async () => {
    await newComputer();
    await launch();
    type("harry", 2, 3);
    await sent();
    await everywhere({ ...AT_FIRST, harry: "2+3=5" }, "by itself");
  });

  it("has a class in the menu that wasn't shown until this computer's copy was made", async () => {
    await newComputer();
    const show = hide((rel) => rel.startsWith("classes/11B/"));
    disk.dirs.delete(`${REAL}/classes/11B`);
    const { snapshot } = disk;
    await launch(() => {
      disk.snapshot = (...args) => {
        show();
        return snapshot.call(disk, ...args);
      };
      expect(disk.files.has(`${REAL}/classes/11B/class.md`)).toBe(false);
    });
    expect(app().classes.map((c) => c.name)).toEqual(["10A"]);
    await expect.poll(() => app().classes.map((c) => c.name), { interval: 1 }).toEqual(["10A", "11B"]);
  });

  it("renames a class in the folder itself, also while this computer's copy is made", async () => {
    await newComputer();
    let goOn = () => {};
    const isSlow = new Promise<void>((resolve) => (goOn = resolve));
    await launch(() => {
      const { snapshot } = disk;
      disk.snapshot = async (...args) => {
        await isSlow;
        return snapshot.call(disk, ...args);
      };
    });
    const renamed = app().renameClass("10A", "10A Physics");
    goOn();
    expect(await renamed).toBe(true);
    await settled();
    for (const dir of [REAL, (await localPaths()).copy]) expect((await disk.listDir(`${dir}/classes`)).map((e) => e.name).sort()).toEqual(["10A Physics", "11B"]);
    expect(app()).toMatchObject({ currentClass: "10A Physics", syncReport: null });
    expect(onScreen()).toEqual(AT_FIRST);
  });

  it("doesn't make a copy without a class's marks: it goes on in the folder, and makes one at the next start", async () => {
    settings["classkernel.keepLocalCopy"] = "0";
    await newComputer();
    await launch();
    await close();
    settings["classkernel.keepLocalCopy"] = "1";
    const show = hide((rel) => rel === "classes/11B/marks.csv");
    await launch();
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(app().folderStatus).toBeNull();
    expect(await readSource(await localPaths())).toBeNull();
    show();
    await close();
    await launch();
    await settled();
    await app().openClass("11B");
    expect(onScreen()).toEqual(AT_FIRST);
  });
});

describe("at any start after that", () => {
  it("shows what was changed on another computer since, before anything is sent", async () => {
    await open();
    await close(() => type("harry", 2, 3));
    typeThere("10A", "ben", 1, 5);
    await launch();
    expect(onScreen()).toEqual({ ...AT_FIRST, harry: "2+3=5", ben: "2+2=4" });
    await sent();
    await everywhere({ ...AT_FIRST, harry: "2+3=5", ben: "5+2=7" }, "joined");
    await close();
    typeThere("10A", "amy", 1, 5);
    let isSent = false;
    await launch(() => {
      const { snapshot } = disk;
      disk.snapshot = (...args) => ((isSent = true), snapshot.call(disk, ...args));
    });
    expect(isSent).toBe(false);
    expect(onScreen()).toEqual({ harry: "2+3=5", ben: "5+2=7", amy: "5+2=7" });
  });

  it("goes by the settings, and by each class's details, as another computer left them", async () => {
    await open();
    await close();
    const details = `${REAL}/classes/10A/class.md`;
    await disk.writeAtomic(details, disk.files.get(details)!.replace("archived: false", "archived: true"));
    await disk.writeAtomic(`${REAL}/settings.csv`, "key,value\r\nreport_teacher,K. Smith\r\n");
    await launch();
    expect(app()).toMatchObject({ currentClass: "11B", classes: [{ archived: true }, { archived: false }], userPrefs: { reportTeacher: "K. Smith" } });
  });

  it("doesn't take the copy of another folder for this one's, or part of it", async () => {
    const OTHER = "H:/My Drive/Last year";
    await open();
    await repo.ensureDataDir(OTHER);
    let isHalfway = false;
    disk.snapshot = async (_dir, _stamp, _keep, copy) => {
      await disk.writeAtomic(`${copy!.to}/classes/10A/marks.csv`, "assessment_id,student_id,mark,comment\r\n");
      isHalfway = true;
      return new Promise(() => {});
    };
    await app().chooseDataDir(OTHER);
    expect(app()).toMatchObject({ dataDir: OTHER, classes: [] });
    await expect.poll(() => isHalfway, { interval: 1 }).toBe(true);
    await launch();
    expect(onScreen()).toEqual(AT_FIRST);
  });

  it("doesn't wait long for a data folder that's slow to answer", async () => {
    folderTiming.takeInMs = 30;
    await open();
    await close();
    typeThere("10A", "ben", 1, 5);
    let answer = () => {};
    const isSlow = new Promise<void>((resolve) => (answer = resolve));
    await launch(() => {
      const { readTextIfExists } = disk;
      disk.readTextIfExists = async (path) => {
        if (itsMarks(path.slice(REAL.length + 1))) await isSlow;
        return readTextIfExists.call(disk, path);
      };
    });
    expect(onScreen()).toEqual(AT_FIRST);
    type("harry", 2, 3);
    answer();
    await app().sendNow();
    await everywhere({ ...AT_FIRST, harry: "2+3=5", ben: "5+2=7" }, "answered after all");
  });

  it("opens the class that was asked for last", async () => {
    await open();
    await close();
    await launch();
    let answer = () => {};
    const isSlow = new Promise<void>((resolve) => (answer = resolve));
    const { listDir } = disk;
    disk.listDir = async (path) => {
      if (path === `${REAL}/classes/11B`) await isSlow;
      return listDir.call(disk, path);
    };
    const first = app().openClass("11B");
    await app().openClass("10A");
    answer();
    await first;
    expect(app().currentClass).toBe("10A");
  });

  it("loses no mark, whichever step one is typed at while the app opens", { timeout: 60_000 }, async () => {
    await open();
    await close(() => type("amy", 2, 3));
    typeThere("10A", "ben", 1, 5);
    const was = new Map(disk.files);
    for (let step = 1; ; step++) {
      disk.files = new Map(was);
      let isOpen = false;
      let wasTyped = false;
      const typeIt = () => {
        type("harry", 2, 3);
        wasTyped = true;
      };
      let typed = () => false;
      await launch(() => (typed = atStep(step, () => isOpen && typeIt())));
      isOpen = true;
      if (typed()) typeIt();
      await app().sendNow();
      if (!typed()) return expect(step).toBeGreaterThan(200);
      expect(wasTyped).toBe(true);
      await app().sendNow();
      await everywhere({ amy: "2+3=5", harry: "2+3=5", ben: "5+2=7" }, `typed at step ${step}`);
    }
  });

  it.each([
    ["empty", ""],
    ["full of nothing", "\0".repeat(50)],
  ])("puts a file right that a power cut left %s in this computer's copy", async (_, damaged) => {
    await open();
    const { copy, base } = await localPaths();
    const marks = "classes/10A/marks.csv";
    cutShort();
    disk.files.set(`${copy}/${marks}`, damaged);
    await launch();
    expect(onScreen()).toEqual(AT_FIRST);
    await app().sendNow();
    await everywhere(AT_FIRST, "with what it last had");
    // The same with that damaged too: then it comes from the data folder again.
    cutShort();
    for (const dir of [copy, base]) disk.files.set(`${dir}/${marks}`, damaged);
    await launch();
    await app().sendNow();
    await everywhere(AT_FIRST, "from the data folder");
    expect(inFiles(copy)).toEqual(AT_FIRST);
  });

  it("asks what to do about a class that was deleted in the data folder, and removes it at once if so", async () => {
    await open();
    await close();
    hide((rel) => rel.startsWith("classes/11B/"));
    await launch();
    await sent();
    expect(app().classes.map((c) => c.name)).toEqual(["10A", "11B"]);
    const { toast } = app();
    expect(toast).toMatchObject({ actionLabel: "Remove now" });
    expect(toast!.message).toBe("11B isn't in your data folder just now. Unless that changes, it goes from this computer too in ten minutes");
    // Said once, unless the teacher sends now to see.
    type("harry", 2, 3);
    await getFS().flush();
    sendWhileHidden();
    await sent();
    expect(inFiles(REAL).harry).toBe("2+3=5");
    await app().openClass("11B");
    await sent();
    expect(app().toast).toBe(toast);
    useApp.setState({ toast: null });
    await app().sendNow();
    expect(app().toast?.message).toBe(toast!.message);
    app().toast!.onAction!();
    await expect.poll(() => app().classes.map((c) => c.name), { interval: 1 }).toEqual(["10A"]);
    expect(app().currentClass).toBe("10A");
  });

  it("gives a data folder that shows none of its classes an hour", async () => {
    await open();
    hide((rel) => rel.startsWith("classes/"));
    await app().sendNow();
    expect(app().toast?.message).toBe("2 classes aren't in your data folder just now. Unless that changes, they go from this computer too in an hour");
    expect(onScreen()).toEqual(AT_FIRST);
  });

  it("shortens behaviour codes that are still longer than three characters, once", async () => {
    await open();
    await close();
    const buttons = `${REAL}/behaviours.csv`;
    const log = `${REAL}/classes/11B/behaviour.csv`;
    const [[, code]] = [...disk.files.get(buttons)!.matchAll(/^([^,\r\n]+),/gm)].slice(1);
    disk.files.set(buttons, disk.files.get(buttons)!.replace(`${code},`, "homework,"));
    disk.files.set(log, `timestamp,student_id,code,note\r\n2026-03-02T08:00:00,harry,homework,\r\n`);
    // Not with the folder out of reach: another computer may have done it by now.
    await launch(() => {
      const stop = useApp.subscribe(({ folderStatus }) => {
        if (folderStatus?.kind !== "batched") return;
        stop();
        void disk.rename(REAL, AWAY);
      });
    });
    await expect.poll(() => app().folderStatus, { interval: 1 }).toMatchObject({ driveAway: true });
    await new Promise((resolve) => setTimeout(resolve, 5));
    expect(app().behaviourCodes[0].code).toBe("homework");
    cutShort();
    await disk.rename(AWAY, REAL);
    await launch();
    await expect.poll(() => app().toast?.message, { interval: 1 }).toMatch(/^Behaviour codes are now 3 characters: /);
    const short = app().behaviourCodes[0].code;
    expect(short.length).toBeLessThanOrEqual(3);
    await app().sendNow();
    for (const file of [buttons, log]) expect(disk.files.get(file)).not.toMatch(/(^|,)homework,/m);
    expect(disk.files.get(log)).toContain(`,${short},`);
  });
});
