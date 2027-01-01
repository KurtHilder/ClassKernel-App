import { Page } from "@playwright/test";
import { classTab, expect, nav, pinTools, reveal, setting, settings, test } from "../../e2e/fixtures";
import { tiltTo } from "../../e2e/sensorFeeds";
import { Callout, callouts, clearCallouts, modal, openTool, panel, prep, seats, shot, shotOf, toTop } from "./camera";
import { firstLists, newerLists, pressImport, readFile } from "./classLists";
import { MONDAY, addClasses, at, readCalendars } from "./timetable";

// The README's pictures: the app's main pages with their parts numbered, in
// the order the README explains them below each picture. If you add, take out
// or move a callout here, change the README's list to match.
//
// Twice the usual sharpness, as GitHub shows them on phones and large screens.

test.use({ deviceScaleFactor: 2 });
test.describe.configure({ mode: "parallel" });

/** Number the parts, photograph the window, and take the numbers away again. */
async function numbered(page: Page, name: string, list: Callout[]) {
  await callouts(page, list);
  await shot(page, name);
  await clearCallouts(page);
}

const button = (page: Page, name: string | RegExp) => page.locator("main").getByRole("button", { name }).first();

test("home, with three classes and some tools", async ({ page }) => {
  await prep(page);
  const add = async (name: string, grade: string, colour: string) => {
    await nav(page, "Home");
    await button(page, "New class").click();
    const fields = modal(page).locator("input");
    for (const [i, text] of [name, grade, "Physical Sciences", "Lab 3"].entries()) await fields.nth(i).fill(text);
    await modal(page).locator("button.primary").click();
    await classTab(page, "Details");
    await page.locator(`main button.swatch[title*='${colour}']`).first().click();
  };
  await add("10A Physical Sciences", "10", "Green");
  await add("12B Physical Sciences", "12", "Purple");
  await page.locator(".top-bar .class-picker-btn").click();
  await page.locator(".top-bar .menu .menu-item", { hasText: "7B-Science" }).click();
  await pinTools(page, ["Class & student dashboards", "Parent reports", "Test Timer", "Free-Body Diagrams", "Inclined Plane", "Periodic Table"]);
  await nav(page, "Home");
  await numbered(page, "readme-home", [
    { at: page.locator(".nav-rail"), corner: "tr", pad: -3 },
    { at: page.locator(".top-bar .class-picker"), corner: "bl" },
    { at: page.locator(".class-card").first(), corner: "tl" },
    { at: [button(page, "Import class lists"), button(page, "New class")], corner: "bl" },
    { at: [page.locator(".tool-card").first(), page.locator(".tool-card").last()], corner: "tl", pad: 6 },
    { at: page.locator(".nav-rail .nav-item", { hasText: "Tools" }), corner: "tr", pad: [0, 3] },
  ]);
});

test("importing class lists", async ({ page }) => {
  await prep(page);
  // (A day in January: the names of new classes get the year then.)
  await page.clock.setFixedTime(new Date("2027-01-12T07:40:00+02:00"));
  await button(page, "Import class lists").click();
  await readFile(page, "Class lists.xlsx", firstLists());
  await pressImport(page);
  await button(page, "Import class lists").click();
  await readFile(page, "Class lists April.xlsx", newerLists());
  const group = (id: string) => page.locator(`.import-group.${id}`);
  const last = (what: string) => page.locator(`tr.import-${what}`).last();
  await numbered(page, "readme-import", [
    { at: page.locator(".import-classes ul"), corner: "br", pad: 3 },
    { at: page.locator(".import-field.into"), corner: "tr", pad: 5 },
    { at: [group("ask"), last("ask")], corner: "tl", pad: 0 },
    { at: [group("new"), last("new")], corner: "tl", pad: 0 },
    { at: [group("missing"), last("missing")], corner: "tl", pad: 0 },
    { at: page.locator(".import-foot .primary"), corner: "tl", pad: 4 },
  ]);
});

test("the timetable", async ({ page }) => {
  await prep(page);
  await at(page, MONDAY);
  await addClasses(page);
  await nav(page, "Timetable");
  await button(page, "Read it from a calendar").click();
  await readCalendars(page);
  await button(page, "Use this timetable").click();
  await numbered(page, "readme-timetable", [
    { at: page.getByRole("region", { name: "Now", exact: true }), corner: "tr", pad: 2 },
    { at: page.getByRole("region", { name: "Next", exact: true }), corner: "tr", pad: 2 },
    { at: page.locator(".tt-list").getByRole("button", { name: "Day 6", exact: true }), corner: "tr" },
    { at: page.locator(".tt-list ul"), corner: "br", pad: 3 },
    { at: button(page, "Whole cycle"), corner: "br", pad: 3 },
    { at: button(page, "Read a calendar"), corner: "tl", pad: 3 },
    { at: button(page, "Cycle and term dates"), corner: "tr", pad: 3 },
  ]);
});

test("setting up: the students and the room", async ({ page }) => {
  await prep(page);
  await classTab(page, "Students");
  await reveal(page);
  await numbered(page, "readme-students", [
    { at: [page.getByRole("tab", { name: "Students" }), page.getByRole("tab", { name: "Details" })], corner: "r", pad: [2, -3] },
    { at: button(page, "Template"), corner: "tl" },
    { at: button(page, "Import…"), corner: "t" },
    { at: button(page, "Add student"), corner: "tr" },
    { at: [page.locator("main thead th", { hasText: "Adam" }), page.locator("main tbody tr").nth(2).locator("td").nth(2)], corner: "tl", pad: 0 },
    { at: [page.locator("main thead th", { hasText: "Flags" }), page.locator("main tbody tr").nth(2).locator("td").nth(5)], corner: "tl", pad: 0 },
  ]);

  await classTab(page, "Room");
  await page.locator(".room-item", { hasText: "Door" }).click();
  const desk = page.locator(".layout-viewport g.desk[data-desk]").nth(6);
  await desk.click();
  await numbered(page, "readme-room", [
    { at: page.locator(".room-items"), corner: "tl", pad: 3 },
    { at: [desk, page.locator(".desk-bar")], corner: "tl" },
    { at: button(page, "Select several"), corner: "tr", pad: 3 },
    { at: [button(page, "Undo"), button(page, "Redo")], corner: "tl", pad: 0 },
    { at: page.locator(".room-toolbar .room-count"), corner: "tl", pad: 3 },
    { at: button(page, "Room options"), corner: "tr", pad: 3 },
  ]);
});

test("attendance and seats", async ({ page }) => {
  await prep(page);
  await nav(page, "Attendance");
  await button(page, "All present").click();
  const rows = page.locator(".att-seg");
  await rows.nth(1).locator(".att-btn.A").click();
  await rows.nth(4).locator(".att-btn.L").click();
  await numbered(page, "readme-attendance", [
    { at: button(page, "All present"), corner: "bl" },
    { at: rows.nth(1), corner: "r", pad: 5 },
    { at: page.locator(".att-summary"), corner: "l", pad: [18, 6] },
    { at: page.locator("main .view-header input").first(), corner: "tr" },
    { at: page.locator("main p.att-legend"), corner: "r", pad: [7, 3] },
  ]);

  await nav(page, "Seats");
  await numbered(page, "readme-seats", [
    { at: button(page, "Randomise"), corner: "tl" },
    { at: [page.locator("main .view-header select").first(), button(page, "New plan")], corner: "tl" },
    { at: seats(page).nth(8), corner: "tr" },
    { at: page.locator("main .panel").first(), corner: "br", pad: 1 },
    { at: button(page, "Print"), corner: "tr" },
  ]);
});

test("the lesson", async ({ page }) => {
  await prep(page);
  // Tall enough for the whole pop-up.
  await page.setViewportSize({ width: 1280, height: 960 });
  await nav(page, "Lesson");
  const seat = seats(page).nth(6);
  await seat.click({ force: true });
  const pop = page.locator(".behaviour-popover");
  await numbered(page, "readme-lesson", [
    { at: seat, corner: "tl", behind: pop },
    { at: pop.locator(".att-seg"), corner: "tr", pad: 5 },
    { at: pop.locator(".sa-row"), corner: "tr", pad: 6 },
    { at: [pop.locator(".bh-group").first(), pop.locator(".bh-group").last()], corner: "tr", pad: 7 },
    { at: [button(page, "Batch entry"), button(page, "Quick note")], corner: "bl" },
    { at: button(page, "Start lesson"), corner: "bl" },
    { at: [button(page, "Teaching mode"), button(page, "Side panel")], corner: "br" },
  ]);
});

test("notes", async ({ page }) => {
  await prep(page);
  await nav(page, "Notes");
  await reveal(page);
  await numbered(page, "readme-notes", [
    { at: [button(page, "Quick note"), button(page, "Form F")], corner: "r" },
    { at: [page.getByRole("combobox", { name: "Whose notes" }), page.locator("main").getByPlaceholder("Search")], corner: "r" },
    { at: page.getByRole("group", { name: "Layout" }), corner: "bl" },
    { at: page.locator(".note-card").first(), corner: "br", pad: 2 },
  ]);
});

test("marking and the markbook", async ({ page }) => {
  await prep(page);
  await nav(page, "Marks");
  await page.locator("tr", { hasText: "Forces & energy test" }).getByRole("button", { name: "Enter marks" }).click();
  await reveal(page);
  const row = (n: number) => page.locator(".mark-grid tbody tr").nth(n);
  await row(1).locator("button.comment-btn").click();
  await modal(page).locator("textarea").fill("Rushed the last question; ran out of time.");
  await modal(page).getByRole("button", { name: "Save" }).click();
  await row(4).locator("input.grid-input").nth(2).focus();
  const cell = (n: number, k: number) => row(n).locator("td").nth(k);
  await numbered(page, "readme-marking", [
    { at: row(4), corner: "l", pad: [17, 1] },
    { at: [page.locator(".mark-grid thead tr").first().locator("th").nth(3), page.locator(".mark-grid thead tr").nth(1).locator("th").nth(6)], corner: "tl", pad: 1 },
    { at: [cell(5, 9), cell(9, 12)], corner: "br", pad: 0 },
    { at: row(1).locator("button.comment-btn"), corner: "tr" },
    { at: button(page, "Calculator"), corner: "bl" },
    { at: [button(page, "Template"), button(page, "Import marks")], corner: "bl" },
    { at: [page.locator(".mark-grid tfoot tr").first().locator("th, td").first(), page.locator(".mark-grid tfoot tr").last().locator("th, td").last()], corner: "r", pad: [14, 1] },
  ]);
  await page.getByRole("button", { name: "Done" }).click();

  await page.getByRole("button", { name: "Markbook" }).click();
  await reveal(page);
  const head = page.locator(".mark-grid thead tr").first().locator("th");
  await numbered(page, "readme-markbook", [
    { at: head.nth(3), corner: "tl", pad: 0 },
    { at: [head.nth(7), row(1).locator("td").nth(8)], corner: "t", pad: [-1, 27] },
    { at: [head.nth(9), row(1).locator("td").nth(11)], corner: "t", pad: [-1, 27] },
    { at: [page.locator("main .stat-tile").first(), page.locator("main .stat-tile").last()], corner: "r", pad: [18, 2] },
  ]);
});

test("the dashboards and a parent report", async ({ page }) => {
  await prep(page);
  await openTool(page, "Class & student dashboards");
  await reveal(page);
  await expect(page.locator(".dash-class .stat-tiles").first()).toBeVisible();
  await numbered(page, "readme-dashboard", [
    { at: page.locator("main .md-tabs"), corner: "tr", pad: 0 },
    { at: page.locator("main .view-header .seg").first(), corner: "r" },
    { at: page.locator(".dash-class > *").first(), corner: "tr", pad: 1 },
    { at: page.locator(".dash-class .stat-tiles").first(), corner: "tr", pad: 3 },
    { at: button(page, "Print all reports"), corner: "bl" },
  ]);

  await page.setViewportSize({ width: 1280, height: 1080 });
  await openTool(page, "Parent reports");
  await reveal(page);
  const options = page.locator(".report-options");
  const report = page.locator(".report-page").first();
  const section = (heading: string) => report.locator(".report-section", { hasText: heading }).first();
  await numbered(page, "readme-report", [
    { at: options.getByRole("combobox", { name: "Students" }), corner: "tr" },
    { at: [options.locator(".report-check").first(), options.locator(".report-check").last()], corner: "tr" },
    { at: report.locator(".report-summary"), corner: "tr" },
    { at: section("Marks"), corner: "tr" },
    { at: report.locator(".report-comment"), corner: "tr" },
    { at: options.locator(".report-actions"), corner: "tr" },
  ]);
});

test("the tools: the list, a simulation and teacher mode", async ({ page }) => {
  await prep(page);
  await pinTools(page, ["Test Timer", "Inclined Plane", "Circuits", "DC Motor", "Periodic Table"]);
  await openTool(page, "Test Timer");
  await page.locator(".nav-rail .nav-item", { hasText: "Tools" }).click();
  await page.setViewportSize({ width: 1280, height: 1400 });
  await page.waitForTimeout(600); // the list grows into the taller window
  const launcher = page.locator(".tool-launcher");
  const tool = (name: string) => launcher.locator(".launcher-tool", { hasText: name });
  await callouts(page, [
    { at: launcher.locator(".launcher-search"), corner: "tr" },
    { at: tool("Parent reports"), corner: "tl", pad: 2 },
    { at: tool("Test Timer").locator(".tool-running"), corner: "tl", pad: 3 },
    { at: tool("Inclined Plane").locator(".pin-btn"), corner: "tr", pad: 0 },
  ]);
  await shotOf(page, modal(page), "readme-tools", 0);
  await clearCallouts(page);
  await page.keyboard.press("Escape");
  await page.setViewportSize({ width: 1440, height: 860 });

  await nav(page, "Home");
  await page.locator(".tool-card", { hasText: "Inclined Plane" }).click();
  await page.getByLabel("Example").selectOption("pulled-angle");
  await toTop(page, ".sl-controls");
  await numbered(page, "readme-simulation", [
    { at: page.locator(".app-switcher"), corner: "br", pad: 0 },
    { at: page.getByRole("button", { name: "Run", exact: true }), corner: "br" },
    { at: page.getByRole("button", { name: "Show to class" }), corner: "r" },
    { at: panel(page, "Examples"), corner: "tr", pad: 1 },
    { at: panel(page, "The slope"), corner: "tr", pad: 1 },
    { at: page.locator(".sl-main canvas, .sim-main canvas").first(), corner: "tr", pad: 0 },
    { at: page.locator(".top-bar label, .top-bar .explain-switch").first(), corner: "bl", pad: 2 },
  ]);

  await openTool(page, "DC Motor");
  await page.getByRole("button", { name: "Show to class" }).click();
  await page.getByRole("button", { name: "Close the switch" }).click();
  await page.waitForTimeout(5000);
  await page.getByRole("button", { name: "Pause" }).click();
  const shown = page.locator(".teacher-mode");
  await numbered(page, "readme-teacher-mode", [
    { at: shown.locator(".tm-picture-box"), corner: "tr", pad: 0 },
    { at: shown.locator(".tm-graph-box"), corner: "tr", pad: 2 },
    { at: shown.locator(".tm-readouts"), corner: "tr", pad: 7 },
    { at: shown.getByRole("button", { name: "Open the switch" }), corner: "tl" },
    { at: shown.getByRole("button", { name: "Question mode" }), corner: "tr" },
    { at: [shown.getByRole("button", { name: "Side panel" }), shown.getByRole("button", { name: "Floating" })], corner: "tr" },
    { at: shown.getByRole("button", { name: "Close teacher mode" }), corner: "tr" },
  ]);
});

test("a phone-sensor tool", async ({ page }) => {
  await prep(page);
  await openTool(page, "Tilt Meter");
  await page.getByRole("button", { name: "Start", exact: true }).click();
  await tiltTo(page, 24.1);
  await expect(page.locator(".sensor-big")).toHaveText("24,1°");
  await page.getByRole("button", { name: "Keep this trial" }).click();
  await numbered(page, "readme-phone-sensor", [
    { at: page.locator(".sensor-qr-code"), corner: "tr" },
    { at: page.locator(".sensor-address"), corner: "tr", pad: 7 },
    { at: page.locator(".sensor-side .sensor-notes"), corner: "tr", pad: 1 },
    { at: page.locator(".sensor-big"), corner: "tr" },
    { at: page.getByRole("button", { name: "Keep this trial" }), corner: "br" },
  ]);
});

test("the settings, and where the data goes", async ({ page }) => {
  await prep(page);
  await settings(page, "Screen");
  await numbered(page, "readme-settings", [
    { at: page.locator(".settings-search"), corner: "tr", pad: 3 },
    { at: page.locator(".settings-sections"), corner: "br", pad: 2 },
    { at: setting(page, "Light or dark"), corner: "tl", pad: 0 },
    { at: setting(page, "Privacy mode").getByRole("button", { name: "More about Privacy mode" }), corner: "r", pad: 3, off: [13, 0] },
    { at: page.locator(".settings-title span"), corner: "r", pad: [6, 4], off: [12, 0] },
  ]);

  await settings(page, "Data");
  // The demo's in-memory folder, shown as a teacher's real one would be.
  await setting(page, "Data folder").locator("code").evaluate((e) => (e.textContent = "C:\\Users\\teacher\\OneDrive\\ClassroomData"));
  const folder = setting(page, "Data folder");
  const controls = ["Copy on this computer", "Sending changes", "Restore a backup"].map((name) => setting(page, name).locator(".set-control > *"));
  await callouts(page, [
    { at: [folder.getByText("Data folder", { exact: true }), folder.locator("code")], corner: "tr", pad: [5, 2] },
    ...controls.map((at): Callout => ({ at, corner: "l", pad: 3, off: [-7, 0] })),
  ]);
  await shotOf(page, page.locator(".set-card").first(), "readme-data", 12);
});
