import { describe, expect, it } from "vitest";
import { Arrangement, ArrangementKind, SEATS_AT, arranged, fitted, mostOf, rowsBeside, seatCount, seatsIn, suggested, suggestedRows, teacherSpot } from "./roomArrangements";
import { floorOf, overlaps } from "./roomGeometry";
import { ROOM_H, ROOM_W, boxRound, seenBox } from "./room";
import { Desk, FrontEdge } from "./types";

const KINDS: ArrangementKind[] = ["rows", "groups", "horseshoe", "test"];
const FRONTS: FrontEdge[] = ["top", "right", "bottom", "left"];
const boxes = (desks: Parameters<typeof seenBox>[0][]) => desks.map(seenBox);
const asDesks = (placed: ReturnType<typeof arranged>): Desk[] =>
  placed.map((d, i) => ({ ...d, id: `d${i}`, label: "", color: "", textColor: "", stripColor: "", number: 0 }));

/** Everything on the floor, nothing on top of anything else. */
function expectFits(desks: Parameters<typeof seenBox>[0][], front: FrontEdge) {
  const floor = floorOf(front);
  const all = boxes(desks);
  for (const b of all) {
    expect(b.x).toBeGreaterThanOrEqual(floor.x);
    expect(b.y).toBeGreaterThanOrEqual(floor.y);
    expect(b.x + b.w).toBeLessThanOrEqual(floor.x + floor.w);
    expect(b.y + b.h).toBeLessThanOrEqual(floor.y + floor.h);
  }
  all.forEach((a, i) => all.slice(i + 1).forEach((b) => expect(overlaps(a, b)).toBe(false)));
}

describe("ready arrangements", () => {
  it("fit the room at every size they offer, whichever wall the whiteboard is on", () => {
    for (const front of FRONTS) {
      for (const kind of KINDS) {
        for (const seats of SEATS_AT[kind]) {
          const max = mostOf(seats, front);
          const sizes: Arrangement[] =
            kind === "horseshoe"
              ? Array.from({ length: max.desks }, (_, i) => ({ kind, seats, rows: 1, across: 1, desks: i + 1 }))
              : Array.from({ length: max.rows * max.across }, (_, i) => ({
                  kind, seats, desks: 1, rows: 1 + Math.floor(i / max.across), across: 1 + (i % max.across),
                }));
          for (const a of sizes) {
            const desks = arranged(a, front);
            expectFits(desks, front);
            expect(seatCount(desks)).toBe(seatsIn(a));
            // The teacher's desk is there too.
            expect(desks.filter((d) => d.shape === "teacher")).toHaveLength(1);
          }
        }
      }
    }
  });

  it("start with a seat for everyone, for any class that fits", () => {
    for (const front of FRONTS) {
      for (let students = 1; students <= 33; students++) {
        for (const kind of KINDS) {
          const a = suggested(kind, students, front);
          expect(seatsIn(a)).toBeGreaterThanOrEqual(students);
          expect(fitted(a, front)).toEqual(a);
          // No more than a row to spare.
          expect(seatsIn(a) - students).toBeLessThan(a.kind === "horseshoe" ? a.seats : a.seats * a.across + a.seats);
          for (const seats of SEATS_AT[kind]) {
            const other = suggested(kind, students, front, seats);
            expect(other.seats).toBe(seats);
            const max = mostOf(seats, front);
            const isFull = kind === "horseshoe" ? other.desks === max.desks : other.rows * other.across === max.rows * max.across;
            expect(seatsIn(other) >= students || isFull).toBe(true);
          }
        }
      }
    }
  });

  it("puts 28 students in five rows of three doubles, in the middle of the room", () => {
    const a = suggested("rows", 28, "top");
    expect(a).toMatchObject({ kind: "rows", rows: 5, across: 3, seats: 2 });
    expect(seatsIn(a)).toBe(30);
    const box = boxRound(boxes(arranged(a, "top").slice(1)))!;
    expect(box.x).toBe(ROOM_W - box.x - box.w);
    // The front row comes first, from left to right.
    expect(arranged(a, "top").slice(1, 5).map((d) => [d.x, d.y])).toEqual([[90, 130], [370, 130], [650, 130], [90, 230]]);
  });

  it("suggests a table for every four, and a desk each for a test", () => {
    expect(suggested("groups", 28, "top")).toMatchObject({ rows: 2, across: 4, seats: 4 });
    expect(suggested("groups", 24, "top")).toMatchObject({ rows: 2, across: 3, seats: 4 });
    expect(suggested("test", 28, "top")).toMatchObject({ rows: 4, across: 7, seats: 1 });
    // With nobody in the class yet, one of the usual size.
    expect(seatsIn(suggested("rows", 0, "top"))).toBe(24);
  });

  it("makes a horseshoe open to the front, and a second inside it for a big class", () => {
    const desks = arranged({ kind: "horseshoe", rows: 1, across: 1, seats: 2, desks: 7 }, "top").slice(1);
    const back = desks.filter((d) => d.rotation === 0);
    const sides = desks.filter((d) => d.rotation === 90);
    expect([back.length, sides.length]).toEqual([3, 4]);
    const row = boxRound(boxes(back))!;
    // The sides stand on the ends of the back row, in front of it.
    expect(new Set(boxes(sides).map((b) => b.x))).toEqual(new Set([row.x, row.x + row.w - 60]));
    expect(Math.max(...boxes(sides).map((b) => b.y + b.h))).toBeLessThan(row.y);

    const both = arranged({ kind: "horseshoe", rows: 1, across: 1, seats: 2, desks: 14 }, "top").slice(1);
    expect(new Set(both.filter((d) => d.rotation === 0).map((d) => d.y)).size).toBe(2);
  });

  it("has as many rows with the whiteboard on a side wall as the room is long", () => {
    const desks = arranged(suggested("rows", 24, "left"), "left").slice(1);
    // Turned to face it, the front row nearest it.
    expect(desks.every((d) => d.rotation === 90)).toBe(true);
    expect(seenBox(desks[0]).x).toBeLessThan(seenBox(desks[desks.length - 1]).x);
    const right = arranged(suggested("rows", 24, "right"), "right").slice(1);
    expect(seenBox(right[0]).x).toBeGreaterThan(seenBox(right[right.length - 1]).x);
  });

  it("brings its numbers within what fits", () => {
    expect(fitted({ kind: "rows", rows: 99, across: 99, seats: 2, desks: 1 }, "top")).toMatchObject({ rows: 6, across: 4 });
    expect(fitted({ kind: "groups", rows: 0, across: 9, seats: 2, desks: 1 }, "top")).toMatchObject({ rows: 1, across: 3, seats: 6 });
  });
});

describe("rows added to a room", () => {
  const rows = (rows: number, across: number): Arrangement => ({ kind: "rows", rows, across, seats: 2, desks: 1 });

  it("go in the space that is left, clear of what is there", () => {
    const front = asDesks(arranged(rows(2, 3), "top"));
    const more = rowsBeside(rows(2, 3), front, "top")!;
    expect(more).toHaveLength(6);
    expectFits([...front, ...more], "top");
  });

  it("keep the columns and the gaps of the rows that are there", () => {
    for (const front of FRONTS) {
      // Taking out the last two rows of five, and adding two, comes to the same room.
      const five = arranged(rows(5, 2), front);
      const more = rowsBeside(rows(2, 2), asDesks(five.slice(0, 7)), front)!;
      expect(boxes(more)).toEqual(boxes(five.slice(7)));
    }
    // A column goes beside the rows, desk for desk in line with them.
    const three = asDesks(arranged(rows(3, 2), "top"));
    const column = rowsBeside(rows(3, 1), three, "top")!;
    expectFits([...three, ...column], "top");
    expect(column.map((d) => d.y)).toEqual([1, 3, 5].map((i) => three[i].y));
  });

  it("close up when there's less space, and don't go in when there's none", () => {
    const full = asDesks(arranged(rows(5, 4), "top"));
    expect(rowsBeside(rows(1, 3), full, "top")).toBeNull();
    const most = asDesks(arranged(rows(3, 4), "top"));
    expectFits([...most, ...rowsBeside(rows(1, 4), most, "top")!], "top");
  });

  it("start as many as the class still needs, or as there is space for", () => {
    expect(suggestedRows([], 24, "top")).toMatchObject({ rows: 4, across: 3 });
    const some = asDesks(arranged(rows(3, 3), "top"));
    expect(suggestedRows(some, 24, "top")).toMatchObject({ rows: 1, across: 3 });
    expect(suggestedRows(some, 10, "top")).toMatchObject({ rows: 1, across: 3 });
    const full = asDesks(arranged(rows(6, 4), "top"));
    const last = suggestedRows(full, 60, "top");
    expect(last.rows * last.across).toBeLessThan(6);
    expect(rowsBeside(last, full, "top")).toHaveLength(last.rows * last.across);
  });

  it("have the whole room when it has no seats yet", () => {
    const teacher = asDesks(arranged(rows(1, 1), "top")).slice(0, 1);
    const all = rowsBeside(rows(4, 3), teacher, "top")!;
    expect(all.map((d) => d.x).slice(0, 3)).toEqual([90, 370, 650]);
    expectFits([...teacher, ...all], "top");
  });

  it("face the front of the room, wherever it is", () => {
    for (const front of FRONTS) {
      const desks = rowsBeside(rows(2, 2), [], front)!;
      expectFits(desks, front);
      expect(desks.every((d) => d.rotation === (front === "left" || front === "right" ? 90 : 0))).toBe(true);
    }
  });
});

describe("the teacher's desk", () => {
  it("goes in the middle of the front, unless something is there", () => {
    expect(teacherSpot([], "top")).toMatchObject({ x: 380, y: 40, rotation: 0 });
    expect(teacherSpot([], "bottom")).toMatchObject({ x: 380, y: ROOM_H - 100 });
    // Along the wall that the whiteboard is on.
    expect(seenBox(teacherSpot([], "left")!)).toEqual({ x: 40, y: (ROOM_H - 140) / 2, w: 60, h: 140 });
    expect(teacherSpot(asDesks(arranged(suggested("rows", 24, "top"), "top")), "top")).toBeNull();
  });
});
