import { beforeEach, describe, expect, it } from "vitest";
import { MemFS, setFS, setFolder } from "../lib/fs";
import * as repo from "../lib/repo";
import { DEFAULT_ROOM_CONFIG, Desk, LessonRecord, SeatAssignment, Student } from "../lib/types";
import { folderTiming, lookForRoom, readAgain, useApp } from "./appStore";
import { changeRoom, readOtherLessons, redoRoom, undoRoom } from "./roomEdit";
import { chooseRoom, deleteRoom, loadRooms, ownRoom, renameRoom, roomChoices, shareRoom } from "./sharedRooms";
import { app, disk as drive, hide, open, REAL, useSettings } from "./testFolder";

// One room for several classes. A room that can't be read leaves the class with
// its own drawing and is never saved over; one that can't be written shows the
// save-error banner; one that can't be renamed or deleted stays, and says so.

const DIR = "/data";
const desk = (id: string, x: number, y: number): Desk => ({
  id, label: "", shape: "double", x, y, w: 160, h: 60, rotation: 0, color: "", textColor: "", stripColor: "", number: Number(id.slice(1)),
});
const rows = (id: string, x: number, y: number) => [0, 1, 2, 3].map((i) => desk(`${id}${i + 1}`, x + (i % 2) * 220, y + Math.floor(i / 2) * 110));
const sit = (studentId: string, deskId: string, seatIndex = 0): SeatAssignment => ({ planName: "Main", deskId, seatIndex, studentId });
const student = (id: string) => ({ ...({} as Student), id, firstName: id, lastName: "", notes: "" });

class Disk extends MemFS {
  /** Writes to paths with this in them fail, as a full or vanished drive would. */
  failing: string | null = null;
  /** Reads of them too, as of a file that is open in another program. */
  shut: string | null = null;
  /** Renames fail, as for a folder another program has open. */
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
const onDisk = (cls: string) => repo.loadClassInfo(DIR, cls).then((c) => c.layout);
const seats = async (cls: string) => (await repo.loadSeating(DIR, cls)).map((s) => `${s.studentId} ${s.deskId}:${s.seatIndex}`);
const ids = (desks: Desk[]) => desks.map((d) => d.id);
const said = () => app().toast?.message;
const pressUndo = async () => {
  const { toast } = app();
  expect(toast?.actionLabel).toBe("Undo");
  useApp.setState({ toast: null });
  toast!.onAction!();
  await expect.poll(() => app().sharedRoom, { interval: 1 }).toBeNull();
};

/** 7B and 9A have each drawn the same room, 9A a little lower; 10C has no desks yet. 7B is open. */
beforeEach(async () => {
  disk = new Disk();
  setFS(disk);
  setFolder(null, null);
  folderTiming.lookAgainMs = 1;
  await repo.ensureDataDir(DIR);
  for (const [name, room] of [["7B", "Lab 2"], ["9A", "Lab 2"], ["10C", "Lab 2"]]) {
    await repo.saveClassInfo(DIR, { name, year: "7", subject: "Science", room, notes: `About ${name}`, archived: false, color: "" });
  }
  await repo.saveDesks(DIR, "7B", rows("a", 100, 140));
  await repo.saveRoomConfig(DIR, "7B", { ...DEFAULT_ROOM_CONFIG, seatFontScale: 1.2 });
  await repo.saveDesks(DIR, "9A", rows("b", 120, 180));
  await repo.saveStudents(DIR, "7B", ["amy", "ben"].map(student));
  await repo.saveSeating(DIR, "7B", [sit("amy", "a1"), sit("ben", "a4", 1)]);
  await repo.saveStudents(DIR, "9A", ["zane", "xola"].map(student));
  await repo.saveSeating(DIR, "9A", [sit("zane", "b1"), sit("xola", "b4", 1)]);
  useApp.setState({ dataDir: DIR, currentClass: "7B", folderStatus: null, saveError: null, toast: null, notices: [], sharedRooms: [], sharedRoom: null, lostRoom: null });
  await readAgain();
});

describe("a room that classes share", () => {
  it("is one drawing for all of them, with each class's students in the seats they had", async () => {
    const own = disk.files.get(`${DIR}/classes/9A/desks.csv`);
    expect(await shareRoom("Lab 2", ["9A", "10C"])).toBe(true);
    expect(app()).toMatchObject({ sharedRoom: "Lab 2", sharedRooms: ["Lab 2"], lostRoom: null, saveError: null });
    expect(await Promise.all(["7B", "9A", "10C"].map(onDisk))).toEqual(["Lab 2", "Lab 2", "Lab 2"]);
    expect(await seats("9A")).toEqual(["zane a1:0", "xola a4:1"]);
    expect(await seats("7B")).toEqual(["amy a1:0", "ben a4:1"]);
    expect(said()).toBe("Lab 2 is one room for 7B, 9A and 10C now");
    // What 9A had to itself is left alone.
    expect(disk.files.get(`${DIR}/classes/9A/desks.csv`)).toBe(own);

    changeRoom({ desks: [...app().desks, desk("a5", 100, 400)], config: { ...app().roomConfig, frontEdge: "left" } });
    await app().openClass("9A");
    expect(ids(app().desks)).toEqual(["a1", "a2", "a3", "a4", "a5"]);
    expect(app().roomConfig).toMatchObject({ frontEdge: "left", seatFontScale: 1.2 });
    // It's one room for Undo as well.
    expect(undoRoom()).toBe(true);
    await app().openClass("10C");
    expect(app().desks).toHaveLength(4);
    expect(app().roomConfig.frontEdge).toBe("top");
    // The rest of what the class's details say has stayed.
    expect(app().classes.find((c) => c.name === "9A")).toMatchObject({ room: "Lab 2", notes: "About 9A", year: "7" });
  });

  it("says how many students have no seat in it, and keeps their old one on file", async () => {
    changeRoom({ desks: app().desks.filter((d) => d.id !== "a4") });
    await shareRoom("Lab 2", ["9A"]);
    expect(said()).toBe("Lab 2 is one room for 7B and 9A now. 1 student has no seat in it: 1 of 9A");
    expect(await seats("9A")).toEqual(["zane a1:0", "xola b4:1"]);
  });

  it("keeps the room page's steps, and is itself the last thing to take back while its message is up", async () => {
    changeRoom({ desks: app().desks.map((d) => ({ ...d, y: d.y + 10 })) });
    await shareRoom("Lab 2", ["9A"]);
    useApp.setState({ toast: null });
    expect(undoRoom()).toBe(true);
    expect(app().desks[0].y).toBe(140);
    expect((await repo.loadDesks(DIR, { shared: "Lab 2" }))[0].y).toBe(140);
    expect((await repo.loadDesks(DIR, "7B"))[0].y).toBe(150);
    expect(redoRoom()).toBe(true);

    await shareRoom("Lab 2", ["9A", "10C"]);
    expect(undoRoom()).toBe(true);
    await expect.poll(() => onDisk("10C"), { interval: 1 }).toBe("");
    expect(app()).toMatchObject({ sharedRoom: "Lab 2", toast: null });
    expect(app().desks[0].y).toBe(150);
    // A change made with the message still up comes first.
    await shareRoom("Lab 2", ["9A", "10C"]);
    changeRoom({ desks: app().desks.slice(1) });
    expect(undoRoom()).toBe(true);
    expect(app().desks).toHaveLength(4);
    expect(await onDisk("10C")).toBe("Lab 2");
  });

  it("gives a new desk no number that a lesson of any of them has", async () => {
    await shareRoom("Lab 2", ["9A"]);
    await repo.saveLessons(DIR, "9A", [{ ...({} as LessonRecord), sessionId: "L1", studentId: "zane", deskId: "gone", deskLabel: "Desk 9" }]);
    await readOtherLessons();
    changeRoom({ desks: [...app().desks, { ...desk("new1", 100, 400), number: 0 }] });
    expect(app().desks.map((d) => d.number)).toEqual([1, 2, 3, 4, 10]);
  });

  it("goes back to a drawing for each of them with Undo, with what was changed since in this class's", async () => {
    const before = await Promise.all(["7B", "9A"].map(seats));
    await shareRoom("Lab 2", ["9A", "10C"]);
    changeRoom({ desks: [...app().desks, desk("a5", 100, 400)] });
    await pressUndo();
    await expect.poll(() => app().sharedRooms, { interval: 1 }).toEqual([]);
    expect(await Promise.all(["7B", "9A", "10C"].map(onDisk))).toEqual(["", "", ""]);
    expect(await Promise.all(["7B", "9A"].map(seats))).toEqual(before);
    expect(ids(app().desks)).toEqual(["a1", "a2", "a3", "a4", "a5"]);
    expect(ids(await repo.loadDesks(DIR, "9A"))).toEqual(["b1", "b2", "b3", "b4"]);
    expect(await repo.loadDesks(DIR, "10C")).toEqual([]);
  });

  it("leaves a seat given since where it is when that's undone", async () => {
    await shareRoom("Lab 2", ["9A"]);
    await repo.saveSeating(DIR, "9A", [sit("zane", "a2"), sit("xola", "a4", 1)]);
    await pressUndo();
    expect(await seats("9A")).toEqual(["zane a2:0", "xola b4:1"]);
  });

  it("is copied for a class that no longer shares it", async () => {
    await shareRoom("Lab 2", ["9A", "10C"]);
    expect(await shareRoom("Lab 2", ["10C"])).toBe(true);
    expect(said()).toBe("Lab 2 is one room for 7B and 10C now");
    changeRoom({ desks: app().desks.slice(1) });
    await app().openClass("9A");
    expect(app().sharedRoom).toBeNull();
    expect(ids(app().desks)).toEqual(["a1", "a2", "a3", "a4"]);
    expect(await seats("9A")).toEqual(["zane a1:0", "xola a4:1"]);

    // The one that's open can have it to itself as well, and Undo gives it back.
    await app().openClass("10C");
    expect(await ownRoom()).toBe(true);
    expect(app().sharedRoom).toBeNull();
    changeRoom({ desks: [] });
    expect(await repo.loadDesks(DIR, { shared: "Lab 2" })).toHaveLength(3);
    app().toast!.onAction!();
    await expect.poll(() => app().sharedRoom, { interval: 1 }).toBe("Lab 2");
    expect(app().desks).toHaveLength(3);
    expect(await repo.loadDesks(DIR, "10C")).toEqual([]);
  });

  it("can't have the name of another one", async () => {
    await repo.saveSharedRoom(DIR, "Lab 5", { desks: rows("c", 0, 0), config: DEFAULT_ROOM_CONFIG });
    expect(await shareRoom("lab 5", ["9A"])).toBe(false);
    expect(said()).toBe("There is already a room called Lab 5");
    expect(await onDisk("9A")).toBe("");
    expect(ids(await repo.loadDesks(DIR, { shared: "Lab 5" }))).toEqual(["c1", "c2", "c3", "c4"]);
    expect(await shareRoom(" ./ ", ["9A"])).toBe(false);
  });

  it("shows the save-error banner when it can't be written, and Try again saves it all", async () => {
    disk.failing = "/";
    expect(await shareRoom("Lab 2", ["9A"])).toBe(true);
    expect(app().saveError).toEqual({ label: "the room Lab 2" });
    // It's as asked on screen; nothing of it is on the disk.
    expect(app().sharedRoom).toBe("Lab 2");
    expect([...disk.files.keys()].some((file) => file.includes("/layouts/"))).toBe(false);

    disk.failing = null;
    await app().retrySave();
    expect(app()).toMatchObject({ saveError: null, sharedRooms: ["Lab 2"] });
    expect(ids(await repo.loadDesks(DIR, { shared: "Lab 2" }))).toEqual(["a1", "a2", "a3", "a4"]);
    expect(await seats("9A")).toEqual(["zane a1:0", "xola a4:1"]);
    expect(disk.files.get(`${DIR}/classes/9A/class.md`)).toContain("layout: Lab 2");
  });
});

describe("a room that has been drawn already", () => {
  const LAB = { desks: rows("c", 100, 140).slice(0, 3), config: { ...DEFAULT_ROOM_CONFIG, frontEdge: "top" as const } };
  beforeEach(() => repo.saveSharedRoom(DIR, "Lab 5", LAB));

  it("can be used by the open class", async () => {
    expect(await chooseRoom({ shared: "Lab 5" })).toBe(true);
    expect(app().sharedRoom).toBe("Lab 5");
    expect(ids(app().desks)).toEqual(["c1", "c2", "c3"]);
    expect(app().seating.map((s) => s.deskId)).toEqual(["c1", "a4"]);
    expect(said()).toBe("7B has the room Lab 5 now. 1 student has no seat in it: 1 of 7B");
    await pressUndo();
    expect(ids(app().desks)).toEqual(["a1", "a2", "a3", "a4"]);
    expect(app().seating.map((s) => s.deskId)).toEqual(["a1", "a4"]);
    // It was there before, so it stays.
    expect(app().sharedRooms).toEqual(["Lab 5"]);
  });

  it("can be another class's own, which the two then share", async () => {
    await app().openClass("10C");
    expect(await chooseRoom("9A")).toBe(true);
    expect(app().sharedRoom).toBe("Lab 2");
    expect(ids(app().desks)).toEqual(["b1", "b2", "b3", "b4"]);
    expect(said()).toBe("10C shares Lab 2 with 9A now");
    expect(await onDisk("9A")).toBe("Lab 2");
    expect(await seats("9A")).toEqual(["zane b1:0", "xola b4:1"]);
    await pressUndo();
    await expect.poll(() => app().sharedRooms, { interval: 1 }).toEqual(["Lab 5"]);
    expect(await onDisk("9A")).toBe("");
  });

  it("leaves the class's room as it was, and says so, when its files are gone", async () => {
    // Listed here, but deleted on another computer before the sync caught up.
    useApp.setState({ sharedRooms: ["Gone", "Lab 5"] });
    expect(await chooseRoom({ shared: "Gone" })).toBe(false);
    expect(ids(app().desks)).toEqual(["a1", "a2", "a3", "a4"]);
    expect(await onDisk("7B")).toBe("");
    expect(said()).toBe("Couldn't read the room Gone. This class's room is as it was");
  });

  it("the same when they can't be read, or have nothing in them", async () => {
    disk.shut = "/layouts/Lab 5";
    expect(await chooseRoom({ shared: "Lab 5" })).toBe(false);
    disk.shut = null;
    disk.files.set(`${DIR}/layouts/Lab 5/desks.csv`, "");
    expect(await chooseRoom({ shared: "Lab 5" })).toBe(false);
    expect(ids(app().desks)).toEqual(["a1", "a2", "a3", "a4"]);
    expect(await onDisk("7B")).toBe("");
  });

  it("shows the save-error banner when the class can't be saved, keeping the room on screen", async () => {
    disk.failing = "class.md";
    expect(await chooseRoom({ shared: "Lab 5" })).toBe(true);
    expect(app().saveError).toEqual({ label: "the room Lab 5" });
    expect(ids(app().desks)).toEqual(["c1", "c2", "c3"]);
    disk.failing = null;
    await app().retrySave();
    expect(app().saveError).toBeNull();
    expect(disk.files.get(`${DIR}/classes/7B/class.md`)).toContain("layout: Lab 5");
  });

  it("is offered to a class with those that are called the same as its own first, then those of this year's classes", async () => {
    await repo.saveClassInfo(DIR, { ...app().classes.find((c) => c.name === "10C")!, room: "Lab 5" });
    await repo.saveClassInfo(DIR, { ...app().classes.find((c) => c.name === "9A")!, name: "8D", room: "lab 5" });
    await repo.saveDesks(DIR, "8D", LAB.desks.slice(1));
    await repo.saveClassInfo(DIR, { ...app().classes.find((c) => c.name === "9A")!, archived: true });
    const rooms = await loadRooms();
    const choices = roomChoices(rooms, rooms.classes.find((c) => c.info.name === "10C")!);
    expect(choices.map((c) => [c.name, c.classes.map((x) => x.name).join(), c.of])).toEqual([
      ["lab 5 (8D)", "8D", "8D"],
      ["Lab 5", "", { shared: "Lab 5" }],
      ["Lab 2", "7B", "7B"],
      ["Lab 2", "9A", "9A"],
    ]);
    // For 7B: not its own room, and who would lose their seat. (Amy is at the front left and Ben at the back right: Lab 5 has no desk at the back right, 8D's none at either.)
    const ours = roomChoices(rooms, rooms.classes.find((c) => c.info.name === "7B")!);
    expect(ours.map((c) => [c.name, c.seats, c.losing])).toEqual([["Lab 2", 8, 0], ["lab 5 (8D)", 4, 2], ["Lab 5", 6, 1]]);
  });

  it("is chosen once with two quick taps", async () => {
    await app().openClass("10C");
    expect(await Promise.all([chooseRoom("9A"), chooseRoom("9A")])).toEqual([true, true]);
    expect(app()).toMatchObject({ sharedRoom: "Lab 2", sharedRooms: ["Lab 2", "Lab 5"] });
    expect(said()).toBe("10C shares Lab 2 with 9A now");
  });

  it("is listed with the class's own, and without a class that can't be read just now", async () => {
    await repo.saveClassInfo(DIR, { ...app().classes.find((c) => c.name === "10C")!, layout: "Lab 5" });
    disk.shut = "/9A/students.csv";
    const { classes, shared } = await loadRooms();
    expect(classes.map((c) => [c.info.name, c.room.shared, c.room.desks.length])).toEqual([["7B", null, 4], ["10C", "Lab 5", 3]]);
    expect(shared.map((r) => [r.name, r.room.desks.length])).toEqual([["Lab 5", 3]]);
  });
});

describe("a shared room that isn't there", () => {
  const FILE = `${DIR}/layouts/Lab 2/desks.csv`;
  beforeEach(async () => {
    await shareRoom("Lab 2", ["9A"]);
    changeRoom({ desks: [...app().desks, desk("a5", 100, 400)] });
    await app().openClass("9A");
  });
  const kept = () => disk.files.get(FILE);

  it("leaves the class with its own drawing, says so, and is back by itself", async () => {
    const text = kept()!;
    disk.files.delete(FILE);
    await readAgain();
    expect(app()).toMatchObject({ currentClass: "9A", sharedRoom: null, lostRoom: "Lab 2" });
    expect(ids(app().desks)).toEqual(["b1", "b2", "b3", "b4"]);
    expect(app().notices.map((n) => n.title)).toEqual(["The room Lab 2 can't be opened just now"]);

    // What's changed meanwhile goes to the class's own, never over the shared one.
    changeRoom({ desks: app().desks.slice(1), config: { ...app().roomConfig, frontEdge: "right" } });
    expect(kept()).toBeUndefined();
    expect(await repo.loadDesks(DIR, "9A")).toHaveLength(3);
    expect(await onDisk("9A")).toBe("Lab 2");

    disk.files.set(FILE, text);
    await lookForRoom();
    expect(app()).toMatchObject({ sharedRoom: "Lab 2", lostRoom: null, notices: [] });
    expect(said()).toBe("Lab 2 is back");
    expect(app().desks).toHaveLength(5);
    expect(app().roomConfig.frontEdge).toBe("top");
  });

  it("doesn't keep the class shut, nor does one that can't be read", async () => {
    await app().openClass("7B");
    disk.shut = "/layouts/";
    await app().openClass("9A");
    expect(app()).toMatchObject({ currentClass: "9A", lostRoom: "Lab 2" });
    await lookForRoom();
    expect(said()).toBe("Lab 2 still can't be opened");
    disk.shut = null;
    // An empty file is a damaged one: a room without desks still has its headings.
    const text = kept()!;
    disk.files.set(FILE, "");
    await app().openClass("7B");
    expect(app().lostRoom).toBe("Lab 2");
    disk.files.set(FILE, text.split("\n")[0]);
    await app().openClass("9A");
    expect(app()).toMatchObject({ sharedRoom: "Lab 2", desks: [], notices: [] });
  });

  it("isn't shown with only some of its files there, as the others would be saved over", async () => {
    // In the data folder itself: from here on it's known what the room has.
    setFolder(DIR, null);
    await app().openClass("7B");
    const file = `${DIR}/layouts/Lab 2/room.csv`;
    const text = disk.files.get(file)!;
    disk.files.delete(file);
    await app().openClass("9A");
    expect(app()).toMatchObject({ currentClass: "9A", sharedRoom: null, lostRoom: "Lab 2" });
    await app().setRoomConfig({ ...app().roomConfig, frontEdge: "right" });
    expect(disk.files.has(file)).toBe(false);
    disk.files.set(file, text);
    await lookForRoom();
    expect(app().roomConfig).toMatchObject({ frontEdge: "top", seatFontScale: 1.2 });
  });

  it("can be given up for the class's own, or for another", async () => {
    disk.files.delete(FILE);
    await readAgain();
    expect(await ownRoom()).toBe(true);
    expect(app()).toMatchObject({ sharedRoom: null, lostRoom: null, notices: [] });
    expect(ids(app().desks)).toEqual(["b1", "b2", "b3", "b4"]);
    expect(await onDisk("9A")).toBe("");
    await app().openClass("7B");
    expect(app().lostRoom).toBe("Lab 2");
    expect(await chooseRoom("9A")).toBe(true);
    // (Its files may still turn up, so its name isn't used again.)
    expect(app()).toMatchObject({ lostRoom: null });
    expect(await onDisk("7B")).toBe(app().sharedRoom);
  });
});

describe("a shared room that is still on its way from another computer", () => {
  // 9A's class.md is here already, and says which room it has. Nothing of that room is.
  beforeEach(async () => {
    await repo.saveClassInfo(DIR, { ...(await repo.loadClassInfo(DIR, "9A")), layout: "Lab 2" });
    await readAgain();
  });

  it("keeps its name for itself: no other room is called that meanwhile", async () => {
    expect(await shareRoom("lab 2", ["10C"])).toBe(false);
    expect(said()).toBe("There is already a room called Lab 2");
    expect(await repo.listSharedRooms(DIR)).toEqual([]);

    expect(await shareRoom("Lab 7", ["10C"])).toBe(true);
    expect(await renameRoom("Lab 7", "Lab 2")).toBe(false);
    expect(await onDisk("9A")).toBe("Lab 2");
  });

  it("nor one that gets its name by itself", async () => {
    const rooms = await loadRooms();
    expect(roomChoices(rooms, rooms.classes.find((c) => c.info.name === "10C")!).map((c) => c.name)).toEqual(["Lab 2 (7B)"]);
    await app().openClass("10C");
    expect(await chooseRoom("7B")).toBe(true);
    expect(await Promise.all(["7B", "9A", "10C"].map(onDisk))).toEqual(["Lab 2 (7B)", "Lab 2", "Lab 2 (7B)"]);
  });
});

describe("another name for a shared room", () => {
  beforeEach(() => shareRoom("Lab 2", ["9A"]));

  it("goes to all its classes, also as it's given with a new list of them", async () => {
    expect(await shareRoom("Lab 7", ["9A"])).toBe(true);
    expect(said()).toBe("The room is called Lab 7 now");
    expect(app()).toMatchObject({ sharedRoom: "Lab 7", sharedRooms: ["Lab 7"], lostRoom: null });
    expect(await Promise.all(["7B", "9A", "10C"].map(onDisk))).toEqual(["Lab 7", "Lab 7", ""]);
    expect(await shareRoom("Lab 8", ["10C"])).toBe(true);
    expect(await Promise.all(["7B", "9A", "10C"].map(onDisk))).toEqual(["Lab 8", "", "Lab 8"]);
    expect(ids(app().desks)).toEqual(["a1", "a2", "a3", "a4"]);
  });

  it("isn't given when the folder can't be renamed, which is said", async () => {
    disk.renameFails = true;
    expect(await shareRoom("Lab 7", ["9A", "10C"])).toBe(false);
    expect(said()).toBe("Couldn't rename Lab 2. Is one of its files open in another program?");
    expect(app()).toMatchObject({ sharedRoom: "Lab 2", sharedRooms: ["Lab 2"] });
    expect(await Promise.all(["7B", "9A", "10C"].map(onDisk))).toEqual(["Lab 2", "Lab 2", ""]);
  });

  it("isn't that of another room, but may have other capitals", async () => {
    await repo.saveSharedRoom(DIR, "Lab 5", { desks: [], config: DEFAULT_ROOM_CONFIG });
    expect(await renameRoom("Lab 2", "LAB 5")).toBe(false);
    expect(said()).toBe("There is already a room called Lab 5");
    expect(await renameRoom("Lab 2", "LAB 2")).toBe(true);
    expect(app().sharedRoom).toBe("LAB 2");
  });
});

describe("while the data folder is away", () => {
  beforeEach(() => useApp.setState({ folderStatus: { kind: "copy", realDir: DIR, copyRefreshedAt: "", back: false } }));

  it("a room can be shared, and that taken back: only its folder stays, as a room that no class has", async () => {
    expect(await shareRoom("Lab 2", ["9A"])).toBe(true);
    expect(await onDisk("9A")).toBe("Lab 2");
    await pressUndo();
    await expect.poll(() => onDisk("9A"), { interval: 1 }).toBe("");
    expect(app()).toMatchObject({ sharedRooms: ["Lab 2"], toast: null });
    expect(await seats("9A")).toEqual(["zane b1:0", "xola b4:1"]);
  });

  it("none is renamed or deleted, as that moves its folder", async () => {
    await shareRoom("Lab 2", ["9A"]);
    expect(await renameRoom("Lab 2", "Lab 3")).toBe(false);
    expect(await deleteRoom("Lab 2")).toBe(false);
    expect(await repo.listSharedRooms(DIR)).toEqual(["Lab 2"]);
  });
});

describe("deleting a room", () => {
  beforeEach(async () => {
    await repo.saveSharedRoom(DIR, "Lab 5", { desks: rows("c", 0, 0), config: DEFAULT_ROOM_CONFIG });
    await readAgain();
  });

  it("deletes it", async () => {
    expect(await deleteRoom("Lab 5")).toBe(true);
    expect(app().sharedRooms).toEqual([]);
    expect(await repo.listSharedRooms(DIR)).toEqual([]);
  });

  it("doesn't delete one that a class still has, archived or not", async () => {
    await repo.saveClassInfo(DIR, { ...app().classes.find((c) => c.name === "9A")!, layout: "lab 5", archived: true });
    expect(await deleteRoom("Lab 5")).toBe(false);
    expect(said()).toBe("9A (archived) still has the room Lab 5");
    expect(await repo.listSharedRooms(DIR)).toEqual(["Lab 5"]);
  });

  it("keeps it in the list, and says so, when it can't be deleted", async () => {
    disk.renameFails = true;
    expect(await deleteRoom("Lab 5")).toBe(false);
    expect(app().sharedRooms).toEqual(["Lab 5"]);
    expect(said()).toBe("Couldn't delete the room Lab 5. It's still there");
  });

  it("counts it as deleted when it was already gone", async () => {
    // Deleted on another computer; this one's list hadn't caught up.
    await repo.deleteSharedRoom(DIR, "Lab 5");
    disk.renameFails = true;
    expect(await deleteRoom("Lab 5")).toBe(true);
    expect(app().sharedRooms).toEqual([]);
    expect(said()).toBeUndefined();
  });
});

describe("a shared room in a synced folder", () => {
  useSettings();
  const FILE = `${REAL}/layouts/Lab 2/desks.csv`;
  beforeEach(async () => {
    await open();
    await app().setDesks(rows("a", 100, 140));
    await shareRoom("Lab 2", ["11B"]);
    await app().sendNow();
  });

  it("is sent, and what another computer changes in it comes in", async () => {
    expect(drive.files.get(`${REAL}/classes/11B/class.md`)).toContain("layout: Lab 2");
    drive.files.set(FILE, drive.files.get(FILE)!.replace("a2,,double,320", "a2,,double,480"));
    await app().sendNow();
    expect(app().desks[1].x).toBe(480);
    expect(app().syncReport).toBeNull();
  });

  it("that comes after its class is there with the next send", async () => {
    await app().openClass("11B");
    await app().sendNow();
    const show = hide((rel) => rel.startsWith("layouts/"));
    drive.files.set(`${REAL}/classes/11B/class.md`, "---\nname: 11B\nlayout: Lab 9\n---\n");
    await app().sendNow();
    expect(app()).toMatchObject({ currentClass: "11B", sharedRoom: null, lostRoom: "Lab 9" });
    expect(app().notices.map((n) => n.id)).toEqual(["room"]);
    show();
    await drive.writeAtomic(`${REAL}/layouts/Lab 9/desks.csv`, drive.files.get(FILE)!);
    await app().sendNow();
    expect(app()).toMatchObject({ sharedRoom: "Lab 9", lostRoom: null, notices: [] });
    expect(app().desks).toHaveLength(4);
  });

  it("can be renamed and deleted there, with nothing of it left behind here", async () => {
    expect(await renameRoom("Lab 2", "Lab 3")).toBe(true);
    await app().sendNow();
    const there = () => [...drive.files.keys()].filter((f) => f.startsWith(`${REAL}/layouts/`)).map((f) => f.slice(REAL.length + 9));
    expect(there()).toEqual(["Lab 3/desks.csv", "Lab 3/room.csv"]);
    expect(app()).toMatchObject({ sharedRoom: "Lab 3", sharedRooms: ["Lab 3"], lostRoom: null });
    await shareRoom("Lab 3", []);
    await ownRoom();
    expect(await deleteRoom("Lab 3")).toBe(true);
    await app().sendNow();
    expect(there().filter((f) => !f.startsWith("."))).toEqual([]);
    expect(app().sharedRooms).toEqual([]);
    expect(app().desks).toHaveLength(4);
  });
});
