import { describe, expect, it } from "vitest";
import { ROOM_H, ROOM_W, boxRound, seenBox } from "./room";
import { FIRST_ROW, copyShift, dragged, floorOf, freeSpot, linedUp, nudged, overlaps, resized, shifted, turned, wallOf, wallSpot } from "./roomGeometry";
import { DEFAULT_DESK_SIZES, Desk, DeskShape, FrontEdge } from "./types";

let nextId = 0;
const desk = (shape: DeskShape, x: number, y: number, more: Partial<Desk> = {}): Desk => ({
  id: `d${++nextId}`, shape, x, y, ...DEFAULT_DESK_SIZES[shape], rotation: 0, label: "", color: "", textColor: "", stripColor: "", number: 0, ...more,
});
const at = (d: Desk) => {
  const b = seenBox(d);
  return [b.x, b.y];
};
const isOnFloor = (d: Desk, front: FrontEdge = "top") => {
  const b = seenBox(d);
  const f = floorOf(front);
  return b.x >= f.x && b.y >= f.y && b.x + b.w <= f.x + f.w && b.y + b.h <= f.y + f.h;
};

describe("dragging", () => {
  it("moves a desk in steps, and stops it at every wall", () => {
    const d = desk("double", 100, 200);
    expect(at(dragged([d], [], 33, 47, "top").desks[0])).toEqual([130, 250]);
    expect(at(dragged([d], [], -500, -500, "top").desks[0])).toEqual([0, 20]);
    expect(at(dragged([d], [], 5000, 5000, "top").desks[0])).toEqual([ROOM_W - 160, ROOM_H - 60]);
  });

  it("takes a turned desk right up to the walls, and never through them", () => {
    const d = desk("double", 300, 300, { rotation: 90 });
    for (const [dx, dy, want] of [[-900, 0, [0, 250]], [900, 0, [ROOM_W - 60, 250]], [0, -900, [350, 20]], [0, 900, [350, ROOM_H - 160]]] as const) {
      const [to] = dragged([d], [], dx, dy, "top").desks;
      expect(at(to)).toEqual(want);
      expect(isOnFloor(to)).toBe(true);
    }
  });

  it("keeps clear of the whiteboard, whichever wall it's on", () => {
    const d = desk("single", 400, 300);
    expect(at(dragged([d], [], 0, -900, "top").desks[0])[1]).toBe(20);
    expect(at(dragged([d], [], 0, 900, "bottom").desks[0])[1]).toBe(ROOM_H - 20 - 60);
    expect(at(dragged([d], [], -900, 0, "left").desks[0])[0]).toBe(20);
    expect(at(dragged([d], [], 900, 0, "right").desks[0])[0]).toBe(ROOM_W - 20 - 80);
    // One that was drawn there before may stay.
    const old = desk("single", 400, 0);
    expect(at(dragged([old], [], 100, 0, "top").desks[0])).toEqual([500, 0]);
  });

  it("moves several as one: none closes up on the others at a wall", () => {
    const row = [desk("double", 100, 200), desk("double", 300, 200), desk("double", 500, 200)];
    const { desks } = dragged(row, [], -400, 13, "top");
    expect(desks.map(at)).toEqual([[0, 210], [200, 210], [400, 210]]);
  });

  it("lines up with a desk that isn't on a step, and shows the line", () => {
    const other = desk("double", 123, 200);
    const { desks, guides } = dragged([desk("double", 300, 400)], [other], -171, 0, "top");
    expect(at(desks[0])[0]).toBe(123);
    expect(guides).toContainEqual({ kind: "line", x1: 123, y1: 200, x2: 123, y2: 460 });
  });

  it("puts a narrow desk in the middle of a wide one", () => {
    const { desks } = dragged([desk("teacher", 300, 60)], [desk("group6", 120, 300, { w: 230 })], -138, 0, "top");
    expect(at(desks[0])[0]).toBe(165);
  });

  it("keeps the gap that a row has", () => {
    const row = [desk("double", 100, 200), desk("double", 315, 200)];
    const { desks, guides } = dragged([desk("double", 600, 400)], row, -66, -203, "top");
    // 55 between the first two: 315 + 160 + 55.
    expect(at(desks[0])).toEqual([530, 200]);
    expect(guides.filter((g) => g.kind === "gap")).toHaveLength(2);
  });

  it("goes halfway between two desks", () => {
    const row = [desk("single", 100, 200), desk("single", 515, 200)];
    const { desks, guides } = dragged([desk("single", 300, 200)], row, 5, 0, "top");
    expect(at(desks[0])).toEqual([307.5, 200]);
    expect(guides.filter((g) => g.kind === "gap")).toHaveLength(2);
  });

  it("leaves a desk that was let go where it was picked up", () => {
    const d = desk("double", 100, 200);
    expect(dragged([d], [desk("double", 104, 400)], 0, 0, "top").desks[0]).toEqual({ ...d, x: 104 });
    expect(dragged([d], [], 0, 0, "top").desks[0]).toBe(d);
  });
});

describe("doors and windows", () => {
  it("go flat onto the wall that they're dragged near, turned to it", () => {
    const door = desk("door", 400, 300);
    const to = (dx: number, dy: number) => dragged([door], [], dx, dy, "top").desks[0];
    expect(wallOf(to(0, -270))).toBe("top");
    expect(wallOf(to(0, 300))).toBe("bottom");
    expect(wallOf(to(-420, 0))).toBe("left");
    expect(wallOf(to(420, 0))).toBe("right");
    expect(seenBox(to(420, 0))).toEqual({ x: ROOM_W - 16, y: 270, w: 16, h: 80 });
    // Out in the room it stays as it is.
    expect(wallOf(to(100, 0))).toBeNull();
  });

  it("stay whole in the corners", () => {
    const door = desk("door", 400, 300);
    for (const [dx, dy] of [[-900, -900], [900, 900], [-900, 900], [900, -900]]) {
      const b = seenBox(dragged([door], [], dx, dy, "top").desks[0]);
      expect(b.x >= 0 && b.y >= 0 && b.x + b.w <= ROOM_W && b.y + b.h <= ROOM_H).toBe(true);
    }
  });

  it("start on a clear bit of wall: doors on one side, windows on the other", () => {
    const door = wallSpot(desk("door", 0, 0), [], "top")!;
    expect([wallOf(door), seenBox(door).y]).toEqual(["right", 40]);
    const second = wallSpot(desk("door", 0, 0), [door], "top")!;
    expect(wallOf(second)).toBe("right");
    expect(overlaps(seenBox(door), seenBox(second))).toBe(false);
    expect(wallOf(wallSpot(desk("window", 0, 0), [], "top")!)).toBe("left");
    // With the front at the bottom, near the front is the bottom end of the wall.
    expect(seenBox(wallSpot(desk("door", 0, 0), [], "bottom")!).y).toBeGreaterThan(ROOM_H / 2);
  });

  it("slide along their wall when several are dragged together", () => {
    const windows = [150, 340].map((y) => dragged([desk("window", 300, y)], [], -360, 0, "top").desks[0]);
    expect(windows.map(wallOf)).toEqual(["left", "left"]);
    const { desks } = dragged(windows, [], 300, 57, "top");
    expect(desks.map(wallOf)).toEqual(["left", "left"]);
    expect(desks.map((d, i) => seenBox(d).y - seenBox(windows[i]).y)).toEqual([60, 60]);
    expect(Math.max(...dragged(windows, [], 0, 900, "top").desks.map((d) => seenBox(d).y + seenBox(d).h))).toBe(ROOM_H);
  });

  it("are copied along their wall, clear of the others on it", () => {
    const window = wallSpot(desk("window", 0, 0), [], "top")!;
    const copy = (from: Desk[], all: Desk[]) => {
      const to = copyShift(from, all, "top");
      return to && shifted(from, to.dx, to.dy);
    };
    const [second] = copy([window], [window])!;
    expect(wallOf(second)).toBe("left");
    expect(seenBox(second).y).toBe(seenBox(window).y + 180);
    const [third] = copy([window], [window, second])!;
    expect([wallOf(third), seenBox(third).y]).toEqual(["left", seenBox(window).y + 360]);
    // Three fill the wall.
    expect(copy([window], [window, second, third])).toBeNull();
  });

  it("go on to another wall when one is full", () => {
    const all: Desk[] = [];
    for (let i = 0; i < 16; i++) {
      const next = wallSpot(desk("window", 0, 0), all, "top");
      if (!next) break;
      expect(all.some((d) => overlaps(seenBox(d), seenBox(next)))).toBe(false);
      all.push(next);
    }
    expect(new Set(all.map(wallOf)).size).toBe(4);
  });
});

describe("the arrow keys", () => {
  it("move one step, and first onto the step for a desk between two", () => {
    expect(at(nudged([desk("double", 100, 200)], 1, 0, "top")[0])).toEqual([110, 200]);
    expect(at(nudged([desk("double", 103, 200)], 1, 0, "top")[0])).toEqual([110, 200]);
    expect(at(nudged([desk("double", 103, 200)], -1, 0, "top")[0])).toEqual([100, 200]);
    expect(at(nudged([desk("double", 0, 20)], -1, 0, "top")[0])).toEqual([0, 20]);
    expect(at(nudged([desk("double", 0, 20)], 0, -1, "top")[0])).toEqual([0, 20]);
  });
});

describe("turning", () => {
  it("brings a desk back to where it was after four turns, wherever it stands", () => {
    for (const shape of ["single", "double", "group4", "group6", "teacher", "label"] as const) {
      for (const [x, y] of [[300, 300], [310, 290], [0, 20], [ROOM_W - 240, ROOM_H - 120]]) {
        const d = desk(shape, x, y);
        let now = [d];
        const seen: Desk[] = [];
        for (let i = 0; i < 4; i++) {
          now = turned(now, "top")!;
          expect(isOnFloor(now[0])).toBe(true);
          seen.push(now[0]);
        }
        expect(now[0].rotation).toBe(0);
        // Away from the walls it doesn't creep; at a wall it comes away from it once.
        if (x >= 300 && x < 400) expect(at(now[0])).toEqual([x, y]);
      }
    }
  });

  it("stands a turned desk on a step like the others", () => {
    const [d] = turned([desk("double", 100, 200)], "top")!;
    expect(at(d).every((v) => v % 10 === 0)).toBe(true);
  });

  it("turns a row into a column with the same gaps", () => {
    const row = [desk("double", 200, 300), desk("double", 400, 300), desk("double", 600, 300)];
    const column = turned(row, "top")!.map(seenBox);
    expect(new Set(column.map((b) => b.x)).size).toBe(1);
    expect(column[1].y - column[0].y - column[0].h).toBe(40);
    expect(column[2].y - column[1].y - column[1].h).toBe(40);
  });

  it("says when there's no room for it that way round", () => {
    const row = [0, 1, 2, 3].map((i) => desk("double", 20 + i * 220, 300));
    expect(turned(row, "top")).toBeNull();
  });
});

describe("the size", () => {
  it("changes as the desk is seen, turned or not", () => {
    const flat = desk("double", 300, 300);
    const upright = desk("double", 300, 300, { rotation: 90 });
    expect(seenBox(resized(flat, 20, 0, "top"))).toMatchObject({ w: 180, h: 60 });
    expect(seenBox(resized(upright, 20, 0, "top"))).toMatchObject({ w: 80, h: 160 });
    expect(seenBox(resized(upright, 0, 20, "top"))).toMatchObject({ w: 60, h: 180 });
    // It grows from the corner that is nearest the front, on the left.
    expect(at(resized(upright, 20, 20, "top"))).toEqual(at(upright));
  });

  it("leaves room for the names in the seats, and stays on the floor", () => {
    let d = desk("double", 300, 300);
    for (let i = 0; i < 20; i++) d = resized(d, -20, -20, "top");
    expect([d.w, d.h]).toEqual([80, 40]);
    let g = desk("group6", ROOM_W - 240, ROOM_H - 120);
    for (let i = 0; i < 60; i++) g = resized(g, 20, 20, "top");
    expect(isOnFloor(g)).toBe(true);
    expect([g.w, g.h]).toEqual([ROOM_W, ROOM_H - 20]);
  });

  it("makes a door longer, never deeper", () => {
    const d = resized(desk("door", 0, 0), 20, 20, "top");
    expect([d.w, d.h]).toEqual([100, 16]);
  });
});

describe("a place for something new", () => {
  it("is in line with the desks that are there, and never on top of one", () => {
    const all: Desk[] = [];
    for (let i = 0; i < 30; i++) {
      const spot = freeSpot(all, { w: 160, h: 60 }, "top");
      if (!spot) break;
      const next = desk("double", spot.x, spot.y);
      expect(isOnFloor(next)).toBe(true);
      expect(all.some((d) => overlaps(seenBox(d), seenBox(next)))).toBe(false);
      all.push(next);
    }
    expect(all.length).toBeGreaterThanOrEqual(20);
    // The first four make the front row, with the same gap between them.
    expect(all.slice(0, 4).map(at)).toEqual([[40, FIRST_ROW], [260, FIRST_ROW], [480, FIRST_ROW], [700, FIRST_ROW]]);
  });

  it("goes on with the row that is there, then starts the next one under the first desk", () => {
    const three = [90, 370, 650].map((x) => desk("double", x, 200));
    const spot = freeSpot(three.slice(0, 2), { w: 160, h: 60 }, "top");
    expect(spot).toEqual({ x: 650, y: 200 });
    expect(freeSpot(three, { w: 160, h: 60 }, "top", 200)).toEqual({ x: 90, y: 300 });
    // The teacher's desk isn't a row.
    expect(freeSpot([desk("teacher", 380, 40)], { w: 160, h: 60 }, "top")).toEqual({ x: 40, y: FIRST_ROW });
  });

  it("starts from the front, whichever wall that is", () => {
    const size = { w: 100, h: 60 };
    expect(freeSpot([], size, "bottom")).toEqual({ x: 40, y: ROOM_H - FIRST_ROW - 60 });
    expect(freeSpot([], size, "left")).toEqual({ x: FIRST_ROW, y: 40 });
    expect(freeSpot([], size, "right")).toEqual({ x: ROOM_W - FIRST_ROW - 100, y: 40 });
  });

  it("stays on the part of the room that can be seen, when it's asked to", () => {
    const view = { x: 400, y: 300, w: 300, h: 300 };
    const spot = freeSpot([], { w: 160, h: 60 }, "top", FIRST_ROW, view)!;
    expect(spot.x).toBeGreaterThanOrEqual(400);
    expect(spot.x + 160).toBeLessThanOrEqual(700);
    expect(spot.y).toBeGreaterThanOrEqual(300);
  });

  it("isn't there when the room is full", () => {
    expect(freeSpot([desk("label", 0, 0, { w: ROOM_W, h: ROOM_H })], { w: 80, h: 60 }, "top")).toBeNull();
  });
});

describe("a copy", () => {
  const copy = (selected: Desk[], all: Desk[], front: FrontEdge = "top") => {
    const to = copyShift(selected, all, front);
    return to && shifted(selected, to.dx, to.dy);
  };

  it("goes beside the desk, clear of it", () => {
    const d = desk("double", 100, 200);
    expect(at(copy([d], [d])![0])).toEqual([320, 200]);
  });

  it("keeps the gap that the row has", () => {
    const row = [desk("double", 100, 200), desk("double", 290, 200)];
    expect(at(copy([row[1]], row)![0])).toEqual([480, 200]);
  });

  it("goes the other way when something is there or the wall is", () => {
    const d = desk("double", ROOM_W - 180, 200);
    expect(at(copy([d], [d])![0])).toEqual([ROOM_W - 180 - 220, 200]);
  });

  it("puts a row behind itself, away from the front", () => {
    const row = [0, 1, 2].map((i) => desk("double", 90 + i * 280, 200));
    expect(copy(row, row)!.map(at)).toEqual([[90, 300], [370, 300], [650, 300]]);
    expect(copy(row, row, "bottom")!.map(at)).toEqual([[90, 100], [370, 100], [650, 100]]);
  });

  it("goes to a free place when both sides are taken, and nowhere when there is none", () => {
    const all = [0, 1, 2, 3].flatMap((i) => [0, 1, 2].map((j) => desk("double", 40 + i * 220, 130 + j * 100)));
    const next = copy([all[4]], all)!;
    expect(all.some((d) => overlaps(seenBox(d), seenBox(next[0])))).toBe(false);
    const full = desk("label", 0, 20, { w: ROOM_W, h: ROOM_H - 20 });
    expect(copy([full], [full])).toBeNull();
  });
});

describe("lining up", () => {
  const boxes = (desks: Desk[] | null) => desks!.map(seenBox);

  it("makes neat rows and columns of desks that nearly stand in them", () => {
    const wonky = [[95, 140], [382, 133], [644, 146], [104, 235], [365, 228], [655, 241], [88, 338], [371, 329], [648, 331]].map(([x, y]) => desk("double", x, y));
    const neat = boxes(linedUp(wonky, "neat", "top"));
    expect(new Set(neat.map((b) => b.x)).size).toBe(3);
    expect(new Set(neat.map((b) => b.y)).size).toBe(3);
    const columns = [neat[0].x, neat[1].x, neat[2].x];
    expect(Math.abs(columns[1] - columns[0] - (columns[2] - columns[1]))).toBeLessThanOrEqual(10);
    // Each stays about where it was.
    wonky.forEach((d, i) => expect(Math.hypot(d.x - neat[i].x, d.y - neat[i].y)).toBeLessThan(25));
  });

  it("puts them in one row or one column, spread out if they'd be on top of each other", () => {
    const row = boxes(linedUp([desk("double", 100, 100), desk("double", 400, 160), desk("double", 700, 130)], "row", "top"));
    expect(new Set(row.map((b) => b.y)).size).toBe(1);
    expect(row.map((b) => b.x)).toEqual([100, 400, 700]);
    const pile = boxes(linedUp([desk("double", 100, 100), desk("double", 120, 200), desk("double", 140, 300)], "row", "top"));
    expect(new Set(pile.map((b) => b.y)).size).toBe(1);
    pile.forEach((a, i) => pile.slice(i + 1).forEach((b) => expect(overlaps(a, b)).toBe(false)));
    const column = boxes(linedUp([desk("double", 100, 100), desk("single", 160, 300)], "column", "top"));
    expect(column[0].x + column[0].w / 2).toBe(column[1].x + column[1].w / 2);
  });

  it("evens out the gaps, with the first and last where they are", () => {
    const across = boxes(linedUp([desk("single", 100, 100), desk("single", 210, 100), desk("single", 500, 100)], "gapsAcross", "top"));
    expect(across.map((b) => b.x)).toEqual([100, 300, 500]);
    const down = boxes(linedUp([desk("single", 100, 100), desk("single", 100, 170), desk("single", 100, 500)], "gapsDown", "top"));
    expect(down.map((b) => b.y)).toEqual([100, 300, 500]);
  });

  it("doesn't when there's no room for them in one line", () => {
    const many = Array.from({ length: 8 }, (_, i) => desk("double", 20 + (i % 4) * 200, 100 + Math.floor(i / 4) * 100));
    expect(linedUp(many, "row", "top")).toBeNull();
    // Nor when it would put one on top of another.
    const shuffled = [desk("group6", 100, 100), desk("double", 130, 230)];
    const out = linedUp(shuffled, "neat", "top");
    expect(out === null || !overlaps(seenBox(out[0]), seenBox(out[1]))).toBe(true);
  });
});

describe("the box round desks", () => {
  it("is the one that is seen, for a turned desk too", () => {
    expect(seenBox(desk("double", 100, 200, { rotation: 90 }))).toEqual({ x: 150, y: 150, w: 60, h: 160 });
    expect(seenBox(desk("double", 100, 200, { rotation: 180 }))).toEqual({ x: 100, y: 200, w: 160, h: 60 });
    expect(boxRound([])).toBeNull();
  });
});
