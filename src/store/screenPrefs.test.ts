import { beforeEach, describe, expect, it } from "vitest";
import { SCREEN_KEY } from "../lib/screenPrefs";
import type { UserPrefs } from "../lib/types";
import { readAgain } from "./appStore";
import { REAL, app, close, disk, hide, launch, newComputer, useSettings } from "./testFolder";

// The settings under Settings › Screen belong to each computer: with privacy
// mode off on the laptop, the classroom's board stays covered. They used to be
// in the data folder, where a computer with an older version still has them.

const settings = useSettings();
const FILE = `${REAL}/settings.csv`;
const OLD = "key,value\r\nprivacy_mode,false\r\nseat_name_style,first\r\nseat_points,true\r\nui_scale,1.5\r\nreport_teacher,K. Smith\r\n";
const change = (more: Partial<UserPrefs>) => app().setUserPrefs({ ...app().userPrefs, ...more });
/** Another computer with the same data folder: nothing of its own yet. */
const elsewhere = () => {
  for (const key of Object.keys(settings)) delete settings[key];
};
beforeEach(newComputer);

describe("the screen's settings", () => {
  it("are this computer's own: privacy mode off here leaves another one covered", async () => {
    settings["classkernel.keepLocalCopy"] = "0";
    await launch();
    await change({ privacyMode: false, uiScale: 1.25 });
    // Not even a file for it in the data folder.
    expect(disk.files.has(FILE)).toBe(false);
    await close();
    await launch();
    expect(app().userPrefs).toMatchObject({ privacyMode: false, uiScale: 1.25 });
    await close();
    elsewhere();
    await launch();
    expect(app().userPrefs).toMatchObject({ privacyMode: true, uiScale: 1 });
  });

  it("are taken from the data folder once, on a computer that was in use before they were its own", async () => {
    await disk.writeAtomic(FILE, OLD);
    await launch();
    const before = { privacyMode: false, seatNameStyle: "first", showSeatPoints: true, popoverShowFlags: false, uiScale: 1.5, reportTeacher: "K. Smith" };
    expect(app().userPrefs).toMatchObject(before);
    // From then on a computer with an older version changes only its own.
    await close();
    await disk.writeAtomic(FILE, OLD.replace("privacy_mode,false", "privacy_mode,true").replace("ui_scale,1.5", "ui_scale,1").replace("K. Smith", "J. Smith"));
    await launch();
    expect(app().userPrefs).toMatchObject({ ...before, reportTeacher: "J. Smith" });
    await readAgain();
    expect(app().userPrefs).toMatchObject({ ...before, reportTeacher: "J. Smith" });
  });

  it("start covered and at 100 % on a new computer, whatever another one left in the data folder", async () => {
    await disk.writeAtomic(FILE, OLD);
    await launch(elsewhere);
    elsewhere();
    await app().openFolder(REAL, { kind: "data", create: true });
    const fresh = { privacyMode: true, seatNameStyle: "full", showSeatPoints: false, uiScale: 1, reportTeacher: "K. Smith" };
    expect(app().userPrefs).toMatchObject(fresh);
    // And so they stay: at the next start the folder is the one that it remembers.
    await close();
    await launch();
    expect(app().userPrefs).toMatchObject(fresh);
  });

  it("are still taken later if Google Drive isn't showing the file just now", async () => {
    settings["classkernel.keepLocalCopy"] = "0";
    await disk.writeAtomic(FILE, OLD);
    const show = hide((rel) => rel === "settings.csv");
    await launch();
    expect(app().userPrefs).toMatchObject({ privacyMode: true, uiScale: 1 });
    expect(settings[SCREEN_KEY]).toBeUndefined();
    show();
    await readAgain();
    expect(app().userPrefs).toMatchObject({ privacyMode: false, uiScale: 1.5 });
  });

  it("leave their old rows in the data folder as they are", async () => {
    await disk.writeAtomic(FILE, OLD);
    await launch();
    await change({ privacyMode: true, seatNameStyle: "full" });
    expect(disk.files.get(FILE)).toBe(OLD);
    await change({ gradeScale: "symbol" });
    await app().sendNow();
    const rows = disk.files.get(FILE)!.split("\r\n");
    expect(rows).toEqual(expect.arrayContaining(["privacy_mode,false", "seat_name_style,first", "seat_points,true", "ui_scale,1.5", "grade_scale,symbol", "report_teacher,K. Smith"]));
  });
});
