// Ready arrangements of desks for a room: rows, groups, a horseshoe, or one
// each for a test. Each is worked out as it is seen from the front of the
// room, `along` the front wall and `deep` into the room from it, then put
// round to whichever wall the whiteboard is on.

import { ROOM_H, ROOM_W, seenBox } from "./room";
import { FIRST_ROW, STEP, freeSpot, overlaps, usualGaps } from "./roomGeometry";
import { DEFAULT_DESK_SIZES, Desk, DeskShape, FrontEdge, SEAT_COUNTS } from "./types";

export type ArrangementKind = "rows" | "groups" | "horseshoe" | "test";

export interface Arrangement {
  kind: ArrangementKind;
  /** Rows of desks from front to back, and desks in each (not the horseshoe's). */
  rows: number;
  across: number;
  /** Seats at each desk: 1 or 2, or 4 or 6 at a group. */
  seats: number;
  /** The desks in a horseshoe: a second one inside the first when they don't all fit. */
  desks: number;
}

/** A desk's place and size; the rest (its id, number and colours) is given when it goes in. */
export type Placed = Pick<Desk, "shape" | "x" | "y" | "w" | "h" | "rotation">;

const SHAPES: Record<number, DeskShape> = { 1: "single", 2: "double", 4: "group4", 6: "group6" };
/** The seats a desk can have, by arrangement. */
export const SEATS_AT: Record<ArrangementKind, readonly number[]> = { rows: [1, 2], groups: [4, 6], horseshoe: [1, 2], test: [1] };

/** Kept clear at the side walls and at the back. */
const SIDE = 40;
const BACK = 30;
/** The least gap between two desks, along a row or from one row to the next. */
const LEAST = 20;
/** The teacher's desk, in front of the rows: how far from the front wall. */
const TEACHER_AT = 40;
/** From one horseshoe to the one inside it: a desk's depth and a way through. */
const INSIDE = 120;

/** The gaps desks are spread out to where there's room: further apart for a test. */
const WIDEST: Record<ArrangementKind, { along: number; deep: number }> = {
  rows: { along: 120, deep: 60 },
  groups: { along: 120, deep: 60 },
  horseshoe: { along: 0, deep: 0 },
  test: { along: 160, deep: 120 },
};

/** The room as seen from its front: how wide, and how deep. */
const roomFrom = (front: FrontEdge) => (front === "top" || front === "bottom" ? { width: ROOM_W, depth: ROOM_H } : { width: ROOM_H, depth: ROOM_W });

interface Spot {
  shape: DeskShape;
  along: number;
  deep: number;
  /** Stood end on to the front, as down the side of a horseshoe. */
  isEndOn?: boolean;
}

/** A desk as seen from the front, put round to the wall that the front is. */
function stood({ shape, along, deep, isEndOn = false }: Spot, front: FrontEdge): Placed {
  const { w, h } = DEFAULT_DESK_SIZES[shape];
  const isSideways = front === "left" || front === "right";
  const far = isEndOn ? w : h;
  const [x, y] =
    front === "top" ? [along, deep]
    : front === "bottom" ? [along, ROOM_H - deep - far]
    : front === "left" ? [deep, along]
    : [ROOM_W - deep - far, along];
  const rotation = isSideways !== isEndOn ? 90 : 0;
  const box = seenBox({ x: 0, y: 0, w, h, rotation });
  return { shape, x: x - box.x, y: y - box.y, w, h, rotation };
}

const most = (room: number, size: number, gap: number) => Math.max(1, Math.floor((room + gap) / (size + gap)));
/** The gap between `count` things of one size spread over a length: a whole number of steps, at most `widest`. */
const spread = (room: number, size: number, count: number, widest: number) =>
  count < 2 ? 0 : Math.min(widest, Math.floor((room - count * size) / (count - 1) / (2 * STEP)) * 2 * STEP);

/** One horseshoe: the desks along its back and down each side, and how far its back is from the front wall. */
interface Shoe {
  back: number;
  side: number;
  backAt: number;
}

/**
 * The best horseshoe for each number of desks that fits: about half as long
 * again across the back as down a side, and a second one inside it only for
 * more desks than the first can take.
 */
function horseshoes(seats: number, front: FrontEdge): Map<number, Shoe[]> {
  const { width, depth } = roomFrom(front);
  const key = `${seats}|${width}`;
  const known = worked.get(key);
  if (known) return known;
  const { w, h } = DEFAULT_DESK_SIZES[SHAPES[seats]];
  /** Every one that fits, the outer (0) or the inner (1): its sides stand on the ends of the back, with a way through between them. */
  const fitting = (i: number): Shoe[] => {
    const backAt = depth - BACK - h - i * INSIDE;
    const back = Math.floor((width - 2 * (SIDE + i * INSIDE)) / w);
    const side = Math.floor((backAt - LEAST - FIRST_ROW) / w);
    return Array.from({ length: back * (side + 1) }, (_, k) => ({ back: 1 + (k % back), side: Math.floor(k / back), backAt })).filter(
      (u) => u.side === 0 || u.back * w >= 3 * h,
    );
  };
  const count = (u: Shoe) => u.back + 2 * u.side;
  const uneven = (u: Shoe) => Math.abs(u.back - 1.5 * u.side);
  const best = new Map<number, { cost: number; shoes: Shoe[] }>();
  const offer = (cost: number, ...shoes: Shoe[]) => {
    const n = shoes.reduce((sum, u) => sum + count(u), 0);
    if (cost < (best.get(n)?.cost ?? Infinity)) best.set(n, { cost, shoes });
  };
  const outer = fitting(0);
  const most = Math.max(...outer.map(count));
  for (const u of outer) {
    offer(uneven(u), u);
    for (const v of fitting(1)) {
      // Clear of the outer one's sides. One desk alone in the middle is a last resort.
      if (v.back * w <= u.back * w - 2 * INSIDE) offer(3 + uneven(u) + uneven(v) + (v.back === 1 ? 4 : 0) + 0.8 * (most - count(u)), u, v);
    }
  }
  const all = new Map([...best].map(([n, { shoes }]) => [n, shoes]));
  worked.set(key, all);
  return all;
}
/** Worked out once for each kind of desk and way round. */
const worked = new Map<string, Map<number, Shoe[]>>();

/** The most that fit in the room: rows, desks in a row, or desks in the horseshoe. */
export function mostOf(seats: number, front: FrontEdge): { rows: number; across: number; desks: number } {
  const { width, depth } = roomFrom(front);
  const { w, h } = DEFAULT_DESK_SIZES[SHAPES[seats]];
  return {
    rows: most(depth - BACK - FIRST_ROW, h, LEAST),
    across: most(width - 2 * SIDE, w, LEAST),
    desks: Math.max(...horseshoes(seats, front).keys()),
  };
}

/** An arrangement with its numbers brought within what fits. */
export function fitted(a: Arrangement, front: FrontEdge): Arrangement {
  const seats = SEATS_AT[a.kind].includes(a.seats) ? a.seats : SEATS_AT[a.kind][SEATS_AT[a.kind].length - 1];
  const max = mostOf(seats, front);
  const within = (v: number, hi: number) => Math.max(1, Math.min(hi, v));
  return { kind: a.kind, seats, rows: within(a.rows, max.rows), across: within(a.across, max.across), desks: within(a.desks, max.desks) };
}

/** Rows and desks in a row for at least `count` desks: the fewest left over, then the nearest to `wider` more across than deep. */
function grid(count: number, max: { rows: number; across: number }, wider: number): { rows: number; across: number } {
  let best = { rows: max.rows, across: max.across };
  let least = Infinity;
  for (let across = 1; across <= max.across; across++) {
    const rows = Math.ceil(count / across);
    if (rows > max.rows) continue;
    const cost = (rows * across - count) * 100 + Math.abs(across - rows - wider);
    if (cost < least) [least, best] = [cost, { rows, across }];
  }
  return best;
}

/** A class of no size yet: as many as many classes have. */
const USUAL_CLASS = 24;

/**
 * The arrangement to start from: enough seats for everyone in the class, where
 * they fit, with as many at each desk as asked, or else the usual number.
 */
export function suggested(kind: ArrangementKind, students: number, front: FrontEdge, seatsAt?: number): Arrangement {
  const count = students || USUAL_CLASS;
  const holds = (seats: number) => {
    const most = mostOf(seats, front);
    return kind === "horseshoe" ? most.desks : most.rows * most.across;
  };
  const usual = { rows: [2], groups: [4, 6], horseshoe: [2, 1], test: [1] }[kind];
  const seats = seatsAt ?? usual.find((n) => holds(n) * n >= count) ?? usual[usual.length - 1];
  const max = mostOf(seats, front);
  const desks = Math.ceil(count / seats);
  const start = { kind, seats, desks, rows: 1, across: 1 };
  if (kind === "groups") Object.assign(start, grid(desks, max, 1));
  if (kind === "test") Object.assign(start, grid(desks, max, 2));
  if (kind === "rows") {
    // Three doubles across leave a way through on both sides; more only when they must.
    start.across = Math.min(max.across, Math.max(seats === 1 ? 5 : 3, Math.ceil(desks / max.rows)));
    start.rows = Math.ceil(desks / start.across);
  }
  return fitted(start, front);
}

/** Rows to add to a room: for those without a seat yet, or one row, and no more than there is space for. */
export function suggestedRows(desks: Desk[], students: number, front: FrontEdge): Arrangement {
  const short = students - seatCount(desks);
  let a = short > 0 ? suggested("rows", short, front) : { kind: "rows" as const, rows: 1, across: 3, seats: 2, desks: 1 };
  while (a.rows * a.across > 1 && !rowsBeside(a, desks, front)) a = a.rows > 1 ? { ...a, rows: a.rows - 1 } : { ...a, across: a.across - 1 };
  return a;
}

export const seatsIn = (a: Arrangement): number => a.seats * (a.kind === "horseshoe" ? a.desks : a.rows * a.across);

function rowsOf(a: Arrangement, front: FrontEdge): Spot[] {
  const { width, depth } = roomFrom(front);
  const shape = SHAPES[a.seats];
  const { w, h } = DEFAULT_DESK_SIZES[shape];
  const gap = spread(width - 2 * SIDE, w, a.across, WIDEST[a.kind].along);
  const behind = spread(depth - BACK - FIRST_ROW, h, a.rows, WIDEST[a.kind].deep);
  const from = (width - a.across * w - (a.across - 1) * gap) / 2;
  return Array.from({ length: a.rows * a.across }, (_, i) => ({
    shape,
    along: from + (i % a.across) * (w + gap),
    deep: FIRST_ROW + Math.floor(i / a.across) * (h + behind),
  }));
}

function horseshoeOf(a: Arrangement, front: FrontEdge): Spot[] {
  const { width } = roomFrom(front);
  const shape = SHAPES[a.seats];
  const { w, h } = DEFAULT_DESK_SIZES[shape];
  return (horseshoes(a.seats, front).get(a.desks) ?? []).flatMap(({ back, side, backAt }) => {
    const from = (width - back * w) / 2;
    // Numbered the way round: down one side, along the back and up the other.
    const sides = Array.from({ length: side }, (_, k) => backAt - LEAST - (k + 1) * w);
    return [
      ...sides.map((deep) => ({ shape, along: from, deep, isEndOn: true })).reverse(),
      ...Array.from({ length: back }, (_, k) => ({ shape, along: from + k * w, deep: backAt })),
      ...sides.map((deep) => ({ shape, along: from + back * w - h, deep, isEndOn: true })),
    ];
  });
}

const teachersDesk = (front: FrontEdge): Placed =>
  stood({ shape: "teacher", along: (roomFrom(front).width - DEFAULT_DESK_SIZES.teacher.w) / 2, deep: TEACHER_AT }, front);

/** The whole room for an arrangement: the teacher's desk at the front, then the desks from the front row back. */
export function arranged(a: Arrangement, front: FrontEdge): Placed[] {
  const spots = a.kind === "horseshoe" ? horseshoeOf(a, front) : rowsOf(a, front);
  return [teachersDesk(front), ...spots.map((s) => stood(s, front))];
}

/** Rows of desks to add beside the ones that are there, with the same gaps, or null when they don't fit in the space that's left. */
export function rowsBeside(a: Arrangement, desks: Desk[], front: FrontEdge): Placed[] | null {
  const shape = SHAPES[a.seats];
  const { w, h } = DEFAULT_DESK_SIZES[shape];
  // The first ones have the whole room to spread out in.
  if (seatCount(desks) === 0) {
    const all = rowsOf(a, front).map((s) => stood(s, front));
    if (!all.some((d) => desks.some((o) => overlaps(seenBox(d), seenBox(o))))) return all;
  }
  const now = usualGaps(desks, front);
  for (const { along, deep } of [{ along: now.along ?? 60, deep: now.deep ?? 40 }, { along: 60, deep: 40 }, { along: 40, deep: 40 }, { along: LEAST, deep: LEAST }]) {
    const wide = a.across * w + (a.across - 1) * along;
    const far = a.rows * h + (a.rows - 1) * deep;
    const isSideways = front === "left" || front === "right";
    const spot = freeSpot(desks, isSideways ? { w: far, h: wide } : { w: wide, h: far }, front);
    if (!spot) continue;
    const [from, start] = isSideways ? [spot.y, front === "left" ? spot.x : ROOM_W - spot.x - far] : [spot.x, front === "top" ? spot.y : ROOM_H - spot.y - far];
    return Array.from({ length: a.rows * a.across }, (_, i) =>
      stood({ shape, along: from + (i % a.across) * (w + along), deep: start + Math.floor(i / a.across) * (h + deep) }, front),
    );
  }
  return null;
}

/** Where a new teacher's desk goes: the middle of the front, if nothing is there. */
export function teacherSpot(desks: Desk[], front: FrontEdge): Placed | null {
  const d = teachersDesk(front);
  return desks.some((o) => overlaps(seenBox(d), seenBox(o))) ? null : d;
}

/** The seats in the room. */
export const seatCount = (desks: Array<Pick<Desk, "shape">>): number => desks.reduce((sum, d) => sum + SEAT_COUNTS[d.shape], 0);
