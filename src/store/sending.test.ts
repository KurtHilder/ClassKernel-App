import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getFS } from "../lib/fs";
import { changedFiles, localPaths, readSession, readSource } from "../lib/offline";
import * as repo from "../lib/repo";
import { currentTimeZone, setTimeZone } from "../lib/time";
import { sendTiming, useApp } from "./appStore";
import { REAL, app, atStep, beforeRead, close, disk, everywhere, hide, inFiles, onScreen, open, sent, type, typeThere, useSettings } from "./testFolder";

// Sending to a synced folder takes a while, and the teacher goes on working
// meanwhile, here or on another computer. Whatever step of a send a mark is
// typed at, no mark may be lost. So here one is typed at each step in turn.

it.each([
  ["with nothing waiting here", () => {}, "5+2=7"],
  ["with a mark waiting here, for the same student", () => type("ben", 2, 4), "5+4=9"],
])("loses no mark, whichever step of a send another is typed at (%s)", { timeout: 60_000 }, async (_, before, ben) => {
  for (let step = 1; ; step++) {
    await open();
    before();
    typeThere("10A", "ben", 1, 5);
    const typed = atStep(step, () => type("harry", 2, 3));
    await app().sendNow();
    if (!typed()) return expect(step).toBeGreaterThan(100);
    const when = `typed at step ${step}`;
    expect(onScreen().harry, when).toBe("2+3=5");
    await getFS().flush();
    const waiting = (await changedFiles(await localPaths())).length > 0;
    expect(app().folderStatus, when).toMatchObject({ pending: waiting });
    // By the next pause, both computers' marks are everywhere.
    await app().sendNow();
    await everywhere({ harry: "2+3=5", amy: "2+2=4", ben }, when);
  }
});

it("loses no mark another computer sends during a send, whichever read of the data folder that is before", { timeout: 60_000 }, async () => {
  for (let step = 1; ; step++) {
    await open();
    type("ben", 2, 4);
    typeThere("10A", "ben", 1, 5);
    const isTyped = beforeRead(step, () => typeThere("10A", "harry", 2, 3));
    await app().sendNow();
    if (!isTyped()) return expect(step).toBeGreaterThan(20);
    await app().sendNow();
    await everywhere({ harry: "2+3=5", amy: "2+2=4", ben: "5+4=9" }, `sent before read ${step}`);
  }
});

it("lists a mark changed on both computers, also if the data folder goes away before the rest is sent", async () => {
  await open();
  type("ben", 1, 3);
  typeThere("10A", "ben", 1, 5);
  const { writeAtomic } = disk;
  disk.writeAtomic = async (path, ...rest) => {
    // The mark is there by now, his total isn't.
    if (path === `${REAL}/classes/10A/marks.csv`) await disk.rename(REAL, `${REAL}-gone`);
    return writeAtomic.call(disk, path, ...rest);
  };
  await app().sendNow();
  expect(app().folderStatus).toMatchObject({ driveAway: true, pending: true });
  expect(app().syncReport?.clashes.map(({ clash }) => [clash.ours, clash.theirs])).toEqual([["3", "5"]]);
});

it("shows a class with what came in for it, also if that came while the class was being read", async () => {
  await open();
  typeThere("11B", "ben", 1, 5);
  // Its marks are read before the send, and its students only once that's done.
  const { copy } = await localPaths();
  const { readTextIfExists } = disk;
  let sent: Promise<void> | undefined;
  disk.readTextIfExists = async (path) => {
    const text = await readTextIfExists.call(disk, path);
    if (path === `${copy}/classes/11B/students.csv`) await sent;
    return text;
  };
  const opened = app().openClass("11B");
  sent = app().sendNow();
  await opened;
  expect(onScreen()).toEqual({ harry: "2+2=4", amy: "2+2=4", ben: "5+2=7" });
});

describe("when Google Drive doesn't show the open class for a moment", () => {
  it.each([
    ["its files", (rel: string) => rel.startsWith("classes/10A/")],
    ["the file with the marks", (rel: string) => rel === "classes/10A/question_marks.csv"],
    ["nearly everything", (rel: string) => rel !== "behaviours.csv"],
  ])("a mark waiting here stays on screen, and goes once it's shown again (%s)", async (_, which) => {
    await open();
    type("harry", 2, 3);
    const show = hide(which);
    await app().sendNow();
    expect(app()).toMatchObject({ currentClass: "10A", syncReport: null, folderStatus: { pending: true } });
    expect(app().folderStatus).toHaveProperty("failed", expect.arrayContaining([expect.objectContaining({ file: "classes/10A/question_marks.csv" })]));
    expect(app().toast?.message).toMatch(/^Not everything could be sent yet \(classes\/10A\//);
    expect(onScreen().harry).toBe("2+3=5");
    show();
    await app().sendNow();
    await everywhere({ harry: "2+3=5", amy: "2+2=4", ben: "2+2=4" }, "shown again");
  });
});

it("opens another class when the open one was renamed on another computer, and saves nothing in the old one", async () => {
  await open();
  await disk.writeAtomic(`${REAL}/classes/10A/students.csv`, "id,first_name,last_name\r\nharry,Harry,Baker\r\n");
  await app().sendNow();
  await disk.rename(`${REAL}/classes/10A`, `${REAL}/classes/10A Physics`);
  await app().sendNow();
  expect(app().classes.map((c) => c.name)).toEqual(["10A Physics", "11B"]);
  expect(app()).toMatchObject({ currentClass: "10A Physics", syncReport: null });
  expect(app().toast?.message).toBe("The class 10A was renamed or removed on another computer");
  type("harry", 2, 3);
  await app().sendNow();
  const { copy } = await localPaths();
  for (const dir of [copy, REAL]) {
    expect([...disk.files.keys()].filter((path) => path.startsWith(`${dir}/classes/10A/`))).toEqual([]);
    expect(disk.files.get(`${dir}/classes/10A Physics/question_marks.csv`)).toContain("t1,harry,2,3,");
  }
});

describe("when the open class has been missing for ten minutes", () => {
  beforeEach(() => void vi.useFakeTimers({ toFake: ["Date"] }));
  afterEach(() => void vi.useRealTimers());
  const its = (rel: string) => rel.startsWith("classes/10A/");
  /** The class that's open after a send so many minutes later. */
  const openAfter = async (minutes: number) => {
    vi.setSystemTime(Date.now() + minutes * 60_000);
    await app().sendNow();
    return app().currentClass;
  };

  it("takes it as removed, if the data folder was in reach all the time", async () => {
    await open();
    await disk.writeAtomic(`${REAL}/classes/10B/class.md`, "---\nname: 10B\narchived: true\n---\n");
    hide(its);
    expect(await openAfter(0)).toBe("10A");
    await disk.rename(REAL, `${REAL}-gone`);
    expect(await openAfter(6)).toBe("10A");
    await disk.rename(`${REAL}-gone`, REAL);
    expect(await openAfter(6)).toBe("10A");
    expect(await openAfter(9)).toBe("10A");
    // The first one that isn't archived.
    expect(await openAfter(1)).toBe("11B");
    expect(app().classes.map((c) => c.name)).toEqual(["10B", "11B"]);
    expect(app().toast?.message).toBe("The class 10A was renamed or removed on another computer");
  });

  it("doesn't if that was in another data folder, chosen before this one", async () => {
    const OTHER = "H:/My Drive/ClassKernel";
    await open();
    for (const [path, text] of [...disk.files]) if (path.startsWith(`${REAL}/`)) await disk.writeAtomic(path.replace(REAL, OTHER), text);
    hide(its);
    expect(await openAfter(0)).toBe("10A");
    expect(await openAfter(5)).toBe("10A");
    const { snapshot } = disk;
    disk.snapshot = async (...args) => {
      const made = await snapshot.call(disk, ...args);
      hide(its, OTHER);
      return made;
    };
    await app().chooseDataDir(OTHER);
    await expect.poll(() => app().folderStatus, { interval: 1 }).toMatchObject({ kind: "batched", realDir: OTHER, sending: false });
    expect(await openAfter(6)).toBe("10A");
    expect(await openAfter(4)).toBe("11B");
  });
});

it("goes by the time zone chosen on another computer", async () => {
  await open();
  await disk.writeAtomic(`${REAL}/settings.csv`, "key,value\r\ntime_zone,Pacific/Auckland\r\n");
  await app().sendNow();
  expect(currentTimeZone()).toBe("Pacific/Auckland");
  setTimeZone("");
});

describe("with changes sent with every save", () => {
  const settings = useSettings();
  const { saveMs, minuteMs } = sendTiming;
  /** How often a send has begun: it first looks whether the data folder is there. */
  let sends = () => 0;
  beforeEach(async () => {
    settings["classkernel.sendEvery"] = "now";
    sendTiming.saveMs = 10;
    await open();
    const { calls } = vi.spyOn(disk, "readTextIfExists").mock;
    sends = () => calls.filter(([path]) => path === `${REAL}/behaviours.csv`).length;
  });
  afterEach(() => void Object.assign(sendTiming, { saveMs, minuteMs }));
  const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
  const atOnce = () => expect.poll(() => app().folderStatus, { interval: 1 }).toMatchObject({ sending: true, pending: true });

  it("sends a mark by itself in a moment, with what else is saved by then", async () => {
    type("harry", 2, 3);
    await atOnce();
    type("ben", 2, 4);
    await sent();
    await everywhere({ harry: "2+3=5", amy: "2+2=4", ben: "2+4=6" }, "by itself");
    await wait(30);
    expect(sends()).toBe(1);
  });

  it("sends what's saved while it sends as well, whichever step that is at", { timeout: 60_000 }, async () => {
    sendTiming.saveMs = 0;
    for (let step = 1; ; step++) {
      await open();
      type("ben", 2, 4);
      const typed = atStep(step, () => type("harry", 2, 3));
      await expect.poll(() => app().folderStatus, { interval: 1 }).toMatchObject({ sending: false, pending: false, lastSent: expect.any(String) });
      if (!typed()) return expect(step).toBeGreaterThan(50);
      await expect.poll(() => inFiles(REAL), { interval: 1 }).toEqual({ harry: "2+3=5", amy: "2+2=4", ben: "2+4=6" });
      await sent();
      await everywhere({ harry: "2+3=5", amy: "2+2=4", ben: "2+4=6" }, `typed at step ${step}`);
    }
  });

  it("doesn't go on and on about what can't go just now, but does try it again later", async () => {
    const show = hide((rel) => rel === "classes/10A/question_marks.csv");
    type("harry", 2, 3);
    await atOnce();
    await sent();
    await wait(30);
    expect(sends()).toBe(1);
    expect(app().folderStatus).toMatchObject({ pending: true });
    show();
    sendTiming.minuteMs = 5;
    await app().setSendEvery("now");
    await sent();
    await expect.poll(() => inFiles(REAL).harry, { interval: 1 }).toBe("2+3=5");
  });

  it("begins with what's waiting when it's switched on", async () => {
    await app().setSendEvery("2");
    type("harry", 2, 3);
    await getFS().flush();
    await wait(30);
    expect(sends()).toBe(0);
    await app().setSendEvery("now");
    await expect.poll(() => inFiles(REAL).harry, { interval: 1 }).toBe("2+3=5");
  });
});

describe("with changes sent at pauses only", () => {
  const settings = useSettings();
  const { minuteMs } = sendTiming;
  afterEach(() => void (sendTiming.minuteMs = minuteMs));

  it("begins sending every few minutes as soon as that's chosen", async () => {
    settings["classkernel.sendEvery"] = "pauses";
    sendTiming.minuteMs = 1;
    await open();
    type("harry", 2, 3);
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(inFiles(REAL).harry).toBe("2+2=4");
    await app().setSendEvery("2");
    await expect.poll(() => inFiles(REAL).harry, { interval: 1 }).toBe("2+3=5");
  });
});

describe("when this computer is to stop working in its copy", () => {
  const { minuteMs } = sendTiming;
  useSettings();
  beforeEach(open);
  afterEach(() => void (sendTiming.minuteMs = minuteMs));

  it("does so once, however often it's asked", async () => {
    type("ben", 2, 4);
    const { base, session } = await localPaths();
    const removeLocal = vi.spyOn(disk, "removeLocal");
    await Promise.all([app().stopBatching(), app().stopBatching()]);
    expect(app()).toMatchObject({ folderStatus: null, saveError: null });
    await everywhere({ harry: "2+2=4", amy: "2+2=4", ben: "2+4=6" }, "asked twice");
    expect(removeLocal.mock.calls).toEqual([[session], [base]]);
  });

  it("goes on in it if the teacher changes their mind before everything could be sent", async () => {
    sendTiming.minuteMs = 1;
    type("ben", 2, 4);
    const show = hide((rel) => rel === "classes/10A/question_marks.csv");
    await app().setKeepLocalCopy(false);
    await app().setKeepLocalCopy(true);
    show();
    await expect.poll(() => app().folderStatus, { interval: 1 }).toMatchObject({ pending: false });
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(app().folderStatus).toMatchObject({ kind: "batched" });
  });
});

describe("when Google Drive wasn't there yet at the start, and comes back", () => {
  const AWAY = `${REAL}-not-there-yet`;
  /** The app as started again without it: working from this computer's copy, with class 10A on screen. */
  async function openWithoutDrive() {
    await open();
    await close();
    await disk.rename(REAL, AWAY);
    useApp.setState({ folderStatus: { kind: "waiting", realDir: REAL, since: 0, copyAvailable: true } });
    await app().openLocalCopy();
    expect(app()).toMatchObject({ dataDir: REAL, currentClass: "10A", folderStatus: { kind: "copy", realDir: REAL } });
  }

  it.each([
    ["nothing changed there", () => {}, "2+4=6"],
    ["with another mark for the same student there", () => typeThere("10A", "ben", 1, 5), "5+4=9"],
  ])("loses no mark, whichever step another is typed at while this computer's are sent (%s)", { timeout: 60_000 }, async (_, there, ben) => {
    for (let step = 1; ; step++) {
      await openWithoutDrive();
      type("ben", 2, 4);
      await disk.rename(AWAY, REAL);
      there();
      const seen = new Set<string>();
      const stop = useApp.subscribe((s) => seen.add(`${s.folderStatus?.kind}, ${s.currentClass} open`));
      const typed = atStep(step, () => type("harry", 2, 3));
      await app().syncNow();
      await sent();
      if (!typed()) return expect(step).toBeGreaterThan(100);
      const when = `typed at step ${step}`;
      expect(onScreen().harry, when).toBe("2+3=5");
      expect(app().toast?.message, when).toMatch(/^Your data folder is back — this computer's changes are in it/);
      await app().sendNow();
      stop();
      await everywhere({ harry: "2+3=5", amy: "2+2=4", ben }, when);
      // The page stays as it was all along.
      expect([...seen].filter((s) => s !== "copy, 10A open"), when).toEqual(["batched, 10A open"]);
    }
  });

  it("backs the folder up once this computer's changes are in it, and saves meanwhile", async () => {
    await openWithoutDrive();
    type("ben", 2, 4);
    await disk.rename(AWAY, REAL);
    typeThere("10A", "ben", 1, 5);
    const { snapshot } = disk;
    let goOn: (() => void) | undefined;
    disk.snapshot = async (...args) => {
      await new Promise<void>((resolve) => (goOn = resolve));
      return snapshot.call(disk, ...args);
    };
    await app().syncNow();
    await expect.poll(() => goOn, { interval: 1 }).toBeDefined();
    expect(app().toast?.message).toBe("Your data folder is back — this computer's changes are in it, joined with changes made on another computer");
    const { backups, copy } = await localPaths();
    type("harry", 2, 3);
    await expect.poll(() => inFiles(copy).harry, { interval: 1 }).toBe("2+3=5");
    goOn!();
    const copies = () => [...disk.files].filter(([path]) => path.startsWith(`${backups}/`) && path.endsWith("/classes/10A/question_marks.csv")).map(([, text]) => text);
    await expect.poll(copies, { interval: 1 }).toContainEqual(expect.stringContaining("t1,ben,2,4,"));
  });

  it("says so if something can't go yet, and goes on sending it", async () => {
    await openWithoutDrive();
    type("ben", 2, 4);
    await disk.rename(AWAY, REAL);
    const show = hide((rel) => rel === "classes/10A/question_marks.csv");
    await app().syncNow();
    await sent();
    expect(app().toast?.message).toBe("Your data folder is back. Not everything could be sent yet (classes/10A/question_marks.csv) — it's tried again by itself");
    show();
    await app().sendNow();
    await everywhere({ harry: "2+2=4", amy: "2+2=4", ben: "2+4=6" }, "shown again");
  });

  it("goes on trying if it's gone again, quietly", async () => {
    await openWithoutDrive();
    type("ben", 2, 4);
    await disk.rename(AWAY, REAL);
    // There when it's looked for, and gone by the time something is sent.
    atStep(2, () => void disk.rename(REAL, AWAY));
    const message = app().toast?.message;
    await app().syncNow();
    await expect.poll(() => app().folderStatus, { interval: 1 }).toMatchObject({ kind: "batched", sending: false, driveAway: true, pending: true });
    expect(app().toast?.message).toBe(message);
    expect(onScreen().ben).toBe("2+4=6");
    await disk.rename(AWAY, REAL);
    await app().sendNow();
    await everywhere({ harry: "2+2=4", amy: "2+2=4", ben: "2+4=6" }, "back for good");
  });

  describe("in another place", () => {
    const MOVED = "H:/My Drive/ClassKernel";
    const choose = async (path: string, answer: boolean) => {
      const chosen = app().chooseDataDir(path);
      await expect.poll(() => app().dialog ?? app().toast?.message, { interval: 1 }).not.toBe(before);
      if (app().dialog) app().resolveDialog(answer);
      await chosen;
    };
    let before: string | undefined;
    beforeEach(async () => {
      await openWithoutDrive();
      type("ben", 2, 4);
      before = app().toast?.message;
    });

    it("carries on there once the teacher has chosen it", async () => {
      await disk.rename(AWAY, MOVED);
      disk.files.delete(`${MOVED}/classes/11B/assessments.csv`); // not there yet, say
      await choose(MOVED, true);
      await sent();
      expect(app()).toMatchObject({ dataDir: MOVED, currentClass: "10A", syncReport: null });
      expect(app().toast?.message).toBe("Your data folder is back — this computer's changes are in it");
      for (const marks of [onScreen(), inFiles(MOVED), inFiles((await localPaths()).copy)]) expect(marks).toEqual({ harry: "2+2=4", amy: "2+2=4", ben: "2+4=6" });
      // The next start looks for it there too.
      const paths = await localPaths();
      expect([(await readSession(paths))?.realDir, (await readSource(paths))?.realDir]).toEqual([MOVED, MOVED]);
    });

    it("goes on working from the copy if the teacher would rather not", async () => {
      await disk.rename(AWAY, MOVED);
      await choose(MOVED, false);
      expect(app()).toMatchObject({ dataDir: REAL, folderStatus: { kind: "copy" } });
      expect(inFiles(MOVED).ben).toBe("2+2=4");
    });

    // (The first look in the copy is for what's waiting there.)
    it.each([
      ["as it's put right", 2],
      ["as it's read", 3],
    ])("goes on working from the copy if that can't be opened (%s)", async (_, look) => {
      await disk.rename(AWAY, MOVED);
      const { copy } = await localPaths();
      const { listDir } = disk;
      let looks = 0;
      disk.listDir = async (path) => {
        if (path === `${copy}/classes` && ++looks === look) throw new Error("Access is denied. (os error 5)");
        return listDir.call(disk, path);
      };
      await choose(MOVED, true);
      expect(app()).toMatchObject({ dataDir: REAL, currentClass: "10A", folderStatus: { kind: "copy", realDir: REAL } });
      expect(app().toast?.message).toBe("Couldn't copy your changes there — still working from this computer's copy");
      type("harry", 2, 3);
      await getFS().flush();
      for (const marks of [onScreen(), inFiles(copy)]) expect(marks).toEqual({ harry: "2+3=5", amy: "2+2=4", ben: "2+4=6" });
    });

    const OTHER = "H:/My Drive/Last year";
    const makeOther = async () => {
      await repo.ensureDataDir(OTHER);
      await repo.saveClassInfo(OTHER, { name: "9C", year: "9", subject: "PS", room: "", notes: "", archived: false, color: "" });
    };

    it("opens another folder as that is, once nothing is waiting for this one", async () => {
      await openWithoutDrive();
      await makeOther();
      await app().chooseDataDir(OTHER);
      expect(app()).toMatchObject({ dataDir: OTHER, currentClass: "9C", marks: [] });
      expect(app().classes.map((c) => c.name)).toEqual(["9C"]);
      await sent();
      expect((await disk.listDir(`${OTHER}/classes`)).map((e) => e.name)).toEqual(["9C"]);
    });

    it("doesn't send them to a folder with other classes in it", async () => {
      await makeOther();
      const there = () => [...disk.files].filter(([path]) => path.startsWith(OTHER));
      const was = there();
      await choose(OTHER, true);
      expect(app().toast?.message).toMatch(/^That folder doesn't hold your ClassKernel data/);
      expect(app()).toMatchObject({ dataDir: REAL, currentClass: "10A", folderStatus: { kind: "copy" } });
      expect(there()).toEqual(was);
    });
  });
});
