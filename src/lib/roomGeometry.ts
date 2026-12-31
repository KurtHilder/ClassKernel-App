// Where things stand in the room: the sums behind the room page. All of it
// works on the box a desk takes up as it is drawn (seenBox), so a turned desk
// lines up with the others, stops at the walls and gets its own space like any
// other.

import { ROOM_H, ROOM_W, ViewBox, boxRound, seenBox } from "./room";
import { seatGrid } from "./seating";
import { Desk, FrontEdge, SEAT_COUNTS } from "./types";

/** The step that desks move in: half the distance between the dots on the floor. */
export const STEP = 10;
/** Kept clear along the front wall, for the whiteboard. */
export const BOARD = 20;
/** Closer than this to lining up with something, a dragged desk does. */
const REACH = 8;
/** A door or window closer than this to a wall goes onto it. */
const WALL_REACH = 60;

const round = (v: number, step = STEP) => Math.round(v / step) * step;
const between = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

export const isFixture = (d: Pick<Desk, "shape">) => d.shape === "door" || d.shape === "window";

/** The floor that desks may stand on: the room, less the strip along the front wall. */
export function floorOf(front: FrontEdge): ViewBox {
  return {
    x: front === "left" ? BOARD : 0,
    y: front === "top" ? BOARD : 0,
    w: ROOM_W - (front === "left" || front === "right" ? BOARD : 0),
    h: ROOM_H - (front === "top" || front === "bottom" ? BOARD : 0),
  };
}

export const overlaps = (a: ViewBox, b: ViewBox): boolean =>
  a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

const isInside = (box: ViewBox, area: ViewBox): boolean =>
  box.x >= area.x && box.y >= area.y && box.x + box.w <= area.x + area.w && box.y + box.h <= area.y + area.h;

const grown = (box: ViewBox, dx: number, dy: number): ViewBox => ({ x: box.x - dx, y: box.y - dy, w: box.w + 2 * dx, h: box.h + 2 * dy });

const moved = (d: Desk, dx: number, dy: number): Desk => (dx === 0 && dy === 0 ? d : { ...d, x: d.x + dx, y: d.y + dy });

/** The desk with its box, as drawn, at (x, y). */
function placedAt(d: Desk, x: number, y: number): Desk {
  const box = seenBox(d);
  return moved(d, x - box.x, y - box.y);
}

/** How far a box must shift to be on the floor. One too big for it is lined up with its near side. */
function shiftInto(box: ViewBox, floor: ViewBox): { dx: number; dy: number } {
  return {
    dx: Math.max(floor.x, Math.min(box.x, floor.x + floor.w - box.w)) - box.x,
    dy: Math.max(floor.y, Math.min(box.y, floor.y + floor.h - box.h)) - box.y,
  };
}

const sizeOf = (desks: Desk[]): ViewBox => boxRound(desks.map(seenBox)) ?? { x: 0, y: 0, w: 0, h: 0 };

// ---------- one direction at a time ----------
// Lining up and gaps are the same sums across the room and down it: a box is
// a stretch along the direction in hand (lo to hi), beside others that it
// shares some of the other direction with (from to to).

type Axis = "x" | "y";
interface Stretch {
  lo: number;
  hi: number;
  from: number;
  to: number;
}
const stretch = (b: ViewBox, axis: Axis): Stretch =>
  axis === "x" ? { lo: b.x, hi: b.x + b.w, from: b.y, to: b.y + b.h } : { lo: b.y, hi: b.y + b.h, from: b.x, to: b.x + b.w };

const isBeside = (a: Stretch, b: Stretch) => a.from < b.to && b.from < a.to;
const isSame = (a: number, b: number) => Math.abs(a - b) < 0.5;
/** The furthest apart that two desks are still neighbours with a gap to match. */
const WIDEST_GAP = 240;

/** The nearest one before (or after) a stretch, of those beside it. */
function neighbour(me: Stretch, others: Stretch[], side: "before" | "after", slack = 0): Stretch | null {
  let best: Stretch | null = null;
  for (const o of others) {
    if (o === me || !isBeside(me, o)) continue;
    if (side === "before" ? o.hi > me.lo + slack : o.lo < me.hi - slack) continue;
    if (!best || (side === "before" ? o.hi > best.hi : o.lo < best.lo)) best = o;
  }
  return best;
}

/** What a dragged box lines up with, drawn in the room while it does. */
export interface Guide {
  /** A line along the edge or middle that two desks share, or a gap that is the same as another. */
  kind: "line" | "gap";
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

const guide = (kind: Guide["kind"], axis: Axis, a: number, b: number, c: number, d: number): Guide =>
  axis === "x" ? { kind, x1: a, y1: b, x2: c, y2: d } : { kind, x1: b, y1: a, x2: d, y2: c };

/** The places along one direction that a box could stop at, near where it is: each as how far to shift. */
function pulls(me: Stretch, others: Stretch[]): number[] {
  const out: number[] = [];
  const size = me.hi - me.lo;
  for (const o of others) {
    out.push(o.lo - me.lo, o.hi - me.hi, (o.lo + o.hi - me.lo - me.hi) / 2);
    // Right up against one beside it.
    if (isBeside(me, o)) out.push(o.hi - me.lo, o.lo - me.hi);
  }
  const before = neighbour(me, others, "before", REACH);
  const after = neighbour(me, others, "after", REACH);
  if (before) {
    const next = neighbour(before, others, "before");
    if (next && before.lo - next.hi <= WIDEST_GAP) out.push(before.hi + (before.lo - next.hi) - me.lo);
  }
  if (after) {
    const next = neighbour(after, others, "after");
    if (next && next.lo - after.hi <= WIDEST_GAP) out.push(after.lo - (next.lo - after.hi) - me.hi);
  }
  if (before && after && after.lo - before.hi >= size) out.push(before.hi + (after.lo - before.hi - size) / 2 - me.lo);
  return out;
}

/** How far to shift along one direction: to the nearest thing to line up with, or else onto the next step. */
function pull(me: Stretch, others: Stretch[], lo: number, hi: number): number {
  const fits = (shift: number) => me.lo + shift >= lo && me.hi + shift <= hi;
  let best: number | null = null;
  for (const shift of pulls(me, others)) {
    if (Math.abs(shift) <= REACH && fits(shift) && (best === null || Math.abs(shift) < Math.abs(best) - 0.01)) best = shift;
  }
  return best ?? between(round(me.lo), lo, Math.max(lo, hi - (me.hi - me.lo))) - me.lo;
}

/** The lines and equal gaps to show for a box where it is now. */
function guidesFor(box: ViewBox, others: ViewBox[]): Guide[] {
  const out: Guide[] = [];
  for (const axis of ["x", "y"] as const) {
    const me = stretch(box, axis);
    const them = others.map((o) => stretch(o, axis));
    // One line for each edge or middle that it shares, along everything on it.
    const lines = new Map<number, { from: number; to: number }>();
    const add = (at: number, o: Stretch) => {
      const line = lines.get(at) ?? { from: me.from, to: me.to };
      lines.set(at, { from: Math.min(line.from, o.from), to: Math.max(line.to, o.to) });
    };
    for (const o of them) {
      if (isSame(o.lo, me.lo)) add(me.lo, o);
      else if (isSame(o.hi, me.hi)) add(me.hi, o);
      else if (isSame(o.lo + o.hi, me.lo + me.hi)) add((me.lo + me.hi) / 2, o);
    }
    for (const [at, { from, to }] of lines) out.push(guide("line", axis, at, from, at, to));

    const before = neighbour(me, them, "before");
    const after = neighbour(me, them, "after");
    const gap = (a: Stretch, b: Stretch) => {
      const mid = (Math.max(a.from, b.from) + Math.min(a.to, b.to)) / 2;
      return { size: b.lo - a.hi, mark: guide("gap", axis, a.hi, mid, b.lo, mid) };
    };
    const beforeThat = before && neighbour(before, them, "before");
    const afterThat = after && neighbour(after, them, "after");
    const mine = [before && gap(before, me), after && gap(me, after)];
    const theirs = [beforeThat && gap(beforeThat, before), afterThat && gap(after, afterThat)];
    const marks = new Set<Guide>();
    const match = (a: { size: number; mark: Guide } | null, b: { size: number; mark: Guide } | null) => {
      if (!a || !b || a.size < STEP || a.size > WIDEST_GAP || !isSame(a.size, b.size)) return;
      marks.add(a.mark).add(b.mark);
    };
    match(mine[0], theirs[0]);
    match(mine[1], theirs[1]);
    match(mine[0], mine[1]);
    out.push(...marks);
  }
  return out;
}

// ---------- moving ----------

/** The wall that a door or window is on, if it is on one. */
export function wallOf(d: Desk): FrontEdge | null {
  const box = seenBox(d);
  const isAlong = box.w >= box.h;
  if (isAlong && box.y <= STEP) return "top";
  if (isAlong && box.y + box.h >= ROOM_H - STEP) return "bottom";
  if (!isAlong && box.x <= STEP) return "left";
  if (!isAlong && box.x + box.w >= ROOM_W - STEP) return "right";
  return null;
}

/** The wall that several doors or windows are all on. */
function sharedWall(desks: Desk[]): FrontEdge | null {
  const wall = desks.every(isFixture) ? wallOf(desks[0]) : null;
  return desks.every((d) => wallOf(d) === wall) ? wall : null;
}

/** A door or window flat against a wall, its middle as near as it can be to `at` along it. */
function onWall(d: Desk, wall: FrontEdge, at: number): Desk {
  const isUpright = wall === "left" || wall === "right";
  const [w, h] = [Math.max(d.w, d.h), Math.min(d.w, d.h)];
  const flat = { ...d, w, h, rotation: isUpright ? 90 : 0 };
  const along = between(round(at - w / 2), 0, (isUpright ? ROOM_H : ROOM_W) - w);
  return placedAt(flat, isUpright ? (wall === "left" ? 0 : ROOM_W - h) : along, isUpright ? along : wall === "top" ? 0 : ROOM_H - h);
}

/**
 * Desks being dragged, `dx` and `dy` from where they were picked up (`start`):
 * they move as one, stop at the walls, and line up with the others that they
 * pass close by. A door or window on its own goes onto the wall it is near;
 * several on one wall slide along it.
 */
export function dragged(start: Desk[], others: Desk[], dx: number, dy: number, front: FrontEdge): { desks: Desk[]; guides: Guide[] } {
  if (start.length === 1 && isFixture(start[0])) {
    const box = seenBox(start[0]);
    const x = between(box.x + box.w / 2 + dx, 0, ROOM_W);
    const y = between(box.y + box.h / 2 + dy, 0, ROOM_H);
    const walls: Array<[FrontEdge, number]> = [["top", y], ["bottom", ROOM_H - y], ["left", x], ["right", ROOM_W - x]];
    const [wall, away] = walls.reduce((a, b) => (b[1] < a[1] ? b : a));
    if (away <= WALL_REACH) return { desks: [onWall(start[0], wall, wall === "top" || wall === "bottom" ? x : y)], guides: [] };
  }
  const from = sizeOf(start);
  const wall = start.length > 1 ? sharedWall(start) : null;
  if (wall) {
    const isAcross = wall === "top" || wall === "bottom";
    const along = isAcross ? between(round(from.x + dx), 0, ROOM_W - from.w) - from.x : between(round(from.y + dy), 0, ROOM_H - from.h) - from.y;
    return { desks: shifted(start, isAcross ? along : 0, isAcross ? 0 : along), guides: [] };
  }
  // Something that stood on the strip along the front wall before may stay there.
  const floor = boxRound([floorOf(front), from])!;
  const free = { ...from, x: from.x + dx, y: from.y + dy };
  const near = shiftInto(free, floor);
  const box = { ...free, x: free.x + near.dx, y: free.y + near.dy };
  const boxes = others.filter((d) => !isFixture(d)).map(seenBox);
  box.x += pull(stretch(box, "x"), boxes.map((b) => stretch(b, "x")), floor.x, floor.x + floor.w);
  box.y += pull(stretch(box, "y"), boxes.map((b) => stretch(b, "y")), floor.y, floor.y + floor.h);
  return { desks: start.map((d) => moved(d, box.x - from.x, box.y - from.y)), guides: guidesFor(box, boxes) };
}

/** Desks moved a step with an arrow key: `dx` and `dy` are -1, 0 or 1. */
export function nudged(desks: Desk[], dx: number, dy: number, front: FrontEdge): Desk[] {
  const box = sizeOf(desks);
  const floor = desks.every(isFixture) ? { x: 0, y: 0, w: ROOM_W, h: ROOM_H } : boxRound([floorOf(front), box])!;
  // From between two steps, on to the next one.
  const step = (at: number, dir: number) => (dir > 0 ? Math.floor(at / STEP + 1) : Math.ceil(at / STEP - 1)) * STEP;
  const to = { ...box, x: dx ? step(box.x, dx) : box.x, y: dy ? step(box.y, dy) : box.y };
  const back = shiftInto(to, floor);
  return desks.map((d) => moved(d, to.x + back.dx - box.x, to.y + back.dy - box.y));
}

/**
 * Desks turned a quarter turn to the right as one block, so a row becomes a
 * column with the same gaps. Null when there isn't room for it that way round.
 */
export function turned(desks: Desk[], front: FrontEdge): Desk[] | null {
  const box = sizeOf(desks);
  const floor = boxRound([floorOf(front), box])!;
  if (box.h > floor.w || box.w > floor.h) return null;
  const cx = box.x + box.w / 2;
  const cy = box.y + box.h / 2;
  const all = desks.map((d) => {
    const x = d.x + d.w / 2 - cx;
    const y = d.y + d.h / 2 - cy;
    return { ...d, x: cx - y - d.w / 2, y: cy + x - d.h / 2, rotation: (((d.rotation + 90) % 360) + 360) % 360 };
  });
  // Onto the step before, and turned back, onto the one after: the way it came.
  const isUpright = desks[0].rotation % 180 !== 0;
  const onto = (v: number) => (isUpright ? Math.ceil(v / STEP - 1e-6) : Math.floor(v / STEP + 1e-6)) * STEP;
  const to = sizeOf(all);
  const at = { ...to, x: onto(to.x), y: onto(to.y) };
  const back = shiftInto(at, floor);
  return all.map((d) => moved(d, at.x + back.dx - to.x, at.y + back.dy - to.y));
}

/** The least room for a seat, across and down: enough for a name. */
const LEAST_SEAT = 40;

/**
 * A desk made wider and deeper as it is seen, turned or not: never too small
 * for the names in its seats, nor bigger than the floor. A door or window only
 * gets longer.
 */
export function resized(d: Desk, dw: number, dh: number, front: FrontEdge): Desk {
  const isTurned = d.rotation % 180 !== 0;
  const box = seenBox(d);
  const floor = isFixture(d) ? { x: 0, y: 0, w: ROOM_W, h: ROOM_H } : boxRound([floorOf(front), box])!;
  const { cols, rows } = seatGrid(d.shape);
  const least = { w: Math.max(cols, 1) * LEAST_SEAT, h: rows ? rows * LEAST_SEAT : 2 * STEP };
  const most = isTurned ? { w: floor.h, h: floor.w } : { w: floor.w, h: floor.h };
  const w = between(d.w + (isTurned ? dh : dw), Math.min(least.w, d.w), Math.max(most.w, d.w));
  const h = isFixture(d) ? d.h : between(d.h + (isTurned ? dw : dh), Math.min(least.h, d.h), Math.max(most.h, d.h));
  if (w === d.w && h === d.h) return d;
  const size = placedAt({ ...d, w, h }, box.x, box.y);
  const back = shiftInto(seenBox(size), floor);
  return moved(size, back.dx, back.dy);
}

// ---------- finding room ----------

/** From most room round it to none: the gaps kept across the rows and between them, and to the walls. */
const ROOMY: ReadonlyArray<{ along: number; deep: number; wall: number }> = [
  { along: 60, deep: 40, wall: 40 },
  { along: 40, deep: 40, wall: 20 },
  { along: 20, deep: 20, wall: 10 },
  { along: 0, deep: 0, wall: 0 },
];

/** The gaps that most desks have to the next one, along the rows and from row to row: new desks keep them. Null when there's none. */
export function usualGaps(desks: Desk[], front: FrontEdge): { along: number | null; deep: number | null } {
  const boxes = desks.filter((d) => SEAT_COUNTS[d.shape] > 0).map(seenBox);
  const usual = (axis: Axis) => {
    const all = boxes.map((b) => stretch(b, axis));
    const count = new Map<number, number>();
    for (const s of all) {
      const next = neighbour(s, all, "after");
      const gap = next ? next.lo - s.hi : -1;
      if (gap >= 2 * STEP && gap <= WIDEST_GAP) count.set(gap, (count.get(gap) ?? 0) + 1);
    }
    return [...count].sort((a, b) => b[1] - a[1] || a[0] - b[0])[0]?.[0] ?? null;
  };
  return front === "top" || front === "bottom" ? { along: usual("x"), deep: usual("y") } : { along: usual("y"), deep: usual("x") };
}

/** How far from the front wall the rows of desks start: the teacher's desk goes in front of them. */
export const FIRST_ROW = 130;

/**
 * A free spot for something `w` by `h`: along the rows from the front of the
 * room, in line with the desks that are there, with as much room round it as
 * there is. Null when there's nowhere without another in the way.
 * `within`: only in this part of the room (what is on the screen).
 */
export function freeSpot(desks: Desk[], size: { w: number; h: number }, front: FrontEdge, from = FIRST_ROW, within?: ViewBox): { x: number; y: number } | null {
  const isAcross = front === "top" || front === "bottom";
  const floor = floorOf(front);
  const taken = desks.map(seenBox);
  const seats = desks.filter((d) => SEAT_COUNTS[d.shape] > 0).map(seenBox);
  // How far a box's near edge is from the front wall, and back again.
  const depth = (b: ViewBox) => (front === "top" ? b.y : front === "bottom" ? ROOM_H - b.y - b.h : front === "left" ? b.x : ROOM_W - b.x - b.w);
  const at = (along: number, deep: number) =>
    front === "top" ? { x: along, y: deep }
    : front === "bottom" ? { x: along, y: ROOM_H - deep - size.h }
    : front === "left" ? { x: deep, y: along }
    : { x: ROOM_W - deep - size.w, y: along };
  const steps = (lo: number, hi: number) => Array.from({ length: Math.max(0, Math.floor((hi - lo) / (2 * STEP)) + 1) }, (_, i) => lo + i * 2 * STEP);
  const width = isAcross ? ROOM_W : ROOM_H;
  const length = isAcross ? ROOM_H : ROOM_W;
  // In line with the desks that are there, or next after them with the same gap.
  const gaps = usualGaps(desks, front);
  const next = (gap: number | null, ends: number[]) => (gap === null ? [] : ends.map((end) => end + gap));
  const inOrder = (all: number[]) => [...new Set(all)].sort((a, b) => a - b);
  const starts = inOrder([...seats.map((b) => (isAcross ? b.x : b.y)), ...next(gaps.along, seats.map((b) => (isAcross ? b.x + b.w : b.y + b.h)))]);
  const rows = inOrder([...seats.map(depth), ...next(gaps.deep, seats.map((b) => depth(b) + (isAcross ? b.h : b.w)))]).filter((d) => d >= from);
  for (const start of from > BOARD ? [from, BOARD] : [BOARD]) {
    for (const { along, deep, wall } of ROOMY) {
      const clear = grown(floor, -wall, -wall);
      const area = within ? boxIn(clear, within) : clear;
      if (!area) continue;
      for (const row of [...rows, ...steps(start, length)]) {
        for (const a of [...starts, ...steps(wall, width)]) {
          const box = { w: size.w, h: size.h, ...at(a, row) };
          if (!isInside(box, area)) continue;
          const room = isAcross ? grown(box, along, deep) : grown(box, deep, along);
          if (!taken.some((t) => overlaps(t, room))) return { x: box.x, y: box.y };
        }
      }
    }
  }
  return null;
}

/** A clear stretch of wall for a new door or window: along the sides from the front of the room, then the back. */
export function wallSpot(d: Desk, desks: Desk[], front: FrontEdge): Desk | null {
  const sides: FrontEdge[] = front === "top" || front === "bottom" ? ["right", "left"] : ["bottom", "top"];
  const back = ({ top: "bottom", bottom: "top", left: "right", right: "left" } as const)[front];
  const taken = desks.filter(isFixture).map((f) => grown(seenBox(f), 2 * STEP, 2 * STEP));
  // A door on one side and the windows on the other, as many rooms have them.
  for (const wall of [...(d.shape === "door" ? sides : sides.reverse()), back, front]) {
    const length = wall === "left" || wall === "right" ? ROOM_H : ROOM_W;
    const half = Math.max(d.w, d.h) / 2;
    const isFromEnd = wall !== back && wall !== front && (front === "bottom" || front === "right");
    for (let at = 2 * BOARD + half; at + half <= length; at += 2 * STEP) {
      const to = onWall(d, wall, isFromEnd ? length - at : at);
      if (!taken.some((t) => overlaps(t, seenBox(to)))) return to;
    }
  }
  return null;
}

/** The part of one box that is in another. */
function boxIn(a: ViewBox, b: ViewBox): ViewBox | null {
  const x = Math.max(a.x, b.x);
  const y = Math.max(a.y, b.y);
  const w = Math.min(a.x + a.w, b.x + b.w) - x;
  const h = Math.min(a.y + a.h, b.y + b.h) - y;
  return w > 0 && h > 0 ? { x, y, w, h } : null;
}

/** The gap to a desk's nearest neighbour across the room or down it, for a copy to keep; `usual` when it has none. */
function gapBeside(box: ViewBox, others: ViewBox[], axis: Axis, usual: number): number {
  const me = stretch(box, axis);
  const them = others.map((o) => stretch(o, axis));
  const before = neighbour(me, them, "before");
  const after = neighbour(me, them, "after");
  const gaps = [before && me.lo - before.hi, after && after.lo - me.hi].filter((g): g is number => g !== null && g >= 0 && g <= 2 * FIRST_ROW);
  return gaps.length ? Math.min(...gaps) : usual;
}

/**
 * How far from these desks a copy of them goes: beside them with the gap that
 * they have to their neighbours, or behind a row, and never on top of another
 * desk. Doors and windows are copied along their wall. Null when there's no
 * room for one.
 */
export function copyShift(selected: Desk[], all: Desk[], front: FrontEdge): { dx: number; dy: number } | null {
  const box = sizeOf(selected);
  const chosen = new Set(selected.map((d) => d.id));
  const floor = selected.every(isFixture) ? { x: 0, y: 0, w: ROOM_W, h: ROOM_H } : floorOf(front);
  const taken = all.map(seenBox);
  const isClear = (dx: number, dy: number, gap = 0) =>
    isInside({ ...box, x: box.x + dx, y: box.y + dy }, floor) &&
    !selected.some((d) => {
      const b = seenBox(d);
      return taken.some((t) => overlaps(grown(t, gap, gap), { ...b, x: b.x + dx, y: b.y + dy }));
    });
  const wall = sharedWall(selected);
  if (wall) {
    const isAcross = wall === "top" || wall === "bottom";
    for (let by = (isAcross ? box.w : box.h) + 2 * STEP; by < ROOM_W; by += 2 * STEP) {
      for (const to of isAcross ? [{ dx: by, dy: 0 }, { dx: -by, dy: 0 }] : [{ dx: 0, dy: by }, { dx: 0, dy: -by }]) if (isClear(to.dx, to.dy, STEP)) return to;
    }
    return null;
  }
  const others = all.filter((d) => !chosen.has(d.id) && !isFixture(d)).map(seenBox);
  const across = box.w + gapBeside(box, others, "x", 60);
  const down = box.h + gapBeside(box, others, "y", 40);
  const right = { dx: across, dy: 0 };
  const left = { dx: -across, dy: 0 };
  const below = { dx: 0, dy: down };
  const above = { dx: 0, dy: -down };
  const back = front === "bottom" ? [above, below] : [below, above];
  const sides = front === "right" ? [left, right] : [right, left];
  // A row goes on behind itself; one desk, or a column of them, beside itself.
  const isRow = selected.length > 1 && box.w > box.h;
  for (const to of isRow ? [...back, ...sides] : [...sides, ...back]) if (isClear(to.dx, to.dy)) return to;
  const spot = freeSpot(all, box, front);
  return spot && { dx: spot.x - box.x, dy: spot.y - box.y };
}

export const shifted = (desks: Desk[], dx: number, dy: number): Desk[] => desks.map((d) => moved(d, dx, dy));

// ---------- lining up several ----------

export type LineUp = "neat" | "row" | "column" | "gapsAcross" | "gapsDown";

/** Desks that stand in one another's way along a direction, as one: the columns of a block of desks, or its rows. */
function lines(desks: Desk[], axis: Axis): Desk[][] {
  const out: Array<{ hi: number; desks: Desk[] }> = [];
  const sorted = desks.map((d) => ({ d, ...stretch(seenBox(d), axis) })).sort((a, b) => a.lo + a.hi - b.lo - b.hi);
  for (const { d, lo, hi } of sorted) {
    const last = out[out.length - 1];
    // Beside the last line for less than half its own width: still a line of its own.
    if (last && last.hi - lo > (hi - lo) / 2) {
      last.desks.push(d);
      last.hi = Math.max(last.hi, hi);
    } else out.push({ hi, desks: [d] });
  }
  return out.map((l) => l.desks);
}

/** One line of desks with their middles in line, `at` the middle of them all. */
function straight(line: Desk[], axis: Axis): Desk[] {
  const middles = line.map((d) => {
    const s = stretch(seenBox(d), axis);
    return (s.lo + s.hi) / 2;
  });
  const at = round(middles.reduce((a, b) => a + b, 0) / line.length);
  return line.map((d, i) => (axis === "x" ? moved(d, at - middles[i], 0) : moved(d, 0, at - middles[i])));
}

/**
 * Lines of desks with the same gap between each and the next, the first and
 * last where they are. When they don't fit in there, `least` apart from the first on.
 */
function evenly(all: Desk[][], axis: Axis, least = 0): Desk[][] {
  if (all.length < 2) return all;
  const at = all.map((line) => stretch(sizeOf(line), axis));
  const taken = at.reduce((sum, s) => sum + s.hi - s.lo, 0);
  const span = at[at.length - 1].hi - at[0].lo;
  const gap = Math.max(least, (span - taken) / (all.length - 1));
  let to = at[0].lo;
  return all.map((line, i) => {
    const shift = (i === 0 ? to : round(to)) - at[i].lo;
    to += at[i].hi - at[i].lo + gap;
    return line.map((d) => (axis === "x" ? moved(d, shift, 0) : moved(d, 0, shift)));
  });
}

/** Whether any two of these stand on each other. */
function anyOverlap(desks: Desk[]): boolean {
  const boxes = desks.map(seenBox);
  return boxes.some((a, i) => boxes.some((b, j) => j > i && overlaps(a, b)));
}

/**
 * Several desks lined up: in one row or column, with the same gaps, or as the
 * neat rows and columns that they nearly make already. In their order in
 * `desks`; null when there isn't room, or they don't stand in rows.
 */
export function linedUp(desks: Desk[], how: LineUp, front: FrontEdge): Desk[] | null {
  let next: Desk[];
  if (how === "neat") {
    const rows = evenly(lines(desks, "y").map((l) => straight(l, "y")), "y").flat();
    next = evenly(lines(rows, "x").map((l) => straight(l, "x")), "x").flat();
  } else if (how === "row" || how === "column") {
    const [axis, along] = how === "row" ? (["y", "x"] as const) : (["x", "y"] as const);
    const inLine = straight(desks, axis).sort((a, b) => stretch(seenBox(a), along).lo - stretch(seenBox(b), along).lo);
    // Only moved along it when they'd be on top of each other.
    next = anyOverlap(inLine) ? evenly(inLine.map((d) => [d]), along, 2 * STEP).flat() : inLine;
  } else {
    const axis = how === "gapsAcross" ? "x" : "y";
    next = evenly(lines(desks, axis), axis).flat();
  }
  const floor = boxRound([floorOf(front), sizeOf(desks)])!;
  const box = sizeOf(next);
  if (box.w > floor.w || box.h > floor.h || (anyOverlap(next) && !anyOverlap(desks))) return null;
  const back = shiftInto(box, floor);
  const byId = new Map(next.map((d) => [d.id, moved(d, back.dx, back.dy)]));
  return desks.map((d) => byId.get(d.id) ?? d);
}
