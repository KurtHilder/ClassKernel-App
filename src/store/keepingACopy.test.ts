import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getFS } from "../lib/fs";
import { localPaths } from "../lib/offline";
import { folderTiming, sendTiming, setSimulateMissingFolder, useApp } from "./appStore";
import { AT_FIRST, REAL, app, atStep, close, cutShort, disk, everywhere, hide, inFiles, launch, newComputer, onScreen, open, sent, type, typeThere, useSettings } from "./testFolder";

// "Keep a copy on this computer" switched off: the students' information has
// to leave this computer, all of it, but nothing that the data folder doesn't
// have yet. So what's waiting goes there first, however long that takes.

const AWAY = `${REAL}-signed-out`;
const REMOVED = "This computer's copy and backups removed";
const WAITING = "This computer's latest changes haven't reached your data folder yet — its copy and backups are removed as soon as they have";
const settings = useSettings();
const { minuteMs } = sendTiming;
beforeEach(() => void (sendTiming.minuteMs = 1));
afterEach(() => void (sendTiming.minuteMs = minuteMs));

/** What this computer still has of the data. */
async function here(): Promise<string[]> {
  const { copy, base, backups, session } = await localPaths();
  return [...disk.files.keys()].filter((path) => path === session || [copy, base, backups].some((dir) => path.startsWith(`${dir}/`)));
}
/** The app started as on the desktop: with the folder that this computer remembers. */
async function boot() {
  settings["classkernel.dataDir"] = REAL;
  setSimulateMissingFolder(async () => {});
  await app().boot();
  setSimulateMissingFolder(null);
}
/** That it has none, and works in the data folder itself. */
async function allGone(marks: Record<string, string>) {
  await expect.poll(() => app().folderStatus, { interval: 1 }).toBeNull();
  await expect.poll(here, { interval: 1 }).toEqual([]);
  expect(app().toast?.message).toBe(REMOVED);
  expect([onScreen(), inFiles(REAL)]).toEqual([marks, marks]);
  type("amy", 1, 1);
  await getFS().flush();
  expect(inFiles(REAL)).toEqual({ ...marks, amy: "1+2=3" });
  expect(await here()).toEqual([]);
}

describe("switched off", () => {
  beforeEach(open);

  it("takes the copy and the backups away once what's waiting is in the data folder", async () => {
    type("harry", 2, 3);
    expect((await here()).length).toBeGreaterThan(30);
    await app().setKeepLocalCopy(false);
    await allGone({ ...AT_FIRST, harry: "2+3=5" });
    // It's still known what each class has: one isn't opened without its marks (opening.test.ts).
    const { lookAgainMs } = folderTiming;
    folderTiming.lookAgainMs = 1;
    hide((rel) => rel === "classes/11B/marks.csv");
    await app().openClass("11B");
    expect(app()).toMatchObject({ currentClass: "10A", toast: { actionLabel: "Try again" } });
    folderTiming.lookAgainMs = lookAgainMs;
  });

  it("does so by itself later if Google Drive can't be reached just now, and says so", async () => {
    type("harry", 2, 3);
    await disk.rename(REAL, AWAY);
    await app().setKeepLocalCopy(false);
    expect(app().toast?.message).toBe(WAITING);
    // What's typed meanwhile is kept as well.
    type("harry", 1, 4);
    await getFS().flush();
    expect(inFiles((await localPaths()).copy).harry).toBe("4+3=7");
    await disk.rename(AWAY, REAL);
    await allGone({ ...AT_FIRST, harry: "4+3=7" });
  });

  it("but not in teaching mode, or with a question on screen", async () => {
    await disk.rename(REAL, AWAY);
    await app().setKeepLocalCopy(false);
    for (const busy of [{ focusMode: true }, { focusMode: false, dialog: { kind: "confirm" as const, title: "Sure?" } }]) {
      useApp.setState(busy);
      if (disk.files.has(`${AWAY}/behaviours.csv`)) await disk.rename(AWAY, REAL);
      await new Promise((resolve) => setTimeout(resolve, 20));
      expect(app().folderStatus).toMatchObject({ kind: "batched" });
    }
    useApp.setState({ dialog: null });
    await allGone(AT_FIRST);
  });

  it.each([
    ["with Google Drive there again", true],
    ["with Google Drive still away at first", false],
  ])("does so after the next start if the app was closed before that (%s)", async (_, isBack) => {
    type("harry", 2, 3);
    await disk.rename(REAL, AWAY);
    await app().setKeepLocalCopy(false);
    await close();
    expect((await here()).length).toBeGreaterThan(30);
    sendTiming.minuteMs = minuteMs; // at once, not some minutes later
    if (isBack) await disk.rename(AWAY, REAL);
    cutShort();
    if (isBack) await boot();
    else {
      useApp.setState({ folderStatus: { kind: "waiting", realDir: REAL, since: 0, copyAvailable: true } });
      await app().openLocalCopy();
      expect(onScreen().harry).toBe("2+3=5");
      await disk.rename(AWAY, REAL);
      await app().syncNow();
    }
    await allGone({ ...AT_FIRST, harry: "2+3=5" });
  });

  it("sends and removes what's waiting as the app closes, if it can by then", async () => {
    sendTiming.minuteMs = minuteMs;
    type("harry", 2, 3);
    await disk.rename(REAL, AWAY);
    await app().setKeepLocalCopy(false);
    await disk.rename(AWAY, REAL);
    await close();
    expect(await here()).toEqual([]);
    expect(inFiles(REAL).harry).toBe("2+3=5");
  });

  it("goes on in the copy if it's switched on again before that", async () => {
    type("ben", 2, 4);
    const show = hide((rel) => rel === "classes/10A/question_marks.csv");
    await app().setKeepLocalCopy(false);
    await app().setKeepLocalCopy(true);
    expect(app().toast?.message).toBe("This computer now keeps a copy of your data, and its backups");
    show();
    await expect.poll(() => app().folderStatus, { interval: 1 }).toMatchObject({ pending: false });
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(app().folderStatus).toMatchObject({ kind: "batched" });
    await everywhere({ ...AT_FIRST, ben: "2+4=6" }, "switched on again");
  });

  it("goes on as if nothing happened if it's switched on again at once", async () => {
    const was = await here();
    type("harry", 2, 3);
    const seen = new Set<string | undefined>();
    const stop = useApp.subscribe((s) => seen.add(s.folderStatus?.kind));
    await Promise.all([false, true].map((on) => app().setKeepLocalCopy(on)));
    await sent();
    await app().sendNow();
    stop();
    await everywhere({ ...AT_FIRST, harry: "2+3=5" }, "switched on again");
    expect([...seen]).toEqual(["batched"]);
    expect(await here()).toEqual(expect.arrayContaining(was));
  });

  it("goes by the last of three switches", async () => {
    type("harry", 2, 3);
    await Promise.all([false, true, false].map((on) => app().setKeepLocalCopy(on)));
    await allGone({ ...AT_FIRST, harry: "2+3=5" });
  });

  it.each([
    ["at once", false],
    ["later, once Google Drive is back", true],
  ])("has a whole copy again, whichever step it's switched on again at while the old one goes (%s)", { timeout: 60_000 }, async (_, isAway) => {
    const { copy, base } = await localPaths();
    const files = (dir: string) => [...disk.files.keys()].filter((path) => path.startsWith(`${dir}/`) && !/\/backups\/|\.source\.json$/.test(path)).map((path) => path.slice(dir.length + 1));
    for (let step = 1; ; step++) {
      delete settings["classkernel.keepLocalCopy"];
      await open();
      type("ben", 2, 4);
      if (isAway) {
        await disk.rename(REAL, AWAY);
        await app().setKeepLocalCopy(false);
        expect(app().toast?.message).toBe(WAITING);
        await disk.rename(AWAY, REAL);
      }
      let on: Promise<void> | undefined;
      const isOn = atStep(step, () => (on = app().setKeepLocalCopy(true)));
      if (!isAway) await app().setKeepLocalCopy(false);
      await expect.poll(() => isOn() || app().toast?.message === REMOVED, { interval: 1 }).toBe(true);
      if (!isOn()) return expect(step).toBeGreaterThan(100);
      await on;
      const when = `switched on again at step ${step}`;
      await expect.poll(() => app().folderStatus?.kind, { interval: 1, message: when }).toBe("batched");
      type("harry", 2, 3);
      await app().sendNow();
      await everywhere({ ...AT_FIRST, harry: "2+3=5", ben: "2+4=6" }, when);
      for (const dir of [copy, base]) expect(files(dir).sort(), when).toEqual(files(REAL).sort());
    }
  });

  it("not while the app works from it, with the data folder away", async () => {
    await close();
    await disk.rename(REAL, AWAY);
    useApp.setState({ folderStatus: { kind: "waiting", realDir: REAL, since: 0, copyAvailable: true } });
    await app().openLocalCopy();
    await app().setKeepLocalCopy(false);
    type("harry", 2, 3);
    await getFS().flush();
    expect(inFiles((await localPaths()).copy).harry).toBe("2+3=5");
    await disk.rename(AWAY, REAL);
    await app().syncNow();
    await allGone({ ...AT_FIRST, harry: "2+3=5" });
  });

  it.each(["copy", "base", "backups"] as const)("says so if a file can't be removed just now, and removes the rest at a later start (%s)", async (which) => {
    const { [which]: locked } = await localPaths();
    const NOT_ALL = expect.stringMatching(/^Not all of this computer's copy and backups could be removed/);
    const lock = () => {
      const { removeLocal } = disk;
      disk.removeLocal = async (path) => {
        if (path === locked) throw new Error("The process cannot access the file because it is being used by another process. (os error 32)");
        return removeLocal.call(disk, path);
      };
    };
    lock();
    await app().setKeepLocalCopy(false);
    expect(app().toast).toMatchObject({ message: NOT_ALL });
    expect(new Set((await here()).map((path) => path.slice(0, locked.length)))).toEqual(new Set([locked]));
    typeThere("10A", "ben", 1, 5);
    await close();
    // Still open: the app works in the data folder itself all the same.
    lock();
    await boot();
    expect(app()).toMatchObject({ dataDir: REAL, folderStatus: null, toast: { message: NOT_ALL } });
    expect(onScreen()).toEqual({ ...AT_FIRST, ben: "5+2=7" });
    await close();
    await boot();
    expect(app().toast).toMatchObject({ message: REMOVED });
    expect(await here()).toEqual([]);
    // Not said again at each start.
    await close();
    await boot();
    expect(app().toast).toBeNull();
  });

  it("loses no mark, whichever step one is typed at meanwhile", { timeout: 60_000 }, async () => {
    for (let step = 1; ; step++) {
      delete settings["classkernel.keepLocalCopy"];
      await open();
      type("ben", 2, 4);
      const typed = atStep(step, () => type("harry", 2, 3));
      await app().setKeepLocalCopy(false);
      if (!typed()) return expect(step).toBeGreaterThan(100);
      const when = `typed at step ${step}`;
      await expect.poll(() => app().folderStatus, { interval: 1 }).toBeNull();
      await getFS().flush();
      for (const marks of [onScreen(), inFiles(REAL)]) expect(marks, when).toEqual({ ...AT_FIRST, harry: "2+3=5", ben: "2+4=6" });
      expect(await here(), when).toEqual([]);
    }
  });
});

it("leaves nothing here if it's switched off while the first copy is being made", async () => {
  await newComputer();
  let goOn = () => {};
  await launch(() => {
    const { snapshot } = disk;
    const isSlow = new Promise<void>((resolve) => (goOn = resolve));
    disk.snapshot = async (...args) => {
      await isSlow;
      return snapshot.call(disk, ...args);
    };
  });
  type("harry", 2, 3);
  const switched = app().setKeepLocalCopy(false);
  goOn();
  await switched;
  await allGone({ ...AT_FIRST, harry: "2+3=5" });
});

it("makes a copy when it's switched on, and works in that from then on", async () => {
  settings["classkernel.keepLocalCopy"] = "0";
  await newComputer();
  await launch();
  expect(await here()).toEqual([]);
  type("harry", 2, 3);
  await app().setKeepLocalCopy(true);
  await expect.poll(() => app().folderStatus?.kind, { interval: 1 }).toBe("batched");
  expect(app()).toMatchObject({ currentClass: "10A" });
  type("ben", 2, 4);
  await app().sendNow();
  await everywhere({ ...AT_FIRST, harry: "2+3=5", ben: "2+4=6" }, "switched on");
  expect((await here()).length).toBeGreaterThan(30);
});

it("leaves nothing here, whichever step it's switched off again at while a copy is made", { timeout: 60_000 }, async () => {
  for (let step = 1; ; step++) {
    settings["classkernel.keepLocalCopy"] = "0";
    await newComputer();
    await launch();
    type("harry", 2, 3);
    let off: Promise<void> | undefined;
    const isOff = atStep(step, () => (off = app().setKeepLocalCopy(false)));
    await app().setKeepLocalCopy(true);
    const isMade = () => {
      const { folderStatus } = app();
      return folderStatus?.kind === "batched" && !folderStatus.sending;
    };
    await expect.poll(() => isOff() || isMade(), { interval: 1 }).toBe(true);
    if (!isOff()) return expect(step).toBeGreaterThan(100);
    await off;
    await allGone({ ...AT_FIRST, harry: "2+3=5" });
  }
});

it("starts without the copy, with nothing waiting in it, if it was to be removed before", async () => {
  await open();
  await close();
  settings["classkernel.keepLocalCopy"] = "0";
  settings["classkernel.dataDir"] = REAL;
  const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
  await launch();
  await allGone(AT_FIRST);
  warn.mockRestore();
});
