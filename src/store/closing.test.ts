import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { localPaths } from "../lib/offline";
import { saveBeforeClosing, sendBeforeClosing } from "./appStore";
import { AT_FIRST, REAL, app, atStep, close, cutShort, disk, everywhere, inFiles, launch, newComputer, onScreen, open, type, typeThere, useSettings } from "./testFolder";

// The window closes: whatever was typed until then is there again at the next
// start, and goes to the data folder then if it couldn't any more.

const settings = useSettings();
const AWAY = `${REAL}-signed-out`;

it("loses no mark, whichever step one is typed at while the app closes", { timeout: 60_000 }, async () => {
  for (let step = 1; ; step++) {
    await open();
    type("ben", 2, 4);
    typeThere("10A", "ben", 1, 5);
    const typed = atStep(step, () => type("harry", 2, 3));
    await close();
    if (!typed()) return expect(step).toBeGreaterThan(100);
    const when = `typed at step ${step}`;
    await launch();
    expect(onScreen().harry, when).toBe("2+3=5");
    await app().sendNow();
    await everywhere({ amy: "2+2=4", harry: "2+3=5", ben: "5+4=9" }, when);
  }
});

it.each([
  ["with changes sent every 2 minutes", {}],
  ["with changes sent with every save", { "classkernel.sendEvery": "now" }],
  ["with no copy kept", { "classkernel.keepLocalCopy": "0" }],
])("keeps the very last mark: %s", async (_, set) => {
  Object.assign(settings, set);
  await newComputer();
  await launch();
  await expect.poll(() => app().currentClass, { interval: 1 }).toBe("10A");
  // A real disk takes a moment.
  const { writeAtomic } = disk;
  disk.writeAtomic = async (path, text) => {
    await new Promise((resolve) => setTimeout(resolve, 2));
    return writeAtomic.call(disk, path, text);
  };
  await close(() => type("harry", 2, 3));
  await launch();
  expect(onScreen()).toEqual({ ...AT_FIRST, harry: "2+3=5" });
});

describe("while this computer's first copy is being made", () => {
  it("doesn't wait for that: a mark goes straight to the data folder", async () => {
    await newComputer();
    let isAsked = false;
    await launch(() => {
      disk.snapshot = () => ((isAsked = true), new Promise(() => {}));
    });
    await expect.poll(() => isAsked, { interval: 1 }).toBe(true);
    type("harry", 2, 3);
    await close(() => type("ben", 2, 4));
    expect(inFiles(REAL)).toEqual({ ...AT_FIRST, harry: "2+3=5", ben: "2+4=6" });
    await launch();
    expect(onScreen()).toEqual({ ...AT_FIRST, harry: "2+3=5", ben: "2+4=6" });
  });

  it("loses no mark, whichever step the app closes at", { timeout: 60_000 }, async () => {
    for (let step = 1; ; step++) {
      await newComputer();
      await launch();
      type("ben", 2, 4);
      let closing: Promise<void> | undefined;
      const isClosed = atStep(step, () => (closing = close(() => type("harry", 2, 3))));
      await expect.poll(() => isClosed() || app().folderStatus?.kind === "batched", { interval: 1 }).toBe(true);
      if (!isClosed()) return expect(step).toBeGreaterThan(80);
      await closing;
      const when = `closed at step ${step}`;
      await launch();
      expect(onScreen(), when).toEqual({ ...AT_FIRST, harry: "2+3=5", ben: "2+4=6" });
      await expect.poll(() => app().folderStatus?.kind, { interval: 1 }).toBe("batched");
      await app().sendNow();
      await everywhere({ ...AT_FIRST, harry: "2+3=5", ben: "2+4=6" }, when);
    }
  });
});

describe("waits for a save that has more than one step", () => {
  const save = () => {
    void app().setReportComment("harry", "A good term.");
    void app().updateClassInfo({ ...app().classes[0], notes: "Lab book checks on Friday" });
  };

  it("and sends it", async () => {
    await open();
    const { readTextIfExists } = disk;
    disk.readTextIfExists = async (path) => {
      if (path.endsWith("/report_comments.csv")) await new Promise((resolve) => setTimeout(resolve, 10));
      return readTextIfExists.call(disk, path);
    };
    save();
    await close();
    expect(disk.files.get(`${REAL}/classes/10A/report_comments.csv`)).toContain("A good term.");
    expect(disk.files.get(`${REAL}/classes/10A/class.md`)).toContain("Lab book checks on Friday");
  });

  it("also at the very end", async () => {
    await open();
    await close(save);
    await launch();
    expect(app()).toMatchObject({ reportComments: { harry: "A good term." }, classes: [{ notes: "Lab book checks on Friday" }, {}] });
  });
});

describe("with Google Drive out of reach", () => {
  beforeEach(open);
  afterEach(() => void vi.useRealTimers());

  it("closes, and sends what's waiting at the next start", async () => {
    type("harry", 2, 3);
    await disk.rename(REAL, AWAY);
    await close(() => type("ben", 2, 4));
    await disk.rename(AWAY, REAL);
    expect(inFiles(REAL)).toEqual(AT_FIRST);
    await launch();
    expect(onScreen()).toEqual({ ...AT_FIRST, harry: "2+3=5", ben: "2+4=6" });
    await app().sendNow();
    await everywhere({ ...AT_FIRST, harry: "2+3=5", ben: "2+4=6" }, "at the next start");
  });

  it("closes in ten seconds when the folder doesn't answer at all, with every mark kept", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout"] });
    const { readTextIfExists } = disk;
    let isHanging = false;
    disk.readTextIfExists = async (path) => {
      // It answers when it's asked whether it's there, and then no more.
      if (isHanging && path.startsWith(REAL)) return new Promise(() => {});
      isHanging ||= path.startsWith(REAL);
      return readTextIfExists.call(disk, path);
    };
    type("harry", 2, 3);
    let isDone = false;
    const sending = sendBeforeClosing().then(() => (isDone = true));
    await vi.advanceTimersByTimeAsync(9_900);
    expect(isDone).toBe(false);
    await vi.advanceTimersByTimeAsync(200);
    await sending;
    type("ben", 2, 4);
    await saveBeforeClosing();
    const { copy } = await localPaths();
    expect(inFiles(copy)).toEqual({ ...AT_FIRST, harry: "2+3=5", ben: "2+4=6" });
    cutShort();
  });
});
