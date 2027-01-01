import { beforeEach, describe, expect, it } from "vitest";
import { useApp } from "../../store/appStore";
import { closePage, openPage, openSetting, openSettingPage, openSettings, search, showSection, useSettingsPage } from "./state";

const page = () => useSettingsPage.getState();
const view = () => useApp.getState().classroomView;
const goTo = (to: "home" | "settings" | "timetable") => useApp.getState().setView(to);

describe("where Settings is", () => {
  beforeEach(() => {
    goTo("home");
    openSettings("screen");
  });

  it("opens on the section where it was left, with nothing typed and no page open", () => {
    showSection("marks");
    search("dark");
    goTo("home");
    goTo("settings");
    expect(page()).toEqual({ section: "marks", query: "", open: null, from: null, at: null });

    openPage("behaviours");
    goTo("home");
    goTo("settings");
    expect(page()).toMatchObject({ section: "lesson", open: null, at: null });
  });

  it("goes to a setting from another page, and lights it up", () => {
    goTo("home");
    openSetting("updates");
    expect(view()).toBe("settings");
    expect(page()).toMatchObject({ section: "data", at: { id: "updates", isLit: true } });
    search("pin");
    expect(page().at).toBeNull();
  });

  it("goes back from a setting's own page to its row", () => {
    search("topics");
    openPage("topics");
    expect(page()).toMatchObject({ section: "marks", query: "", open: "topics" });
    closePage();
    expect(page()).toMatchObject({ section: "marks", open: null, at: { id: "topics", isLit: false } });
    expect(view()).toBe("settings");
  });

  it("is opened again from one of its own pages, or from a search: the rows where it was", () => {
    openPage("topics");
    openSettings();
    expect(page()).toEqual({ section: "marks", query: "", open: null, from: null, at: null });
    search("dark");
    openSettings();
    expect(page()).toMatchObject({ section: "marks", query: "" });
  });

  it("goes back to where a setting's page was opened from, once", () => {
    const openTerms = () => openSettingPage("terms", { name: "Timetable", go: () => goTo("timetable") });
    goTo("timetable");
    openTerms();
    expect([view(), page().open]).toEqual(["settings", "terms"]);
    closePage();
    expect([view(), page().open]).toEqual(["timetable", null]);

    // Left by another way: the next time, its way back is to Settings.
    openTerms();
    goTo("home");
    openSettings("timetable");
    openPage("terms");
    closePage();
    expect(view()).toBe("settings");
  });
});
