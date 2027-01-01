import { beforeEach, describe, expect, it } from "vitest";
import { CLASS_VIEWS, useApp } from "./appStore";

// The privacy cover on the Class page: one tap uncovers its tabs, and leaving
// the page, whichever way, puts the cover back.

const app = () => useApp.getState();
beforeEach(() => {
  app().setView("roster");
  app().revealSensitive();
});

describe("the Class page's cover", () => {
  it("stays off from one tab to the next", () => {
    for (const tab of [...CLASS_VIEWS, ...CLASS_VIEWS]) {
      app().setView(tab);
      expect(app().sensitiveRevealed, tab).toBe(true);
    }
  });

  it("is back after another page, and on the way to one", () => {
    app().setView("seating");
    expect(app().sensitiveRevealed).toBe(false);
    app().revealSensitive();
    app().setView("seatingRules");
    expect(app().sensitiveRevealed).toBe(false);
  });

  it("is back after a tool, a student's dashboard and teaching mode", () => {
    for (const leave of [() => app().openPlugin("clock"), () => app().openStudentDashboard("s1"), () => app().setFocusMode(true)]) {
      app().setView("roster");
      app().revealSensitive();
      leave();
      expect(app().sensitiveRevealed).toBe(false);
      app().setFocusMode(false);
      app().goToClassroom();
      expect(app().sensitiveRevealed).toBe(false);
    }
  });
});
