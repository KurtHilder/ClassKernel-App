import { describe, expect, it } from "vitest";
import { Floor, carrySeats, classesWith, inOrder, isSameRoom, losingSeats, nameForRoom, safeRoomName, whoHas } from "./sharedRooms";
import { ClassInfo, DEFAULT_DESK_SIZES, Desk, DeskShape, SeatAssignment } from "./types";

const desk = (id: string, x: number, y: number, more: Partial<Desk> & { shape?: DeskShape } = {}): Desk => ({
  id, label: "", shape: "double", x, y, ...DEFAULT_DESK_SIZES[more.shape ?? "double"], rotation: 0, color: "", textColor: "", stripColor: "", number: 0, ...more,
});
/** Desks in rows, with their centres this far apart: "p1" to "p6", as they're counted from the front left. */
const rows = (id: string, down: number, across: number, x = 100, y = 140, gapX = 220, gapY = 110) =>
  Array.from({ length: down * across }, (_, i) => desk(`${id}${i + 1}`, x + (i % across) * gapX, y + Math.floor(i / across) * gapY));
const room = (desks: Desk[], front: Floor["front"] = "top"): Floor => ({ desks, front });
/** A student in each seat of each desk: "p1:0" sits at desk p1, in its first seat. */
const everyone = (desks: Desk[], planName = "Main") =>
  desks.flatMap((d) => [0, 1].map((seatIndex): SeatAssignment => ({ planName, deskId: d.id, seatIndex, studentId: `${d.id}:${seatIndex}` })));
const seatOf = (seating: SeatAssignment[], studentId: string) => seating.filter((s) => s.studentId === studentId).map((s) => `${s.deskId}:${s.seatIndex}`);

describe("a shared room's name", () => {
  it("is one that Windows takes for a folder, and that isn't hidden", () => {
    expect(safeRoomName("  Lab 2 ")).toBe("Lab 2");
    expect(safeRoomName("Lab: 2/3?")).toBe("Lab 23");
    expect(safeRoomName("..\\..\\classes")).toBe("classes");
    expect(safeRoomName(".trash-Lab")).toBe("trash-Lab");
    expect(safeRoomName(" . ")).toBe("");
    expect(isSameRoom("lab 2", "Lab 2 ")).toBe(true);
  });

  it("starts as what the class calls it, if no other room has that name", () => {
    expect(nameForRoom({ name: "9A", room: "Lab 2" }, ["Lab 5"])).toBe("Lab 2");
    expect(nameForRoom({ name: "9A", room: "Lab 2" }, ["lab 2"])).toBe("Lab 2 (9A)");
    expect(nameForRoom({ name: "9A", room: "Lab 2" }, ["Lab 2", "Lab 2 (9A)"])).toBe("Lab 2 2");
    expect(nameForRoom({ name: "9A", room: "" }, [])).toBe("9A's room");
    expect(nameForRoom({ name: "9A", room: " " }, ["9A's room", "9A's room 2"])).toBe("9A's room 3");
  });

  it("finds the classes that have it, whatever its capitals", () => {
    const classes = [{ name: "7B", layout: "Lab 2" }, { name: "9A", layout: "lab 2" }, { name: "10C", layout: "Lab 5" }, { name: "11B", layout: "" }, { name: "12A" }];
    expect(classesWith("Lab 2", classes).map((c) => c.name)).toEqual(["7B", "9A"]);
    expect(classesWith("", classes)).toEqual([]);
  });

  it("names them as a teacher lists them, without an archived class unless that one is open", () => {
    const info = (name: string, archived = false): ClassInfo => ({ name, layout: "Lab 2", archived }) as ClassInfo;
    const classes = [info("10C"), info("9A 2025", true), info("8D"), info("10A")];
    expect(["10C", "9A", "8D", "10A"].sort(inOrder)).toEqual(["8D", "9A", "10A", "10C"]);
    expect(whoHas("Lab 2", classes, "8D")).toEqual(["8D", "10A", "10C"]);
    expect(whoHas("Lab 2", classes, "9A 2025")).toEqual(["8D", "9A 2025", "10A", "10C"]);
  });
});

describe("students whose class gets another room", () => {
  const ours = rows("o", 4, 3);
  const seated = everyone(ours);

  it("keep their desk where one room is a copy of the other", () => {
    const moved = ours.map((d) => (d.id === "o5" ? { ...d, x: 700, y: 20 } : d));
    expect(carrySeats(seated, room(ours), room(moved))).toEqual(seated);
  });

  it("sit at the same desk, counted from the front, where the room was drawn twice", () => {
    // Other gaps, and everything 150 further down: no desk is where it was.
    const theirs = rows("t", 4, 3, 40, 290, 300, 90);
    const after = carrySeats(seated, room(ours), room(theirs));
    expect(seatOf(after, "o1:0")).toEqual(["t1:0"]);
    expect(seatOf(after, "o12:1")).toEqual(["t12:1"]);
    expect(losingSeats(seated, ours, after, theirs).size).toBe(0);
  });

  it("the same where the other drawing has the front of the room at another side", () => {
    // The whiteboard is on the left there, so the rows run down the page.
    const theirs = Array.from({ length: 12 }, (_, i) => desk(`t${i + 1}`, 100 + Math.floor(i / 3) * 110, 60 + (i % 3) * 200, { rotation: 90 }));
    const after = carrySeats(seated, room(ours), room(theirs, "left"));
    expect(seatOf(after, "o1:0")).toEqual(["t1:0"]);
    expect(seatOf(after, "o5:1")).toEqual(["t5:1"]);
    expect(losingSeats(seated, ours, after, theirs).size).toBe(0);
  });

  it("the same at a desk that is turned right round, where its first seat is on the other side", () => {
    const theirs = rows("t", 4, 3).map((d) => ({ ...d, rotation: 180 }));
    expect(seatOf(carrySeats(seated, room(ours), room(theirs)), "o1:0")).toEqual(["t1:1"]);
  });

  it("sit in the same place where the rooms differ, and only those without one there lose their seat", () => {
    // Drawn a little lower and to the right, without the desk at the back right, and with one more at the back left.
    const theirs = [...rows("t", 4, 3, 160, 190).slice(0, 11), desk("t13", 160, 190 + 4 * 110)];
    const after = carrySeats(seated, room(ours), room(theirs));
    expect(seatOf(after, "o1:0")).toEqual(["t1:0"]);
    expect(seatOf(after, "o11:1")).toEqual(["t11:1"]);
    expect([...losingSeats(seated, ours, after, theirs)]).toEqual(["o12:0", "o12:1"]);
    // They keep it on file: back in their own room, they have it again.
    expect(seatOf(after, "o12:0")).toEqual(["o12:0"]);
  });

  it("sit in the same place at desks of another shape", () => {
    const singles = ours.flatMap((d) => [0, 1].map((i) => desk(`${d.id}-${i}`, d.x + i * 80, d.y, { shape: "single", w: 80, h: 60 })));
    const after = carrySeats(seated, room(ours), room(singles));
    expect(seatOf(after, "o7:1")).toEqual(["o7-1:0"]);
    expect(losingSeats(seated, ours, after, singles).size).toBe(0);
  });

  it("never sit two in one seat, and never in a seat the room doesn't have", () => {
    const theirs = [...rows("t", 3, 3, 130, 150, 200, 100), desk("t10", 700, 480, { shape: "group4" }), desk("table", 340, 20, { shape: "teacher" })];
    const after = carrySeats(seated, room(ours), room(theirs));
    const inRoom = after.filter((s) => s.deskId.startsWith("t"));
    expect(new Set(inRoom.map((s) => `${s.deskId}:${s.seatIndex}`)).size).toBe(inRoom.length);
    expect(inRoom.some((s) => s.deskId === "table")).toBe(false);
    expect(after).toHaveLength(seated.length);
  });

  it("have every plan carried over", () => {
    const theirs = rows("t", 4, 3, 40, 290);
    const plans = [...seated, { planName: "Practical", deskId: "o2", seatIndex: 0, studentId: "o1:0" }];
    const after = carrySeats(plans, room(ours), room(theirs));
    expect(after.filter((s) => s.studentId === "o1:0").map((s) => `${s.planName} ${s.deskId}:${s.seatIndex}`)).toEqual(["Main t1:0", "Practical t2:0"]);
  });

  it("have their own seat back in a room the class had before, unless someone has it now", () => {
    const theirs = rows("t", 4, 3);
    // Zane's and Yusuf's are from when the class was in that room; nobody else was in it then.
    const before: SeatAssignment[] = [
      { planName: "Main", deskId: "o1", seatIndex: 0, studentId: "amy" },
      { planName: "Main", deskId: "t1", seatIndex: 0, studentId: "zane" },
      { planName: "Main", deskId: "t2", seatIndex: 0, studentId: "yusuf" },
    ];
    const after = carrySeats(before, room(ours), room(theirs));
    expect(after.map((s) => `${s.studentId} ${s.deskId}`)).toEqual(["amy t1", "yusuf t2"]);
  });

  it("leaves an empty room, or a class without a plan, as it is", () => {
    expect(carrySeats(seated, room(ours), room([]))).toEqual(seated);
    expect(losingSeats(seated, ours, seated, []).size).toBe(24);
    expect(carrySeats([], room(ours), room(rows("t", 2, 2)))).toEqual([]);
    expect(carrySeats([], room([]), room(ours))).toEqual([]);
  });
});
