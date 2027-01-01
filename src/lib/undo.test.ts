import { describe, expect, it } from "vitest";
import { AttendanceEntry, AttendanceStatus, SeatAssignment } from "./types";
import { isUndo, putBack, putBackSeats, takeBackMarks, takeBackRows, takeBackSeats } from "./undo";

const DAY = "2026-10-05";
const mark = (studentId: string, status: AttendanceStatus, note = "", date = DAY): AttendanceEntry => ({ date, studentId, status, note });
const byStudent = (entries: AttendanceEntry[]) =>
  Object.fromEntries(entries.filter((e) => e.date === DAY).map((e) => [e.studentId, e.status]));

describe("isUndo", () => {
  it("is for the buttons that take a change back", () => {
    expect(isUndo({ actionLabel: "Undo" })).toBe(true);
    expect(isUndo({ actionLabel: "Restore" })).toBe(true);
  });

  it("isn't for a button with news, a message without one, or no message", () => {
    expect(isUndo({ actionLabel: "OK" })).toBe(false);
    expect(isUndo({ actionLabel: "Update" })).toBe(false);
    expect(isUndo({})).toBe(false);
    expect(isUndo(null)).toBe(false);
  });
});

describe("takeBackMarks", () => {
  const made = ["a", "b", "c"].map((id) => mark(id, "P"));

  it("puts the register back as it was: earlier marks return, the others go", () => {
    const before = [mark("a", "L", "bus late")];
    expect(takeBackMarks(made, made, before)).toEqual(before);
  });

  it("leaves a mark changed since, and one made on another computer", () => {
    // All present, then b changed to absent, and d marked late elsewhere.
    const now = [mark("a", "P"), mark("b", "A"), mark("c", "P"), mark("d", "L")];
    expect(byStudent(takeBackMarks(now, made, [mark("b", "E")]))).toEqual({ b: "A", d: "L" });
  });

  it("leaves other days alone", () => {
    const yesterday = mark("a", "P", "", "2026-10-02");
    expect(takeBackMarks([yesterday, ...made], made, [])).toEqual([yesterday]);
  });

  it("recognises its own marks after the register has been read from its file again", () => {
    const now = made.map((e) => ({ ...e }));
    expect(takeBackMarks(now, made, [])).toEqual([]);
  });
});

describe("putBack", () => {
  const rows = ["a", "b", "c"].map((id) => ({ id, name: id.toUpperCase() }));
  const id = (r: { id: string }) => r.id;

  it("puts a row back where it was", () => {
    expect(putBack([rows[0], rows[2]], rows[1], rows, id).map(id)).toEqual(["a", "b", "c"]);
  });

  it("keeps what has changed in the other rows, and rows added since", () => {
    const now = [{ id: "a", name: "Renamed" }, rows[2], { id: "d", name: "New" }];
    const next = putBack(now, rows[1], rows, id);
    expect(next.map(id)).toEqual(["a", "b", "c", "d"]);
    expect(next[0].name).toBe("Renamed");
  });

  it("puts it at the end when the list has become shorter", () => {
    expect(putBack([rows[0]], rows[2], rows, id).map(id)).toEqual(["a", "c"]);
  });

  it("changes nothing when the row is there again already", () => {
    const now = [rows[0], { id: "b", name: "Back, and renamed" }];
    expect(putBack(now, rows[1], rows, id)).toBe(now);
  });
});

describe("putBackSeats", () => {
  const seat = (planName: string, deskId: string, seatIndex: number, studentId: string): SeatAssignment => ({
    planName,
    deskId,
    seatIndex,
    studentId,
  });
  const amy = [seat("Default", "d1", 0, "amy"), seat("Test", "d4", 1, "amy")];

  it("puts a student back in their seat in every plan", () => {
    const now = [seat("Default", "d1", 1, "ben")];
    expect(putBackSeats(now, amy)).toEqual([...now, ...amy]);
  });

  it("leaves a seat someone else has been given, and only that one", () => {
    const now = [seat("Default", "d1", 0, "ben")];
    expect(putBackSeats(now, amy)).toEqual([...now, amy[1]]);
  });

  it("never seats a student twice in a plan", () => {
    const now = [seat("Default", "d9", 0, "amy")];
    expect(putBackSeats(now, amy)).toEqual([...now, amy[1]]);
  });

  it("counts a seat with nobody in it as empty", () => {
    const now = [seat("Default", "d1", 0, "")];
    expect(putBackSeats(now, [amy[0]])).toContainEqual(amy[0]);
  });
});

describe("takeBackSeats", () => {
  const seat = (studentId: string, deskId: string, planName = "Default"): SeatAssignment => ({ planName, deskId, seatIndex: 0, studentId });
  const before = [seat("a", "d1"), seat("b", "d2"), seat("a", "d2", "Exam")];
  const made = [seat("a", "t1"), seat("b", "t2"), seat("a", "t2", "Exam")];

  it("puts everyone back where they were before the class changed rooms, in every plan", () => {
    expect(takeBackSeats(made, made, before)).toEqual(before);
    expect(takeBackSeats(made.map((s) => ({ ...s })), made, before)).toEqual(before);
  });

  it("leaves a student who has been given another seat since, and one seated since", () => {
    const now = [seat("a", "t5"), made[1], made[2], seat("c", "t1")];
    expect(takeBackSeats(now, made, before)).toEqual([now[0], now[3], before[1], before[2]]);
  });
});

describe("takeBackRows", () => {
  const row = (name: string, n = 1) => ({ name, n });
  const before = [row("a"), row("b"), row("c")];
  /** One changed, one taken out, one added. */
  const made = [row("a", 2), row("c"), row("d")];

  it("puts a list back as it was", () => {
    expect(takeBackRows(made, made, before)).toEqual([row("c"), row("a"), row("b")]);
    expect(takeBackRows(made.map((r) => ({ ...r })), made, before)).toHaveLength(3);
  });

  it("leaves what was added or taken out since", () => {
    expect(takeBackRows([...made, row("e")], made, before)).toEqual([row("c"), row("e"), row("a"), row("b")]);
    expect(takeBackRows([row("a", 2), row("d")], made, before)).toEqual([row("a"), row("b")]);
  });

  it("puts nothing back twice", () => {
    expect(takeBackRows([...made, row("b")], made, before)).toEqual([row("c"), row("b"), row("a")]);
  });
});
