// The seating plan read as a list of tables — what the teaching strip shows
// instead of the drawn room. Pure, so the ordering is unit-tested.

import { Desk, DeskShape, FrontEdge, SEAT_COUNTS, SeatAssignment } from "./types";
import { frontness } from "./seating";

const hasSeats = (d: Desk) => SEAT_COUNTS[d.shape] > 0;

/** The number in a name like "Desk 7"; 0 in any other. */
const numberIn = (name: string) => Number(/^desk (\d{1,6})$/i.exec(name.trim())?.[1] ?? 0);

/**
 * The number for the next new desk. A number isn't given twice: not one that a
 * desk in the room has, and not one that a saved lesson names (`history`: the
 * names of the desks in it), whose desk may since have gone.
 */
export function nextDeskNumber(desks: Desk[], history: Iterable<string> = []): number {
  let highest = 0;
  for (const d of desks) highest = Math.max(highest, d.number, numberIn(d.label));
  for (const name of history) highest = Math.max(highest, numberIn(name));
  return highest + 1;
}

/**
 * Every desk with seats has a number of its own. In a layout saved before desks
 * had one (or by an older version, which drops them) they get theirs as they
 * were counted then, in the layout's order, so the history's "Desk 4" is still
 * that desk. One added by hand, or with another desk's number, gets the next.
 */
export function withDeskNumbers(desks: Desk[], history: Iterable<string> = []): Desk[] {
  const given = new Set<number>();
  const keeps = desks.map((d) => {
    const isOwn = hasSeats(d) && Number.isInteger(d.number) && d.number > 0 && !given.has(d.number);
    if (isOwn) given.add(d.number);
    return isOwn;
  });
  // (Nothing numbered yet: from 1, whatever a desk is called or the history has.)
  let next = given.size === 0 ? 1 : nextDeskNumber(desks.filter((_, i) => keeps[i]), history);
  return desks.map((d, i) => {
    if (keeps[i]) return d;
    const number = hasSeats(d) ? next++ : 0;
    return d.number === number ? d : { ...d, number };
  });
}

/** What the things without seats are called until they get a name. */
const PLAIN_NAMES: Partial<Record<DeskShape, string>> = { teacher: "Teacher", door: "Door", window: "Window", label: "Label" };

/** What an item in the room is called without a name of its own: a desk with seats goes by its number. */
export const plainName = (d: Pick<Desk, "shape" | "number">): string => PLAIN_NAMES[d.shape] ?? `Desk ${d.number}`;

export const itemName = (d: Desk): string => d.label.trim() || plainName(d);

/**
 * Each seat-bearing desk's display label: its own label, or "Desk n" by its
 * number. Lesson history stores these labels, so every view must use the same
 * fallback.
 */
export function deskDisplayLabels(desks: Desk[]): Map<string, string> {
  return new Map(desks.filter(hasSeats).map((d) => [d.id, itemName(d)]));
}

/** Desks whose centres are this close front-to-back count as one row. */
const ROW_TOLERANCE = 40;

/**
 * The desks with seats as the teacher sees them from the front of the room:
 * the front row first, each row in order across.
 */
export function deskRows(desks: Desk[], frontEdge: FrontEdge): Desk[][] {
  const across = (d: Desk) => (frontEdge === "top" || frontEdge === "bottom" ? d.x + d.w / 2 : d.y + d.h / 2);
  const back = (d: Desk) => frontness(d.x + d.w / 2, d.y + d.h / 2, frontEdge);
  const rows: Desk[][] = [];
  // Each desk goes to the row of the front-most desk within tolerance, so a
  // slightly staggered desk still sorts across its row rather than behind it.
  for (const d of desks.filter(hasSeats).sort((a, b) => back(a) - back(b))) {
    const row = rows[rows.length - 1];
    if (row && back(d) - back(row[0]) <= ROW_TOLERANCE) row.push(d);
    else rows.push([d]);
  }
  return rows.map((row) => row.sort((a, b) => across(a) - across(b)));
}

export interface TableGroup {
  deskId: string;
  label: string;
  /** Seated students, in seat order. */
  studentIds: string[];
}

/**
 * The plan's occupied desks as tables, ordered as the teacher sees the room
 * from the front. Empty desks are left out — the strip is for the students who
 * are actually there.
 */
export function groupSeatsByTable(desks: Desk[], planSeats: SeatAssignment[], frontEdge: FrontEdge): TableGroup[] {
  const labels = deskDisplayLabels(desks);
  const seated = new Map<string, SeatAssignment[]>();
  for (const s of planSeats) if (s.studentId) seated.set(s.deskId, [...(seated.get(s.deskId) ?? []), s]);
  return deskRows(desks.filter((d) => seated.has(d.id)), frontEdge)
    .flat()
    .map((d) => ({
      deskId: d.id,
      label: labels.get(d.id) ?? d.id,
      studentIds: seated.get(d.id)!.sort((a, b) => a.seatIndex - b.seatIndex).map((s) => s.studentId),
    }));
}
