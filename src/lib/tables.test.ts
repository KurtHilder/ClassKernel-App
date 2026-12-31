import { describe, expect, it } from "vitest";
import { deskDisplayLabels, deskRows, groupSeatsByTable, nextDeskNumber, withDeskNumbers } from "./tables";
import { Desk, SeatAssignment } from "./types";

const mkDesk = (id: string, x: number, y: number, label = "", shape: Desk["shape"] = "double", number = 0): Desk => ({
  id,
  label,
  shape,
  x,
  y,
  w: 160,
  h: 60,
  rotation: 0,
  color: "",
  textColor: "",
  stripColor: "",
  number,
});

const seat = (deskId: string, seatIndex: number, studentId: string): SeatAssignment => ({
  planName: "Default",
  deskId,
  seatIndex,
  studentId,
});

describe("desk numbers", () => {
  // As in a layout saved before desks had numbers.
  const older = [mkDesk("a", 0, 0), mkDesk("t", 0, 0, "", "teacher"), mkDesk("b", 0, 0, "Lab bench"), mkDesk("c", 0, 0)];
  const numbers = (desks: Desk[]) => desks.map((d) => d.number);

  it("counts the desks of an older layout in its order, as they were named then", () => {
    const desks = withDeskNumbers(older, ["Desk 12"]);
    expect(numbers(desks)).toEqual([1, 0, 2, 3]);
    const labels = deskDisplayLabels(desks);
    expect(labels.get("a")).toBe("Desk 1");
    expect(labels.has("t")).toBe(false);
    expect(labels.get("b")).toBe("Lab bench");
    expect(labels.get("c")).toBe("Desk 3");
  });

  it("keeps each desk's own number when another is taken out, moved in the list or added", () => {
    const [a, t, b, c] = withDeskNumbers(older);
    expect(deskDisplayLabels(withDeskNumbers([c, t, b])).get("c")).toBe("Desk 3");
    // Added by hand in the file, or a copied row: the next one.
    expect(numbers(withDeskNumbers([a, t, b, c, mkDesk("d", 0, 0), { ...a, id: "e" }]))).toEqual([1, 0, 2, 3, 4, 5]);
    // Not a number at all, or on something without seats.
    expect(numbers(withDeskNumbers([a, { ...t, number: 9 }, { ...b, number: 1.5 }, { ...c, number: -3 }]))).toEqual([1, 0, 2, 3]);
  });

  it("changes nothing in a layout that has them", () => {
    const desks = withDeskNumbers(older);
    expect(withDeskNumbers(desks).every((d, i) => d === desks[i])).toBe(true);
  });

  it("never gives a new desk a number that one here has, or that a saved lesson names", () => {
    const desks = withDeskNumbers(older);
    expect(nextDeskNumber([])).toBe(1);
    expect(nextDeskNumber(desks)).toBe(4);
    // Desk 9 was taken out after a lesson; "Row 2·12" isn't a number.
    expect(nextDeskNumber(desks, ["Desk 9", "Lab bench", "Row 2·12", "desk 6"])).toBe(10);
    expect(nextDeskNumber([mkDesk("x", 0, 0, "Desk 20", "double", 2)])).toBe(21);
  });
});

describe("deskRows", () => {
  const ids = (rows: Desk[][]) => rows.map((row) => row.map((d) => d.id).join(" "));
  // Two rows of three, one desk a little out of line, and a teacher's table.
  const desks = [mkDesk("f", 440, 200), mkDesk("b", 220, 90), mkDesk("t", 340, 0, "", "teacher"), mkDesk("a", 0, 60), mkDesk("c", 440, 60), mkDesk("d", 0, 200), mkDesk("e", 220, 200)];

  it("gives the front row first, each from left to right, without what nobody sits at", () => {
    expect(ids(deskRows(desks, "top"))).toEqual(["a b c", "d e f"]);
    expect(ids(deskRows(desks, "bottom"))).toEqual(["d e f", "a b c"]);
  });

  it("follows the whiteboard to the side of the room", () => {
    expect(ids(deskRows(desks, "left"))).toEqual(["a d", "b e", "c f"]);
    expect(deskRows([], "top")).toEqual([]);
  });
});

describe("groupSeatsByTable", () => {
  // Two rows of two desks; the back-left desk is listed first in the layout.
  const desks = [mkDesk("backL", 100, 400), mkDesk("frontR", 500, 100), mkDesk("frontL", 100, 110), mkDesk("backR", 500, 400)];
  const seats = [
    seat("frontL", 1, "s2"),
    seat("frontL", 0, "s1"),
    seat("frontR", 0, "s3"),
    seat("backL", 0, "s4"),
    seat("backR", 1, "s5"),
  ];

  it("orders tables front row first, then across the row, students in seat order", () => {
    const groups = groupSeatsByTable(desks, seats, "top");
    expect(groups.map((g) => g.deskId)).toEqual(["frontL", "frontR", "backL", "backR"]);
    expect(groups[0].studentIds).toEqual(["s1", "s2"]);
  });

  it("follows the room's front edge", () => {
    const groups = groupSeatsByTable(desks, seats, "bottom");
    expect(groups.map((g) => g.deskId)).toEqual(["backL", "backR", "frontL", "frontR"]);
    const left = groupSeatsByTable(desks, seats, "left");
    expect(left.map((g) => g.deskId)).toEqual(["frontL", "backL", "frontR", "backR"]);
  });

  it("leaves out empty desks and keeps the shared labels", () => {
    const groups = groupSeatsByTable(withDeskNumbers([...desks, mkDesk("empty", 900, 100)]), seats, "top");
    expect(groups.find((g) => g.deskId === "empty")).toBeUndefined();
    expect(groups.find((g) => g.deskId === "backL")?.label).toBe("Desk 1");
  });
});
