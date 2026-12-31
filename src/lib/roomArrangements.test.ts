import { describe, expect, it } from "vitest";
import { Arrangement, ArrangementKind, SEATS_AT, arranged, fitted, mostOf, rowsBeside, seatCount, seatsIn, suggested, teacherSpot } from "./roomArrangements";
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
        }
      }
    }
  });

  it("puts 28 students in five rows of three doubles, in the middle of the room", () => {
    const a = suggested("rows", 28, "top");
    expect(a).toEqual({ kind: "rows", rows: 5, across: 3, seats: 2, desks: 1 });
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

  it("close up when there's less space, and don't go in when there's none", () => {
    const full = asDesks(arranged(rows(5, 4), "top"));
    expect(rowsBeside(rows(1, 3), full, "top")).toBeNull();
    const most = asDesks(arranged(rows(3, 4), "top"));
    expectFits([...most, ...rowsBeside(rows(1, 4), most, "top")!], "top");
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
    expect(teacherSpot([], "top")).toEqual({ x: 380, y: 40 });
    expect(teacherSpot([], "bottom")).toEqual({ x: 380, y: ROOM_H - 100 });
    expect(teacherSpot(asDesks(arranged(suggested("rows", 24, "top"), "top")), "top")).toBeNull();
  });
});
