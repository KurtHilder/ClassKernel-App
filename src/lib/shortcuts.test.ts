import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { CLASS_VIEWS } from "../store/appStore";
import { PAGE_KEYS, SHORTCUT_GROUPS, pageKey, withKey } from "./shortcuts";

const GUIDE = "docs/user-guide/12-keyboard-shortcuts.md";

describe("keyboard shortcuts", () => {
  it("numbers the pages as the navigation rail lists them, then Settings at its foot", () => {
    // Read from the rail's own source, so a page moved there can't leave its key behind.
    const rail = readFileSync("src/components/NavRail.tsx", "utf8").replace("views: CLASS_VIEWS", `views: ["${CLASS_VIEWS[0]}"]`);
    // (The first of a place's pages is the one it opens.)
    const places = [...rail.matchAll(/\{ views: \["(\w+)"(?:, "\w+")*\], icon: "\w+", label: "[^"]+", name: "([^"]+)" \}/g)].map((m) => ({
      view: m[1],
      name: m[2],
    }));
    expect(places[places.length - 1]).toEqual({ view: "settings", name: "Settings" });
    expect(PAGE_KEYS.map(({ view, name }) => ({ view, name }))).toEqual(places);
    // A number of its own for each, in order, but for the timetable's.
    expect(PAGE_KEYS.map((p) => p.digit).join("")).toBe("1023456789");
  });

  it("gives a page its Alt key, and a tooltip its key in brackets", () => {
    expect(pageKey("home")).toBe("Alt+1");
    expect(pageKey("timetable")).toBe("Alt+0");
    expect(pageKey("attendance")).toBe("Alt+2");
    expect(pageKey("settings")).toBe("Alt+9");
    expect(pageKey("roster")).toBe("Alt+8");
    expect(pageKey("layout")).toBe("");
    expect(withKey("Pick a student", "P")).toBe("Pick a student (P)");
    expect(withKey("Students", "")).toBe("Students");
  });

  it("lists each shortcut once in its group, every one with keys and words", () => {
    for (const g of SHORTCUT_GROUPS) {
      expect(g.items.length, g.id).toBeGreaterThan(0);
      const seen = new Set<string>();
      for (const item of g.items) {
        expect(item.keys.length, item.does).toBeGreaterThan(0);
        expect(item.does.trim(), g.id).not.toBe("");
        const id = `${item.keys.map((c) => c.join("+")).join(" / ")}: ${item.does}`;
        expect(seen.has(id), id).toBe(false);
        seen.add(id);
      }
    }
    expect(new Set(SHORTCUT_GROUPS.map((g) => g.id)).size).toBe(SHORTCUT_GROUPS.length);
  });

  it("are all in the user guide, as the list in the app shows them", () => {
    const guide = readFileSync(GUIDE, "utf8");
    for (const g of SHORTCUT_GROUPS) {
      expect(guide, `the guide has a section for "${g.title}"`).toContain(g.title);
      for (const item of g.items) for (const combo of item.keys) expect(guide, item.does).toContain(`**${combo.join("+")}**`);
    }
  });
});
