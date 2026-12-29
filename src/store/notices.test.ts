import { beforeEach, expect, it } from "vitest";
import { getFS } from "../lib/fs";
import { localPaths, readSource } from "../lib/offline";
import * as repo from "../lib/repo";
import { AT_FIRST, REAL, app, close, disk, everywhere, inFiles, launch, newComputer, onScreen, open, sent, type, useSettings } from "./testFolder";

// What the teacher is told about the files: a backup that isn't complete, a
// file that's empty in the data folder, one that can't be read, and values that
// someone left there in a form the app can't read.

const settings = useSettings();
const MARKS = `${REAL}/classes/10A/marks.csv`;
const notice = (id: string) => app().notices.find((n) => n.id === id);
beforeEach(() => app().notices.forEach(({ id }) => app().dismissNotice(id)));

it("a start's backup leaves out a file that can't be read, says so, and has all the others", async () => {
  await open();
  await close();
  await launch(() => void disk.locked.add(MARKS));
  await expect.poll(() => notice("backup")?.items, { interval: 1 }).toEqual(["classes/10A/marks.csv couldn't be read, so it isn't in the backup."]);
  const { backups } = await localPaths();
  const [last] = await repo.listBackups(REAL, backups);
  expect(last.missing).toEqual(["classes/10A/marks.csv"]);
  expect(disk.files.has(`${last.dir}/${last.stamp}/classes/11B/marks.csv`)).toBe(true);
  expect(onScreen()).toEqual(AT_FIRST);
  await close();
  await launch(() => disk.locked.clear());
  await sent();
  await expect.poll(() => notice("backup"), { interval: 1 }).toBeUndefined();
});

it("this computer's first copy isn't worked in without a file that couldn't be read", async () => {
  await newComputer();
  await launch(() => void disk.locked.add(MARKS));
  await expect.poll(() => notice("backup"), { interval: 1 }).toBeDefined();
  await getFS().whileHeld(async () => {});
  expect(app().folderStatus).toBeNull();
  expect(await readSource(await localPaths())).toBeNull();
  await close();
  await launch(() => disk.locked.clear());
  await expect.poll(() => app().folderStatus?.kind, { interval: 1 }).toBe("batched");
  await app().openClass("10A");
  expect(onScreen()).toEqual(AT_FIRST);
});

it("a backup that couldn't be made at all is told", async () => {
  await open();
  await close();
  await launch(() => (disk.snapshot = () => Promise.reject(new Error("There is not enough space on the disk"))));
  await expect.poll(() => notice("backup"), { interval: 1 }).toMatchObject({ title: "No backup could be made at this start", items: ["There is not enough space on the disk"] });
});

it("a file that's empty in the data folder is told, and Put back writes this computer's there", async () => {
  await open();
  type("harry", 1, 5);
  await getFS().flush();
  disk.files.set(MARKS, "");
  await app().sendNow();
  expect(notice("emptied")?.items).toEqual(["classes/10A/marks.csv"]);
  expect(onScreen()).toEqual({ ...AT_FIRST, harry: "5+2=7" });
  notice("emptied")!.action!.run();
  await expect.poll(() => notice("emptied"), { interval: 1 }).toBeUndefined();
  await sent();
  await everywhere({ ...AT_FIRST, harry: "5+2=7" }, "put back");
});

it("that's also so at the next start, and it goes once the file is there again", async () => {
  await open();
  await close();
  const text = disk.files.get(MARKS)!;
  await launch(() => void disk.files.set(MARKS, ""));
  expect(onScreen()).toEqual(AT_FIRST);
  await expect.poll(() => notice("emptied"), { interval: 1 }).toBeDefined();
  app().dismissNotice("emptied");
  await app().sendNow();
  expect(notice("emptied")).toBeUndefined(); // no news
  disk.files.set(MARKS, text);
  await app().sendNow();
  await everywhere(AT_FIRST, "there again");
});

it("with no copy on this computer, a class doesn't open while a file that it had is empty", async () => {
  settings["classkernel.keepLocalCopy"] = "0";
  await newComputer();
  await launch();
  await getFS().whileHeld(async () => {});
  await app().openClass("10A");
  await app().openClass("11B");
  const text = disk.files.get(MARKS)!;
  disk.files.set(MARKS, "");
  await app().openClass("10A");
  expect(app().currentClass).toBe("11B");
  expect(app().toast?.message).toMatch(/isn't showing all of 10A's files/);
  disk.files.set(MARKS, text);
  await app().openClass("10A");
  expect(onScreen()).toEqual(AT_FIRST);
});

it("a class with a file that can't be read isn't opened, and the file is named", async () => {
  await open();
  await app().openClass("11B");
  const { copy } = await localPaths();
  disk.locked.add(`${copy}/classes/10A/marks.csv`);
  await app().openClass("10A");
  expect(app().currentClass).toBe("11B");
  expect(app().toast).toMatchObject({ message: expect.stringMatching(/^10A wasn't opened.*classes\/10A\/marks\.csv/), actionLabel: "Try again" });
  disk.locked.clear();
  app().toast!.onAction!();
  await expect.poll(() => app().currentClass, { interval: 1 }).toBe("10A");
});

it("values that can't be read are named until they're put right", async () => {
  await open();
  const right = disk.files.get(MARKS)!;
  disk.files.set(MARKS, right.replace("t1,harry,4,", "t1,harry,abs,"));
  await app().sendNow();
  expect(notice("unreadable")).toMatchObject({
    title: "A value in your files can't be read",
    items: ["classes/10A/marks.csv, row 2: mark “abs” isn't a number, so the mark is blank here."],
  });
  disk.files.set(MARKS, right);
  await app().sendNow();
  expect(notice("unreadable")).toBeUndefined();
  expect(inFiles(REAL)).toEqual(AT_FIRST);
});

it("a note's draft goes along when its class is renamed", async () => {
  await open();
  const draft = { studentId: "amy", date: "2026-03-02", sections: { Behaviour: "Joins in" } };
  app().setLongNoteDraft("detailed|new|amy", draft);
  expect(await app().renameClass("10A", "10 Alpha")).toBe(true);
  expect(app().longNoteDrafts).toEqual({ "detailed|new|amy": draft });
  await app().openClass("11B");
  expect(app().longNoteDrafts).toEqual({});
});
