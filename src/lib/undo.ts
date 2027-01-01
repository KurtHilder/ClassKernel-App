// Taking a change back, for the Undo on a message. Each of these works on the
// list as it is when Undo is pressed, not on a copy from before the change, so
// whatever has changed since, here or on another computer, stays.

import { AttendanceEntry, SeatAssignment } from "./types";

/** The message buttons that take a change back (not Update or OK). */
const UNDO_LABELS = new Set(["Undo", "Restore"]);

/** Whether a message's button takes a change back: Ctrl+Z presses those, and they go when another class opens. */
export function isUndo(toast: { actionLabel?: string } | null): boolean {
  return UNDO_LABELS.has(toast?.actionLabel ?? "");
}

/**
 * The register with the marks an action made (`made`) taken back: each goes
 * back to that student's mark from before it (`before`), or to none. A mark
 * that is no longer the one the action made was changed since, so it stays.
 */
export function takeBackMarks(now: AttendanceEntry[], made: AttendanceEntry[], before: AttendanceEntry[]): AttendanceEntry[] {
  const key = (e: AttendanceEntry) => `${e.date}|${e.studentId}`;
  const madeFor = new Map(made.map((e) => [key(e), e]));
  const kept = now.filter((e) => {
    const m = madeFor.get(key(e));
    return !m || e.status !== m.status || e.note !== m.note;
  });
  const marked = new Set(kept.map(key));
  return [...kept, ...before.filter((e) => !marked.has(key(e)))];
}

/** A row taken out of a list, put back where it was in it (`before`), unless it is there again already. */
export function putBack<T>(now: T[], gone: T, before: T[], key: (row: T) => string): T[] {
  const same = (row: T) => key(row) === key(gone);
  if (now.some(same)) return now;
  const next = [...now];
  next.splice(before.findIndex(same), 0, gone);
  return next;
}

/** Seats that were cleared, put back: each one still empty, for a student who hasn't been given another in that plan since. */
export function putBackSeats(now: SeatAssignment[], seats: SeatAssignment[]): SeatAssignment[] {
  const free = (seat: SeatAssignment) =>
    !now.some(
      (s) =>
        s.planName === seat.planName &&
        (s.studentId === seat.studentId || (s.studentId && s.deskId === seat.deskId && s.seatIndex === seat.seatIndex)),
    );
  return [...now, ...seats.filter(free)];
}

/**
 * The seating with what an action made of it (`made`) put back to what it was
 * before. A student who isn't in the seat that the action left them in was
 * given another since, and keeps it.
 */
export function takeBackSeats(now: SeatAssignment[], made: SeatAssignment[], before: SeatAssignment[]): SeatAssignment[] {
  const key = (s: SeatAssignment) => JSON.stringify([s.planName, s.studentId, s.deskId, s.seatIndex]);
  const left = new Set(made.map(key));
  return putBackSeats(now.filter((s) => !left.has(key(s))), before);
}

/**
 * A list with what an action changed in it (from `before` to `made`) put back:
 * the rows that it added go, and those that it took out or changed are as they
 * were. What has changed since stays.
 */
export function takeBackRows<T>(now: T[], made: T[], before: T[]): T[] {
  const key = (row: T) => JSON.stringify(row);
  const [had, has] = [new Set(before.map(key)), new Set(made.map(key))];
  const kept = now.filter((row) => had.has(key(row)) || !has.has(key(row)));
  const there = new Set(kept.map(key));
  return [...kept, ...before.filter((row) => !has.has(key(row)) && !there.has(key(row)))];
}
