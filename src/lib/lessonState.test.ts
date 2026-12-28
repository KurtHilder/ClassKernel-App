import { describe, expect, it } from "vitest";
import { isLessonRunning, isSeatingLocked, lessonStartedMessage, localDate, markEveryonePresent, markUnmarkedPresent } from "./lessonState";
import { takeBackMarks } from "./undo";

// Build ISO strings from local times so the tests hold in any time zone.
const at = (y: number, mo: number, d: number, h: number, mi = 0) => new Date(y, mo - 1, d, h, mi).toISOString();

describe("isSeatingLocked", () => {
  const today = "2026-10-05";

  it("is unlocked until seats are assigned", () => {
    expect(isSeatingLocked(null, null, today)).toBe(false);
    expect(isSeatingLocked(null, at(2026, 10, 5, 8), today)).toBe(false);
  });

  it("locks after an assignment in the current lesson", () => {
    expect(isSeatingLocked(at(2026, 10, 5, 9), null, today)).toBe(true);
    expect(isSeatingLocked(at(2026, 10, 5, 9), at(2026, 10, 5, 8), today)).toBe(true);
  });

  it("lifts when the lesson is ended after the assignment", () => {
    expect(isSeatingLocked(at(2026, 10, 5, 9), at(2026, 10, 5, 9, 45), today)).toBe(false);
  });

  it("lifts on a new day even if the lesson was never ended", () => {
    expect(isSeatingLocked(at(2026, 10, 4, 14), null, today)).toBe(false);
    expect(isSeatingLocked(at(2026, 10, 4, 14), at(2026, 10, 4, 8), today)).toBe(false);
  });

  it("uses the local date, not the UTC one", () => {
    // 00:30 local is still "today" locally even where UTC is the day before.
    expect(localDate(at(2026, 10, 5, 0, 30))).toBe(today);
    expect(isSeatingLocked(at(2026, 10, 5, 0, 30), null, today)).toBe(true);
  });
});

describe("isLessonRunning", () => {
  const today = "2026-10-05";

  it("runs from Start lesson until End lesson", () => {
    expect(isLessonRunning(null, null, today)).toBe(false);
    expect(isLessonRunning(at(2026, 10, 5, 9), null, today)).toBe(true);
    expect(isLessonRunning(at(2026, 10, 5, 9), at(2026, 10, 5, 8), today)).toBe(true);
    expect(isLessonRunning(at(2026, 10, 5, 9), at(2026, 10, 5, 9, 45), today)).toBe(false);
  });

  it("stops on a new day even if the lesson was never ended", () => {
    expect(isLessonRunning(at(2026, 10, 4, 14), null, today)).toBe(false);
  });
});

describe("markUnmarkedPresent", () => {
  const date = "2026-10-05";

  it("marks everyone without a mark today present, and keeps the marks already made", () => {
    const attendance = [
      { date, studentId: "a", status: "A" as const, note: "" },
      { date: "2026-10-02", studentId: "b", status: "A" as const, note: "" },
    ];
    const { attendance: next, added } = markUnmarkedPresent(attendance, ["a", "b", "c"], date);
    // The marks it made, for Undo to take back.
    expect(added.map((e) => [e.studentId, e.status])).toEqual([
      ["b", "P"],
      ["c", "P"],
    ]);
    expect(next.filter((e) => e.date === date).map((e) => [e.studentId, e.status])).toEqual([
      ["a", "A"],
      ["b", "P"],
      ["c", "P"],
    ]);
    expect(next).toContainEqual(attendance[1]);
  });

  it("changes nothing once everyone has a mark", () => {
    const attendance = [{ date, studentId: "a", status: "L" as const, note: "" }];
    const result = markUnmarkedPresent(attendance, ["a"], date);
    expect(result).toEqual({ attendance, added: [] });
  });
});

describe("markEveryonePresent", () => {
  const date = "2026-10-05";
  const mark = (studentId: string, status: "P" | "A" | "L", on = date) => ({ date: on, studentId, status, note: "" });

  it("marks the whole class present, whatever their marks were", () => {
    const { attendance, made, before } = markEveryonePresent([mark("a", "A"), mark("b", "A", "2026-10-02")], ["a", "b"], date);
    expect(attendance).toEqual([mark("b", "A", "2026-10-02"), mark("a", "P"), mark("b", "P")]);
    expect(made).toEqual([mark("a", "P"), mark("b", "P")]);
    expect(before).toEqual([mark("a", "A")]);
  });

  it("keeps the mark of a student who has been removed from the class, and so does Undo", () => {
    const { attendance, made, before } = markEveryonePresent([mark("gone", "A"), mark("a", "L")], ["a"], date);
    expect(attendance).toEqual([mark("gone", "A"), mark("a", "P")]);
    expect(takeBackMarks(attendance, made, before)).toEqual([mark("gone", "A"), mark("a", "L")]);
  });
});

describe("lessonStartedMessage", () => {
  it("says how many were marked present", () => {
    expect(lessonStartedMessage("Lesson started", 24)).toBe("Lesson started — 24 marked present");
    expect(lessonStartedMessage("Lesson started", 0)).toBe("Lesson started — attendance already taken");
  });
});
