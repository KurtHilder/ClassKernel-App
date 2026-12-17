import { describe, expect, it } from "vitest";
import { CLASSROOM, closeTool, keepSwitchedOn, openTool, previous, touch } from "./toolSwitch";

describe("switching between the classroom and the tools", () => {
  it("puts the latest first", () => {
    expect(touch([], "a")).toEqual(["a"]);
    expect(touch(["a", "b", "c"], "c")).toEqual(["c", "a", "b"]);
  });

  it("opens a tool at the end of the switcher, and brings an open one forward without moving it", () => {
    const a = openTool([], [CLASSROOM], "timer");
    expect(a).toEqual({ open: ["timer"], order: ["timer", CLASSROOM], closed: null });
    const b = openTool(a.open, a.order, "clock");
    expect(b.open).toEqual(["timer", "clock"]);
    const c = openTool(b.open, b.order, "timer");
    expect(c.open).toEqual(["timer", "clock"]);
    expect(c.order).toEqual(["timer", "clock", CLASSROOM]);
  });

  it("closes the tool used longest ago when too many are open", () => {
    let s = { open: [] as string[], order: [CLASSROOM] };
    for (const id of ["a", "b", "c"]) s = openTool(s.open, s.order, id, 3);
    // a was used again, so b is now the one used longest ago.
    s = openTool(s.open, s.order, "a", 3);
    const d = openTool(s.open, s.order, "d", 3);
    expect(d.closed).toBe("b");
    expect(d.open).toEqual(["a", "c", "d"]);
    expect(d.order).not.toContain("b");
  });

  it("goes back to what was used before a closed tool", () => {
    const closed = closeTool(["a", "b"], ["b", CLASSROOM, "a"], "b");
    expect(closed).toEqual({ open: ["a"], order: [CLASSROOM, "a"], next: CLASSROOM });
    expect(closeTool(["a", "b"], ["b", "a", CLASSROOM], "b").next).toBe("a");
    expect(closeTool(["a"], ["a"], "a").next).toBe(CLASSROOM);
  });

  it("switches back to the last thing used, like Alt+Tab", () => {
    expect(previous(["timer", CLASSROOM], "timer", ["timer"])).toBe(CLASSROOM);
    expect(previous([CLASSROOM, "timer"], CLASSROOM, ["timer"])).toBe("timer");
    expect(previous(["clock", "timer", CLASSROOM], "clock", ["clock", "timer"])).toBe("timer");
    // Nothing open: nowhere to go from the classroom, and back to it from anywhere else.
    expect(previous([CLASSROOM], CLASSROOM, [])).toBeNull();
    expect(previous([], "timer", ["timer"])).toBe(CLASSROOM);
    // A closed tool left in the order is skipped.
    expect(previous(["clock", "gone", CLASSROOM], "clock", ["clock"])).toBe(CLASSROOM);
  });

  it("closes a tool that is switched off, and leaves the lists alone when none is", () => {
    const open = ["clock", "timer", "slope"];
    const order = ["timer", CLASSROOM, "slope", "clock"];
    expect(keepSwitchedOn(open, order, ["clock", "slope", "galvanic-cell"])).toEqual({ open: ["clock", "slope"], order: [CLASSROOM, "slope", "clock"] });
    const same = keepSwitchedOn(open, order, ["clock", "timer", "slope"]);
    expect(same.open).toBe(open);
    expect(same.order).toBe(order);
    expect(keepSwitchedOn(open, order, [])).toEqual({ open: [], order: [CLASSROOM] });
  });
});
