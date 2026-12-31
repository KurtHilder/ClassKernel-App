import { describe, expect, it } from "vitest";
import { Room, joined, stepBetween, stepTo } from "./roomHistory";
import { DEFAULT_ROOM_CONFIG, Desk } from "./types";

const desk = (id: string, more: Partial<Desk> = {}): Desk => ({
  id, shape: "double", x: 100, y: 200, w: 160, h: 60, rotation: 0, label: "", color: "", textColor: "", stripColor: "", number: 1, ...more,
});
const room = (desks: Desk[], config: Partial<Room["config"]> = {}): Room => ({ desks, config: { ...DEFAULT_ROOM_CONFIG, ...config } });
const [a, b, c, d] = ["a", "b", "c", "d"].map((id, i) => desk(id, { y: 100 * i, number: i + 1 }));

describe("a step", () => {
  const kinds: Array<[string, Room, Room]> = [
    ["a move", room([a, b]), room([{ ...a, x: 300 }, b])],
    ["a new desk", room([a]), room([a, b])],
    ["several deleted, from anywhere in the list", room([a, b, c, d]), room([b])],
    ["a colour and a name", room([a, b]), room([{ ...a, color: "#ff0000", label: "Front" }, b])],
    ["another front wall", room([a]), room([a], { frontEdge: "left" })],
    ["part of the room to show", room([a], { crop: null }), room([a], { crop: { x: 0, y: 0, w: 300, h: 300 } })],
    ["a whole room of new desks", room([a, b]), room([c, d], { frontEdge: "bottom" })],
  ];
  it.each(kinds)("takes back %s, and does it again", (_, before, after) => {
    const step = stepBetween(before, after)!;
    expect(stepTo(after, step, "before")).toEqual(before);
    expect(stepTo(before, step, "after")).toEqual(after);
  });

  it("is nothing when nothing changed", () => {
    expect(stepBetween(room([a]), room([{ ...a }], { crop: null }))).toBeNull();
  });
});

describe("taking a step back after something else changed", () => {
  it("leaves what was changed since", () => {
    const step = stepBetween(room([a, b]), room([{ ...a, x: 300, color: "#ff0000" }, b]))!;
    // On another computer: this desk moved on, another one went, one came.
    const now = room([{ ...a, x: 500, color: "#ff0000" }, c], { frontEdge: "right" });
    expect(stepTo(now, step, "before")).toEqual(room([{ ...a, x: 500 }, c], { frontEdge: "right" }));
  });

  it("doesn't bring back a desk that's there again, or take out one that was changed", () => {
    const gone = stepBetween(room([a, b]), room([b]))!;
    const again = room([{ ...a, x: 7 }, b]);
    expect(stepTo(again, gone, "before")).toEqual(again);
    const added = stepBetween(room([a]), room([a, b]))!;
    const moved = room([a, { ...b, x: 7 }]);
    expect(stepTo(moved, added, "before")).toEqual(moved);
  });
});

describe("two steps as one", () => {
  it("go back together to before the first", () => {
    const start = room([a, b]);
    const mid = room([{ ...a, x: 110 }, b]);
    const end = room([{ ...a, x: 120 }, { ...b, x: 5 }], { frontEdge: "left" });
    const both = joined(stepBetween(start, mid)!, stepBetween(mid, end)!)!;
    expect(stepTo(end, both, "before")).toEqual(start);
    expect(stepTo(start, both, "after")).toEqual(end);
  });

  it("are nothing when the second undoes the first", () => {
    const start = room([a]);
    const mid = room([{ ...a, x: 110 }, b], { frontEdge: "left" });
    expect(joined(stepBetween(start, mid)!, stepBetween(mid, start)!)).toBeNull();
  });
});
