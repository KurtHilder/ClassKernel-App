// One room for several classes: they share its drawing, and each has its own
// seating in it.

import { safeClassName } from "./classNames";
import { SeatSlot, allSeatSlots, frontness, seatSlots, seatsInRoom } from "./seating";
import { deskRows } from "./tables";
import { ClassInfo, Desk, FrontEdge, SEAT_COUNTS, SeatAssignment } from "./types";

/** A typed room name as a folder name: as for a class, and not one that would be hidden. */
export const safeRoomName = (typed: string): string => safeClassName(typed).replace(/^[\s.]+/, "");

/** Whether two names are one room: folder names on Windows ignore case. */
export const isSameRoom = (a: string, b: string): boolean => a.trim().toLowerCase() === b.trim().toLowerCase();

/** Classes and rooms as a teacher lists them: 8A, 9B, 10C. */
export const inOrder = (a: string, b: string): number => a.localeCompare(b, undefined, { numeric: true });

/** The classes that have this shared room. */
export const classesWith = <T extends Pick<ClassInfo, "name" | "layout">>(room: string, classes: T[]): T[] =>
  classes.filter((c) => !!c.layout && isSameRoom(c.layout, room)).sort((a, b) => inOrder(a.name, b.name));

/** Who has this shared room, to name them: the open class, and the others that aren't archived. */
export const whoHas = (room: string, classes: ClassInfo[], open: string | null): string[] =>
  classesWith(room, classes).flatMap((c) => (!c.archived || c.name === open ? [c.name] : []));

/**
 * The names that rooms have. Also that of a room which a class should have, but
 * which isn't there: its files may still turn up, and would get mixed with
 * those of another room of that name.
 */
export const takenNames = (rooms: string[], classes: Array<Pick<ClassInfo, "layout">>): string[] => [...rooms, ...classes.flatMap((c) => c.layout || [])];

/** What to call the room that a class has had to itself, once others share it: what the class calls it, if no other room has that name. */
export function nameForRoom({ name, room }: Pick<ClassInfo, "name" | "room">, taken: string[]): string {
  const called = safeRoomName(room);
  const names = called ? [called, `${called} (${name})`] : [`${name}'s room`];
  for (let n = 2; ; n++) {
    const free = names.find((x) => !taken.some((t) => isSameRoom(t, x)));
    if (free) return free;
    names.push(`${names[0]} ${n}`);
  }
}

/** A room, as far as it matters for who sits where. */
export interface Floor {
  desks: Desk[];
  front: FrontEdge;
}

const seatKey = (s: { deskId: string; seatIndex: number }) => `${s.deskId}|${s.seatIndex}`;

/** Two rooms drawn apart from each other can be this far out of line as a whole. */
const APART = 120;
/** Seats this close are at the same place: half a seat. */
const NEAR = 40;

/** The seats at the same place in both, each once, the nearest first. */
function atSamePlace(from: SeatSlot[], to: SeatSlot[]): Array<[SeatSlot, SeatSlot]> {
  const gap = (a: SeatSlot, b: SeatSlot, { x, y }: { x: number; y: number }) => Math.hypot(b.x - a.x - x, b.y - a.y - y);
  // The one room is laid on the other so that the most seats meet.
  let by = { x: 0, y: 0 };
  let most = 0;
  const shifts = from.flatMap((a) => to.map((b) => ({ x: b.x - a.x, y: b.y - a.y })));
  for (const shift of [by, ...shifts.filter((s) => Math.hypot(s.x, s.y) <= APART).sort((a, b) => Math.hypot(a.x, a.y) - Math.hypot(b.x, b.y))]) {
    const met = from.filter((a) => to.some((b) => gap(a, b, shift) <= NEAR)).length;
    if (met > most) [most, by] = [met, shift];
  }
  const near = from.flatMap((a) => to.map((b) => ({ a, b, gap: gap(a, b, by) }))).filter((p) => p.gap <= NEAR);
  const used = new Set<SeatSlot>();
  const pairs: Array<[SeatSlot, SeatSlot]> = [];
  for (const { a, b } of near.sort((p, q) => p.gap - q.gap)) {
    if (used.has(a) || used.has(b)) continue;
    used.add(a).add(b);
    pairs.push([a, b]);
  }
  return pairs;
}

/** Which seat of the one room each seat of the other is, by its key. */
function sameSeats(from: Floor, to: Floor): Map<string, SeatSlot> {
  const pairs: Array<[SeatSlot, SeatSlot]> = [];
  // A desk that is in both: one is a copy of the other, or both came from the same one.
  const isSame = (a: Desk, b: Desk) => a.id === b.id && SEAT_COUNTS[a.shape] > 0 && SEAT_COUNTS[a.shape] === SEAT_COUNTS[b.shape];
  const both = from.desks.flatMap((a) => to.desks.filter((b) => isSame(a, b)).map((b) => [a, b]));
  for (const [a, b] of both) seatSlots(a).forEach((slot, i) => pairs.push([slot, seatSlots(b)[i]]));

  // Drawn twice, but with the same desks in the same rows: seat by seat, as they are seen from the front.
  const [rows, rowsTo] = [deskRows(from.desks, from.front), deskRows(to.desks, to.front)];
  const seatsOf = (r: Desk[][]) => JSON.stringify(r.map((row) => row.map((d) => SEAT_COUNTS[d.shape])));
  if (both.length === 0 && seatsOf(rows) === seatsOf(rowsTo)) {
    const seen = (d: Desk, front: FrontEdge) => {
      const across = (s: SeatSlot) => (front === "top" || front === "bottom" ? s.x : s.y);
      return seatSlots(d).sort((a, b) => Math.round(frontness(a.x, a.y, front) - frontness(b.x, b.y, front)) || across(a) - across(b));
    };
    const desks = rowsTo.flat();
    rows.flat().forEach((d, i) => seen(d, from.front).forEach((slot, j) => pairs.push([slot, seen(desks[i], to.front)[j]])));
  } else {
    const ids = new Set(both.map(([a]) => a.id));
    const rest = ({ desks }: Floor) => allSeatSlots(desks.filter((d) => !ids.has(d.id)));
    pairs.push(...atSamePlace(rest(from), rest(to)));
  }
  return new Map(pairs.map(([a, b]) => [seatKey(a), b]));
}

/**
 * A class's seating once it has another room: every student in the same seat,
 * as far as it's there. The others keep theirs on file, as for a desk that was
 * deleted: they have it back if the class goes back.
 */
export function carrySeats(seating: SeatAssignment[], from: Floor, to: Floor): SeatAssignment[] {
  const same = sameSeats(from, to);
  const isHere = new Set(seatsInRoom(seating, from.desks));
  const seatInPlan = (s: SeatAssignment) => `${s.planName}|${seatKey(s)}`;
  const carried = new Map<string, SeatAssignment>();
  const next = seating.map((s) => {
    const seat = isHere.has(s) ? same.get(seatKey(s)) : undefined;
    if (!seat) return s;
    const row = { ...s, deskId: seat.deskId, seatIndex: seat.seatIndex };
    carried.set(seatInPlan(row), row);
    return row;
  });
  // The seat that someone had in this room at an earlier time can be another student's now.
  return next.filter((s) => (carried.get(seatInPlan(s)) ?? s) === s);
}

/** The students who have a seat in the one room, and in the same plan none in the other. */
export function losingSeats(before: SeatAssignment[], from: Desk[], after: SeatAssignment[], to: Desk[]): Set<string> {
  const key = (s: SeatAssignment) => `${s.planName}|${s.studentId}`;
  const has = new Set(seatsInRoom(after, to).map(key));
  return new Set(seatsInRoom(before, from).filter((s) => s.studentId && !has.has(key(s))).map((s) => s.studentId));
}
