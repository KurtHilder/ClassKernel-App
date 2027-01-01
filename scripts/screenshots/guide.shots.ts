import { Page, test as base } from "@playwright/test";
import { readFileSync } from "node:fs";
import { addClass, classTab, expect, nav, openClass, pinTools, reveal, setting, settingPage, settings, test, toolsList } from "../../e2e/fixtures";
import { fakeTone, feel, headTo, swingTone, tiltTo } from "../../e2e/sensorFeeds";
import { ReadSheet, readXlsx } from "../../src/lib/xlsxRead";
import { buildXlsx } from "../../src/lib/xlsx";
import { VIEW, modal, openTool, prep, seats, settle, shot, shotFrom, shotOf, toTop, toasts } from "./camera";
import { firstLists, newerLists, pressImport, readFile } from "./classLists";
import { MONDAY, addClasses, at, readCalendars } from "./timetable";

// Every picture in the user guide. Each test opens a fresh demo class (as the
// browser tests do), walks one chapter of the guide and saves full-screen
// shots and close-ups of the buttons it describes into docs/images/.

/** Press the open page's Template button and read the workbook it downloads. */
async function downloadTemplate(page: Page): Promise<ReadSheet[]> {
  const [download] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Template" }).click()]);
  return readXlsx(new Uint8Array(readFileSync((await download.path())!)));
}

/** The (edited) sheets as an .xlsx, as a teacher saving in Excel would. */
const rebuild = (sheets: ReadSheet[]) => buildXlsx(sheets.map((s) => ({ name: s.name, columns: s.rows[0], rows: s.rows.slice(1) })));

/** The version that the pictures of the installed app show. */
const VERSION = "0.1.0";

/** On the reports and Form F. Made up, as the pictures are public. */
const SCHOOL = "Example College";
const TEACHER = "Ms J. Smith";

test.describe.configure({ mode: "parallel" });

base("welcome screen", async ({ page }) => {
  // Pretend to be the desktop app, so the first-run screen shows its folder button.
  await page.addInitScript(() => {
    (window as unknown as Record<string, unknown>).__TAURI_INTERNALS__ = {
      invoke: () => Promise.resolve(null),
      transformCallback: () => 0,
    };
  });
  await page.goto("/");
  await expect(page.getByText("Welcome to ClassKernel")).toBeVisible();
  await shot(page, "welcome");
});

test("home, the class menu and setting up a class", async ({ page }) => {
  await prep(page);
  await shotOf(page, page.locator(".nav-rail"), "nav-rail", 0);

  // Two more classes, so Home and the class menu look like a real timetable.
  await page.locator("main button", { hasText: "New class" }).click();
  const fields = modal(page).locator("input");
  await fields.nth(0).fill("10A Physical Sciences");
  await fields.nth(1).fill("10");
  await fields.nth(2).fill("Physical Sciences");
  await fields.nth(3).fill("Lab 3");
  await shotOf(page, modal(page), "new-class-dialog", 2);
  await modal(page).locator("button.primary").click();
  await classTab(page, "Details");
  await page.locator("main button.swatch[title*='Green']").first().click();

  await page.locator(".top-bar .class-picker-btn").click();
  await page.locator(".top-bar .menu .menu-item", { hasText: "New class" }).click();
  await fields.nth(0).fill("12B Physical Sciences");
  await fields.nth(1).fill("12");
  await fields.nth(2).fill("Physical Sciences");
  await fields.nth(3).fill("Lab 3");
  await modal(page).locator("button.primary").click();
  await classTab(page, "Details");
  await page.locator("main button.swatch[title*='Purple']").first().click();

  await page.locator(".top-bar .class-picker-btn").click();
  await page.locator(".top-bar .menu .menu-item", { hasText: "7B-Science" }).click();
  await nav(page, "Home");
  await shot(page, "home");
  await shotOf(page, page.locator(".class-card").first(), "class-card", 10);

  await page.locator(".top-bar .class-picker-btn").click();
  await shotOf(page, [page.locator(".top-bar .class-picker-btn"), page.locator(".top-bar .menu")], "class-menu", 4);
  await page.keyboard.press("Escape");

  // The Class page: the privacy cover, then the students.
  await classTab(page, "Students");
  await shot(page, "privacy-cover");
  await reveal(page);
  await page.locator("main tbody tr").nth(3).locator("input").nth(5).fill("Extra time in tests");
  await shot(page, "students");

  // Its seating rules, with one more pair to keep apart; and its details, colour and free notes.
  await classTab(page, "Seating rules");
  await page.getByLabel("First student").selectOption({ index: 1 });
  await page.getByLabel("Second student").selectOption({ index: 2 });
  await page.getByRole("button", { name: "Keep apart" }).click();
  await shot(page, "seating-rules");
  await classTab(page, "Details");
  await shot(page, "class-details");
});

test("importing class lists", async ({ page }) => {
  await prep(page);
  // (A day in January: the names of new classes get the year then.)
  await page.clock.setFixedTime(new Date("2027-01-12T07:40:00+02:00"));
  await page.locator("main").getByRole("button", { name: "Import class lists" }).click();
  await page.locator("#import-text").fill("10A\nAdams, Ben\nBaker, Zoe\nvan der Merwe, Pieter\nDube, Sipho");
  await page.locator("#import-heard b").first().waitFor();
  await page.locator("#import-text").blur();
  await shot(page, "import-start");
  await page.locator("#import-text").fill("");

  await readFile(page, "Class lists.xlsx", firstLists());
  await shot(page, "import-review");
  await page.getByRole("button", { name: "Columns…" }).click();
  await shotOf(page, modal(page), "import-columns", 2);
  await modal(page).getByRole("button", { name: "Done" }).click();
  await pressImport(page);

  // In April, with newer lists.
  await page.locator("main").getByRole("button", { name: "Import class lists" }).click();
  await readFile(page, "Class lists April.xlsx", newerLists());
  await shot(page, "import-changes");
});

test("the timetable", async ({ page }) => {
  await prep(page);
  await at(page, MONDAY);
  await addClasses(page);
  await nav(page, "Timetable");
  await page.getByRole("button", { name: "Read it from a calendar" }).click();
  await shot(page, "timetable-read");
  await readCalendars(page);
  await shot(page, "timetable-review");
  await page.getByRole("button", { name: "Use this timetable" }).click();

  await shot(page, "timetable");
  await page.getByRole("button", { name: "Change 10A-Science at 10:25" }).click();
  await shotOf(page, modal(page), "timetable-lesson", 2);
  await modal(page).getByRole("button", { name: "Cancel" }).click();
  await page.getByRole("button", { name: "Whole cycle" }).click();
  await shot(page, "timetable-cycle");

  await nav(page, "Home");
  await shotOf(page, page.locator(".tt-strip"), "timetable-home", 8);
  await settings(page, "Timetable");
  await shot(page, "settings-timetable");
  await settingPage(page, "Timetable", "Terms and days off");
  await shot(page, "settings-terms");

  // Freedom Day.
  await at(page, "2027-04-27T08:10");
  await nav(page, "Timetable");
  await page.waitForTimeout(1200); // (The page looks at the clock every second.)
  await shotOf(page, page.locator(".tt-day"), "timetable-day-off", 8);
});

test("the room, and the classes that share it", async ({ page }) => {
  await prep(page);
  const students = (count: number) => {
    const surnames = ["Adams", "Botha", "Cele", "Dube", "Els", "Fourie", "Govender"];
    return "Aiden Bongani Caleb Daniel Ethan Farhan Gareth Hlumelo Imran Jabu Keegan Lwazi Matthew Neo Oliver Pieter Quinton Rohan Sizwe Thabo Umar Vusi William Xolani Yusuf Zane"
      .split(" ")
      .slice(0, count)
      .map((first, i) => `${first} ${surnames[i % surnames.length]}`);
  };
  const press = (name: string) => page.getByRole("button", { name }).click();
  const option = async (name: string) => {
    await press("Room options");
    await press(name);
  };
  const desk = (n: number) => page.locator(".layout-viewport g.desk[data-desk]").nth(n + 1);

  // Another class in the same lab, with a drawing and seats of its own, and one in another lab.
  await addClass(page, "8C Natural Sciences", students(22), ["8", "Natural Sciences", "Lab 2"]);
  await classTab(page, "Room");
  await press("Put these desks in");
  await nav(page, "Seats");
  await press("Randomise");
  await expect(seats(page)).toHaveCount(22, { timeout: 10_000 });
  await expect(page.locator(".shuffle-overlay")).toHaveCount(0);
  await addClass(page, "10A Physical Sciences", students(26), ["10", "Physical Sciences", "Lab 3"]);
  await classTab(page, "Room");
  await page.locator(".room-ways button", { hasText: "Groups" }).click();
  await press("Put these desks in");
  await addClass(page, "12B Physical Sciences", students(26), ["12", "Physical Sciences", "Lab 3"]);

  // The room page, with one desk picked, and then a row of them.
  await openClass(page, "7B-Science");
  await classTab(page, "Room");
  await page.locator(".room-item", { hasText: "Door" }).click();
  await desk(5).click();
  await shot(page, "room-layout");
  await shotOf(page, [desk(5), page.locator(".desk-bar")], "room-desk-bar", 14);
  await shotOf(page, page.locator("main .zoom-controls"), "layout-zoom", 6);
  await page.keyboard.press("Escape");
  await press("Select several");
  for (const n of [10, 11, 12]) await desk(n).click();
  await press("Line up");
  await shotOf(page, page.locator(".room-frame"), "room-line-up", 0);
  await page.keyboard.press("Escape");
  await press("Select several");

  await press("Room options");
  await shotOf(page, [page.getByRole("button", { name: "Room options" }), page.locator(".popover-panel")], "room-options", 6);
  await press("Part of the room");
  const corner = (await page.getByRole("button", { name: /^Bottom right corner/ }).locator(".part-grip").boundingBox())!;
  const row = (await desk(9).boundingBox())!;
  await page.mouse.move(corner.x + corner.width / 2, corner.y + corner.height / 2);
  await page.mouse.down();
  await page.mouse.move(corner.x + corner.width / 2, row.y + row.height + 12, { steps: 4 });
  await page.mouse.up();
  await shot(page, "room-part");
  await page.locator(".room-side").getByRole("button", { name: "Cancel" }).click();

  // One room for the two classes in Lab 2; and the class without desks can have it too.
  await option("Share with other classes…");
  await modal(page).locator(".room-class", { hasText: "8C" }).click();
  await shotOf(page, modal(page), "room-classes", 2);
  await press("Share this room");
  await expect(modal(page)).toHaveCount(0);
  await openClass(page, "12B Physical Sciences");
  await classTab(page, "Room");
  await expect(page.locator(".room-drawn .room-row")).toHaveCount(2);
  await shot(page, "room-start");
  await option("Use another room…");
  await shotOf(page, modal(page), "room-use-another", 2);
});

test("attendance", async ({ page }) => {
  await prep(page);
  await nav(page, "Attendance");
  await page.getByRole("button", { name: "All present" }).click();
  const rows = page.locator(".att-seg");
  await rows.nth(1).locator(".att-btn.A").click();
  await rows.nth(4).locator(".att-btn.L").click();
  await shot(page, "attendance");
  await shotOf(page, page.locator("main .view-header"), "attendance-header", 6);
  await shotOf(page, page.locator("main tbody tr").nth(1), "attendance-row", 4);
  await page.getByRole("button", { name: "Show details" }).click();
  await toTop(page);
  await shot(page, "attendance-details");
});

test("seats", async ({ page }) => {
  await prep(page);
  await nav(page, "Seats");
  await shot(page, "seats");
  await shotOf(page, page.locator("main .view-header"), "seats-toolbar", 6);

  // Pick a student up off their seat to move them.
  await seats(page).nth(5).click({ force: true });
  await shot(page, "seats-move");
  await page.locator(".seat-square.drop-target").first().click({ force: true });

  await page.locator("main button", { hasText: "Randomise" }).click();
  await shot(page, "seats-randomising", 350);
  await expect(page.locator(".shuffle-overlay")).toHaveCount(0, { timeout: 10_000 });
  await shotOf(page, page.locator("main .view-header"), "seats-toolbar-locked", 6);

  await page.locator("main button", { hasText: "Reseat" }).click();
  await shotOf(page, modal(page), "reseat-pin-create", 2);
  await modal(page).getByRole("button", { name: "Cancel" }).click();
});

test("lesson", async ({ page }) => {
  await prep(page);
  await nav(page, "Lesson");
  await shot(page, "lesson");
  await shotOf(page, [page.locator("main .lesson-head"), page.locator("main .lesson-toolbar")], "lesson-toolbar", 6);

  // A seat's pop-up, and the toast with Undo after logging from it.
  await seats(page).nth(4).click({ force: true });
  const pop = page.locator(".behaviour-popover");
  await expect(pop).toBeVisible();
  await shotOf(page, pop, "seat-popover", 10);
  await toasts(page, true);
  await pop.locator(".bh-btn").first().click();
  await shotOf(page, page.locator(".toast"), "toast-undo", 10);
  await toasts(page, false);

  // A note about a student, from their pop-up.
  await seats(page).nth(4).click({ force: true });
  await page.locator(".behaviour-popover").getByRole("button", { name: "Note" }).click();
  await modal(page).locator("textarea").fill("Forgot his calculator again; lend him one and remind him on Friday.");
  await modal(page).getByRole("button", { name: "Assessment" }).click();
  await shotOf(page, modal(page), "quick-note", 2);
  await modal(page).getByRole("button", { name: "Escape" }).click();

  // A trip outside under way.
  await seats(page).nth(9).click({ force: true });
  await page.locator(".behaviour-popover .bathroom-btn").click();
  await page.waitForTimeout(2200);
  await shotOf(page, page.locator(".bathroom-bar"), "bathroom-bar", 6);
  await page.locator(".bathroom-chip").click();

  // Pick a student.
  await toTop(page);
  await page.getByRole("button", { name: "Pick a student" }).click();
  await expect(page.locator(".picker-answer button").first()).toBeVisible({ timeout: 10_000 });
  await shot(page, "pick-a-student");
  await page.locator(".picker-actions button", { hasText: "Close" }).click();

  // Batch entry: choose the behaviour, then tap students.
  await page.getByRole("button", { name: "Batch entry" }).click();
  await shotOf(page, page.locator(".batch-panel"), "batch-choose", 6);
  await page.locator(".batch-panel .bh-btn", { hasText: "Missing homework" }).click();
  for (const i of [2, 7, 13]) await seats(page).nth(i).click({ force: true });
  await toTop(page);
  await shot(page, "batch-selecting");
  await page.locator(".batch-panel button.primary", { hasText: "Save" }).click();
  await page.locator(".batch-panel").getByRole("button", { name: "Done", exact: true }).click();

  // Teaching mode: the full-screen room plan, then the side panel.
  await page.getByRole("button", { name: "Teaching mode" }).click();
  await shot(page, "teaching-room-plan");
  await page.getByRole("button", { name: "Exit teaching mode" }).click();
  await page.getByRole("button", { name: "Side panel" }).click();
  await shotOf(page, page.locator(".strip"), "teaching-side-panel", 0);
  await page.getByTitle("Colour the tables").click();
  await shotOf(page, page.locator(".strip"), "teaching-side-panel-colours", 0);
  await page.locator(".strip-colour-hint button", { hasText: "Done" }).click();
  await page.getByTitle("Exit teaching mode (Esc or T)").click();

  await page.getByRole("button", { name: "Start lesson" }).click();
  await page.getByRole("button", { name: "End lesson" }).click();
  await shotOf(page, modal(page), "end-lesson-dialog", 2);
  await modal(page).locator("button.primary").click();

  // The grid and round pop-ups (Settings → Lesson → Student pop-up).
  for (const style of ["Grid", "Round"] as const) {
    await settings(page, "Lesson");
    await page.getByLabel("Student pop-up", { exact: true }).selectOption(style);
    await nav(page, "Lesson");
    await seats(page).nth(4).click({ force: true });
    const target = style === "Grid" ? [page.locator(".behaviour-popover")] : [page.locator(".student-ring"), page.locator(".ring-name")];
    await shotOf(page, target, style === "Grid" ? "popup-grid" : "popup-round", 10);
    await page.keyboard.press("Escape");
  }
});

test("notes", async ({ page }) => {
  await prep(page);
  await nav(page, "Notes");
  await reveal(page);
  await shot(page, "notes-page");
  // One student's notes, by section (the demo's first student has a detailed note and a tagged quick note).
  await page.getByRole("combobox", { name: "Whose notes" }).selectOption({ index: 2 });
  await page.getByRole("group", { name: "Layout" }).getByRole("button", { name: "By section" }).click();
  await shot(page, "notes-by-section");

  await page.setViewportSize({ width: 1280, height: 1000 });
  await page.getByRole("button", { name: "Detailed note" }).click();
  const section = (name: string) => modal(page).locator(".note-section", { hasText: name }).locator("textarea");
  await section("Work ethic").fill("Works steadily; checks his answers before handing in.");
  await section("Assessment").fill("Strong on calculations; loses marks explaining in words.");
  await shotOf(page, modal(page), "detailed-note", 2);
  await modal(page).getByRole("button", { name: "Cancel" }).click();

  await page.setViewportSize({ width: 1280, height: 1500 });
  await page.getByRole("button", { name: "Form F" }).click();
  const field = (label: string) => modal(page).locator(".formf-row", { hasText: label }).locator("input");
  await field("Teacher").fill(TEACHER);
  await field("applied for").fill("Extra time (25%)");
  await field("terms").fill("3");
  await modal(page).locator(".note-section textarea").fill("Extra time; a reader for longer questions.");
  for (const [answer, question] of [
    ["Yes", "understand what they have read"],
    ["Yes", "frequent spelling errors"],
    ["Yes", "handwriting legible"],
    ["No", "oral work noticeably better"],
    ["Yes", "expression better when typed"],
  ]) {
    await modal(page).getByRole("button", { name: new RegExp(`^${answer.replace("/", "\\/")}: .*${question}`) }).click();
  }
  await modal(page).evaluate((e) => (e.scrollTop = 0));
  await shotOf(page, modal(page), "form-f", 2);
  await modal(page).getByRole("button", { name: "Save and print" }).click();
  await page.setViewportSize(VIEW);
  await shot(page, "form-f-print");
  await page.locator(".formf-portal").getByRole("button", { name: "Close" }).click();
});

test("behaviour log", async ({ page }) => {
  await prep(page);
  await nav(page, "Behaviour");
  await reveal(page);
  await shot(page, "behaviour-log");
  await page.locator("main .view-header select").first().selectOption({ index: 1 });
  await shot(page, "behaviour-log-student");
  await page.locator("main .view-header select").first().selectOption({ index: 0 });
  await shotFrom(page, page.locator("main h2", { hasText: "Outside log" }), "bathroom-log");
});

test("marks", async ({ page }) => {
  await prep(page);
  await nav(page, "Marks");
  await shot(page, "marks-list");

  // A new test marked per question.
  await page.getByRole("button", { name: "New assessment" }).click();
  const form = modal(page);
  await form.locator("input").nth(0).fill("Waves & sound test");
  await form.locator("select").first().selectOption("Physics");
  await form.locator("input[type=number]").first().fill("4");
  await shotOf(page, form, "new-assessment", 2);
  await form.locator("button.primary").click();
  const rows = page.locator("main tbody tr");
  const setup: Array<[string, string, string]> = [
    ["Energy", "6", "L1"],
    ["Energy", "8", "L2"],
    ["Forces", "10", "L3"],
    ["Electricity", "6", "L4"],
  ];
  for (const [i, [topic, marks, level]] of setup.entries()) {
    await rows.nth(i).locator("input").nth(0).fill(topic);
    await rows.nth(i).locator("input").nth(1).fill(marks);
    await rows.nth(i).locator("select").selectOption(level);
  }
  await shot(page, "question-setup");
  await page.getByRole("button", { name: "Back to Marks" }).click();

  // The per-question grid of the demo test, mid-way through a row.
  await page.locator("tr", { hasText: "Forces & energy test" }).getByRole("button", { name: "Enter marks" }).click();
  await reveal(page);
  // A comment on one student's paper: its speech bubble fills in.
  await page.locator(".mark-grid tbody tr").nth(1).locator("button.comment-btn").click();
  await modal(page).locator("textarea").fill("Rushed the last question; ran out of time.");
  await shotOf(page, modal(page), "marking-comment", 2);
  await modal(page).getByRole("button", { name: "Save" }).click();
  await page.locator(".mark-grid tbody tr").nth(4).locator("input.grid-input").nth(2).focus();
  await shot(page, "marking-grid");
  await page.getByRole("button", { name: "Done" }).click();

  // One mark per student.
  await page.locator("tr", { hasText: "Mid-term exam" }).getByRole("button", { name: "Enter marks" }).click();
  await reveal(page);
  await page.locator(".quick-mark-row input.mark-input").nth(2).focus();
  await shot(page, "quick-marking");

  // The calculator beside the marks, adding up the paper still to enter.
  await page.locator(".quick-mark-row input.mark-input").nth(9).focus();
  await page.getByRole("button", { name: "Calculator", exact: true }).click();
  await page.getByRole("textbox", { name: "Sum" }).fill("18+15+14,5");
  await shot(page, "marking-calculator");
  await page.getByRole("button", { name: "Calculator", exact: true }).click();
  await page.getByRole("button", { name: "Done" }).click();

  // View: the same test read-only, with its spreadsheet buttons.
  await page.locator("tr", { hasText: "Mid-term exam" }).getByRole("button", { name: "View" }).click();
  await reveal(page);
  await shot(page, "marks-view");
  await shotOf(page, page.locator("main .view-header"), "marks-view-toolbar", 6);

  // Its template, filled in: one new mark, one changed, one too big.
  const sheets = await downloadTemplate(page);
  const sheetRows = sheets[0].rows;
  const blank = sheetRows.findIndex((r, i) => i > 0 && !r[3]);
  const [changed, tooBig] = [1, 2, 3].filter((i) => i !== blank);
  sheetRows[blank][3] = "61,5";
  sheetRows[changed][3] = "79";
  sheetRows[changed][4] = "Re-marked";
  sheetRows[tooBig][3] = "95";
  await page.getByTestId("mark-import-file").first().setInputFiles({ name: "Marks - Mid-term exam.xlsx", mimeType: "application/octet-stream", buffer: Buffer.from(rebuild(sheets)) });
  await shotOf(page, modal(page), "mark-import-preview", 2);
  await modal(page).getByRole("button", { name: "Cancel" }).click();
  await page.getByRole("button", { name: "Back to Marks" }).click();

  // The markbook: every test at once, with the weighted mark.
  await page.getByRole("button", { name: "Markbook" }).click();
  await reveal(page);
  await shot(page, "markbook");
});

test("tools: the list and its pins, dashboards and parent reports", async ({ page }) => {
  await prep(page);
  await settings(page, "Marks");
  await page.getByLabel("School on reports", { exact: true }).fill(SCHOOL);
  await page.getByLabel("Your name on reports", { exact: true }).fill(TEACHER);
  await page.getByLabel("Your name on reports", { exact: true }).blur();

  await pinTools(page, ["Class & student dashboards", "Parent reports", "Test Timer", "Inclined Plane"]);
  await nav(page, "Tools");
  await page.setViewportSize({ width: 1280, height: 1300 });
  await shotOf(page, toolsList(page), "tools-list", 0, 600);
  await page.keyboard.press("Escape");
  await page.setViewportSize(VIEW);

  await nav(page, "Home");
  await shot(page, "home-tools");
  await page.getByRole("button", { name: "Expand the menu" }).click();
  await page.setViewportSize({ width: 1280, height: 1000 });
  await shotOf(page, page.locator(".nav-rail"), "nav-drawer", 0);
  await page.setViewportSize(VIEW);
  await page.getByRole("button", { name: "Collapse the menu" }).click();

  // Class dashboard, section by section.
  await openTool(page, "Class & student dashboards");
  await reveal(page);
  await page.setViewportSize({ width: 1280, height: 900 });
  await shot(page, "dashboard-class", 1200);
  await shotFrom(page, page.locator("main h2.section-heading", { hasText: /^Students$/ }), "dashboard-class-students");
  await shotFrom(page, page.locator("main h2.section-heading", { hasText: /^Marks$/ }), "dashboard-class-marks", 1200);
  await shotFrom(page, page.locator("main h2.section-heading", { hasText: "Seating insights" }), "dashboard-seating-insights");

  // Student dashboard.
  await page.locator("main .md-tab", { hasText: "Student" }).click();
  await reveal(page);
  await page.getByRole("button", { name: "Next student" }).click();
  await shot(page, "dashboard-student", 1200);
  await shotFrom(page, page.locator("main h2.section-heading", { hasText: /^Marks$/ }), "dashboard-student-marks", 1200);
  await shotFrom(page, page.locator("main h2.section-heading", { hasText: /^Behaviour$/ }), "dashboard-student-behaviour", 1200);
  await page.setViewportSize(VIEW);

  // Print report from the dashboard, then the Parent reports tool itself.
  await page.getByRole("button", { name: "Print report" }).click();
  await expect(page.locator(".report-page")).toHaveCount(1);
  await shot(page, "parent-report-preview", 600);
  await page.locator(".report-actions button", { hasText: "Close" }).click();

  await openTool(page, "Parent reports");
  await reveal(page);
  await shot(page, "parent-reports-tool", 600);
  await shotOf(page, page.locator(".report-options"), "parent-report-options", 0);
  await page.locator(".report-actions button", { hasText: "Home" }).click();
});

test("teaching tools", async ({ page }) => {
  test.setTimeout(240_000);
  await prep(page);

  await openTool(page, "Test Timer");
  await shot(page, "test-timer-setup");
  await page.locator("main button.primary", { hasText: "Start" }).click();
  await page.waitForTimeout(2500);
  await shot(page, "test-timer-running");
  await nav(page, "Attendance");
  await shotOf(page, page.locator(".mini-stack .timer-mini"), "timer-mini", 4);
  await page.locator(".timer-mini").getByRole("button", { name: "Open the test timer" }).click();
  await page.locator("main button", { hasText: "Stop" }).click();

  await openTool(page, "Clock");
  await page.locator(".clock-toolbar button", { hasText: "Analog" }).click();
  await shot(page, "clock-analog");
  await page.locator(".clock-toolbar button", { hasText: "Digital" }).click();
  await settle(page, 800);
  // (Just before a new second: the digits flip at its start.)
  await page.evaluate(() => new Promise((done) => setTimeout(done, 1000 + 750 - (Date.now() % 1000))));
  await shot(page, "clock-digital", 0);

  await openTool(page, "Stopwatch");
  await page.locator("main .sw-main").click();
  await page.waitForTimeout(1300);
  await page.locator("main .sw-btn", { hasText: "Lap" }).click();
  await page.waitForTimeout(1100);
  await page.locator("main .sw-btn", { hasText: "Lap" }).click();
  await page.waitForTimeout(1500);
  await page.locator("main .sw-btn", { hasText: "Lap" }).click();
  await page.waitForTimeout(600);
  await page.locator("main .sw-main").click();
  await shot(page, "stopwatch");

  await openTool(page, "Graph Paper");
  await shot(page, "graph-paper", 800);

  await openTool(page, "Plot Data");
  await page.getByLabel("Title", { exact: true }).fill("Force vs extension of a spring");
  await page.getByLabel("x-axis", { exact: true }).fill("Extension");
  await page.getByLabel("x unit", { exact: true }).fill("m");
  await page.getByLabel("y-axis", { exact: true }).fill("Force");
  await page.getByLabel("y unit", { exact: true }).fill("N");
  const readings: Array<[string, string]> = [
    ["0", "0"],
    ["0,02", "1,1"],
    ["0,04", "2,0"],
    ["0,06", "3,1"],
    ["0,08", "3,9"],
    ["0,10", "5,1"],
  ];
  const rows = page.locator("main .pg-table tbody tr");
  for (const [i, [x, y]] of readings.entries()) {
    await rows.nth(i).locator("input").nth(0).fill(x);
    await rows.nth(i).locator("input").nth(1).fill(y);
  }
  await toTop(page, ".pg-controls");
  await shot(page, "practical-graph", 800);

  await openTool(page, "Kinematic Graphs");
  await shot(page, "motion-graph", 800);

  await openTool(page, "Free-Body Diagrams");
  await page.getByRole("button", { name: "Memo: with values" }).click();
  await toTop(page, ".fb-controls");
  await shot(page, "free-body", 800);
  // Two blocks joined by a string: tension and friction both point left on the 5 kg block, side by side from a bigger dot.
  await page.getByLabel("Set-up").selectOption("two-blocks");
  await shotOf(page, page.locator(".fb-canvas"), "free-body-two-blocks", 8, 600);

  await openTool(page, "Energy Profiles");
  await page.getByLabel("Catalysed path (dashed)").check();
  await toTop(page, ".ep-controls");
  await shot(page, "energy-profile", 800);

  await openTool(page, "Question Variants");
  await toTop(page, ".qv-controls");
  await shot(page, "question-variants", 800);

  await openTool(page, "Inclined Plane");
  await page.getByLabel("Example").selectOption("pulled-angle");
  await toTop(page, ".sl-controls");
  await shot(page, "slope-simulator", 800);

  await openTool(page, "Collisions");
  await page.getByLabel("Example").selectOption("given-bounce");
  await page.getByRole("button", { name: "Run", exact: true }).click();
  await expect(page.getByRole("button", { name: "Run", exact: true })).toBeVisible({ timeout: 15_000 });
  await toTop(page, ".sim-controls");
  await toTop(page, ".sim-main");
  await shot(page, "collisions", 400);

  await openTool(page, "Trampoline");
  await page.getByLabel("When the teddy is let go").selectOption("leave");
  await page.getByRole("button", { name: "Real time" }).click();
  await page.getByRole("button", { name: "Run", exact: true }).click();
  await expect(page.getByRole("button", { name: "Run", exact: true })).toBeVisible({ timeout: 15_000 });
  await toTop(page, ".sim-controls");
  await shot(page, "trampoline", 400);

  await openTool(page, "AC Generator");
  await page.getByRole("button", { name: "Turn it" }).click();
  await expect(page.getByRole("button", { name: "Turn it" })).toBeVisible({ timeout: 10_000 });
  await page.getByRole("button", { name: "Compare at half speed" }).click();
  await expect(page.getByRole("button", { name: "Turn it" })).toBeVisible({ timeout: 10_000 });
  await toTop(page, ".gen-controls");
  await toTop(page, ".gen-main");
  await shot(page, "generator", 400);

  await openTool(page, "Faraday's Law");
  await shot(page, "induction", 800);

  await openTool(page, "Circuits");
  await page.getByLabel("Example circuit").selectOption("series-parallel-lamps");
  await toTop(page, ".cb-controls");
  await shot(page, "circuit-builder", 1200);
  // Five minutes after switch-on, at a hundred times the speed: the resistors in their heat colours, and the Heat panel.
  await page.getByLabel("Example circuit").selectOption("heating");
  await page.getByRole("button", { name: "×100", exact: true }).click();
  await expect(page.locator(".cb-time .cb-clock")).toHaveText(/^t = [3-9]\d\d s$/, { timeout: 15_000 });
  await page.getByRole("button", { name: "Pause", exact: true }).click();
  await page.locator(".cb-controls").evaluate((e) => (e.scrollTop = 266));
  await shot(page, "circuit-builder-heat", 300);

  await openTool(page, "Photoelectric Effect");
  await page.getByLabel("Compare with").selectOption("zinc");
  await page.waitForTimeout(1500);
  await toTop(page, ".sim-controls");
  await toTop(page, ".sim-main");
  await shot(page, "photoelectric", 300);
  await page.getByRole("button", { name: "Emission spectra" }).click();
  for (const [from, to] of [["5", "2"], ["4", "2"], ["2", "1"], ["4", "3"], ["3", "2"]]) {
    await page.getByLabel("From level").selectOption(from);
    await page.getByLabel("To level").selectOption(to);
    await page.getByRole("button", { name: "Fall", exact: true }).click();
  }
  await page.waitForTimeout(1300);
  await toTop(page, ".sim-controls");
  await toTop(page, ".sim-main");
  await shot(page, "emission-spectra", 300);

  // Three charges at right angles (the tool's first set-up): the vectors added tail to head, and the memo.
  await openTool(page, "Fields");
  await toTop(page, ".sim-controls");
  await toTop(page, ".sim-main");
  await shot(page, "fields", 300);
  const fieldNotes = page.locator(".sim-notes");
  await shotOf(page, [fieldNotes.locator("h3", { hasText: "The memo" }), fieldNotes.locator(".sim-steps").first()], "fields-memo", 8, 300);
  // Mars, with the object one radius up: twice as far from the centre, a quarter of g.
  await page.getByRole("button", { name: "Gravitational", exact: true }).click();
  await page.getByLabel("The set-up").first().selectOption("planet");
  await page.getByLabel("The planet").selectOption("mars");
  await page.getByLabel("Height above the surface in km", { exact: true }).fill("3400");
  await toTop(page, ".sim-controls");
  await toTop(page, ".sim-main");
  await shot(page, "fields-planet", 300);

  await openTool(page, "Collision Theory");
  await page.getByRole("button", { name: "×8" }).click();
  await page.getByRole("button", { name: "Run", exact: true }).click();
  await page.waitForTimeout(4000);
  await page.getByRole("button", { name: "Pause" }).click();
  await page.getByRole("button", { name: "Keep this run and start again" }).click();
  await page.getByLabel("Temperature in °C").fill("75");
  await page.getByRole("button", { name: "Run", exact: true }).click();
  await page.waitForTimeout(4000);
  await page.getByRole("button", { name: "Pause" }).click();
  await toTop(page, ".sim-controls");
  await page.locator(".sim-main").evaluate((e) => (e.scrollTop = 250));
  await shot(page, "reaction-rates", 300);

  await openTool(page, "Chemical Equilibrium");
  await page.getByRole("button", { name: "Skip to equilibrium" }).click();
  await page.getByRole("button", { name: "Add 0,02 mol" }).click();
  await page.getByRole("button", { name: "Skip to equilibrium" }).click();
  await page.getByRole("button", { name: "Halve the volume" }).click();
  await page.getByRole("button", { name: "Skip to equilibrium" }).click();
  await toTop(page, ".sim-controls");
  await toTop(page, ".sim-main");
  await shot(page, "chemical-equilibrium", 300);
  const notes = page.locator(".sim-notes");
  await shotOf(page, [notes.locator("h3", { hasText: "Change 2" }), notes.locator(".ce-change").first()], "chemical-equilibrium-notes", 8, 300);
  await shotOf(page, notes.locator(".ce-memo"), "chemical-equilibrium-memo", 8, 300);

  await openTool(page, "Galvanic Cells");
  await page.waitForTimeout(1500);
  await shot(page, "galvanic-cell", 800);

  await openTool(page, "Electrolytic Cells");
  await page.getByLabel("Set-up").selectOption("brine");
  await page.getByRole("button", { name: "×600" }).click();
  await page.getByRole("button", { name: "Switch on" }).click();
  await shot(page, "electrolytic-cell", 1000);
  await page.getByRole("button", { name: "Switch off" }).click();

  // The particle model: the three states with the forces and one particle's path; water heated until it boils;
  // two gases mixing at 25 °C and 80 °C; the NH₃ and HCl tube; the syringe pushed in to half.
  await openTool(page, "Particle Model");
  await page.getByLabel("Trace one particle").check();
  await page.getByLabel("Show the forces between the particles").check();
  await page.waitForTimeout(3000);
  await page.getByRole("button", { name: "Pause" }).click();
  await toTop(page, ".sim-controls");
  await toTop(page, ".sim-main");
  await shot(page, "particle-model", 300);
  await page.getByRole("button", { name: "Run", exact: true }).click();
  await page.getByRole("button", { name: "Heating and cooling" }).click();
  await page.getByRole("button", { name: "×60", exact: true }).click();
  await page.getByRole("button", { name: "Start as a solid" }).click();
  await page.waitForTimeout(5500);
  await page.getByRole("button", { name: "Pause" }).click();
  await shot(page, "particle-model-heating", 300);
  await page.getByRole("button", { name: "Run", exact: true }).click();
  await page.getByRole("button", { name: "Diffusion" }).click();
  await page.getByRole("button", { name: "×4", exact: true }).click();
  await page.getByRole("button", { name: "Lift the partition" }).click();
  await page.waitForTimeout(7000);
  // The next run starts from the same place and waits: set the temperature, then lift the partition.
  await page.getByRole("button", { name: "Keep to compare" }).click();
  await page.getByLabel("Temperature in °C").fill("80");
  await page.getByRole("button", { name: "Lift the partition" }).click();
  await page.waitForTimeout(7000);
  await page.getByRole("button", { name: "Pause" }).click();
  await shot(page, "particle-model-diffusion", 300);
  await page.getByRole("button", { name: "Run", exact: true }).click();
  await page.getByLabel("The set-up").selectOption("tube");
  await page.getByLabel("Temperature in °C").fill("25");
  await expect(page.locator(".sim-readout", { hasText: "The white ring" })).toContainText("cm from the NH₃ end", { timeout: 40_000 });
  await page.waitForTimeout(3000);
  await page.getByRole("button", { name: "Pause" }).click();
  await shotOf(page, page.locator(".sim-board"), "particle-model-tube", 8, 300);
  await page.getByRole("button", { name: "Run", exact: true }).click();
  await page.getByRole("button", { name: "Gas pressure" }).click();
  await page.waitForTimeout(4000);
  await page.getByLabel("Volume in cm³").fill("50");
  await page.waitForTimeout(6000);
  await page.getByRole("button", { name: "Pause" }).click();
  await shot(page, "particle-model-pressure", 300);

  await openTool(page, "Periodic Table");
  await shot(page, "periodic-table", 400);
  await page.locator(".pt-cell[data-z='26']").click();
  await shot(page, "periodic-table-element", 400);
  await page.getByRole("dialog").getByRole("button", { name: "Close" }).click();
  await page.locator("main .md-tab", { hasText: "Substances & bonds" }).click();
  await page.locator("main .seg button", { hasText: /^Organic$/ }).click();
  await page.getByRole("option", { name: "CH₃COOH Ethanoic acid", exact: true }).click();
  await shot(page, "substances", 400);
  await page.locator("main .md-tab", { hasText: "Polyatomic ions" }).click();
  await page.locator(".ion-card[data-ion='nitrate']").click();
  await shot(page, "polyatomic-ions", 400);
  await page.getByRole("dialog").getByRole("button", { name: "Close" }).click();
  await page.locator("main .md-tab", { hasText: "Equations" }).click();
  await page.locator("main .chip", { hasText: "Permanganate and iron(II)" }).click();
  await shot(page, "equations", 400);

  await openTool(page, "pH Curves");
  await page.getByLabel("Solution in the flask").selectOption("ch3cooh");
  for (let i = 0; i < 5; i++) await page.locator(".ti-add button", { hasText: "+5,00" }).click();
  await page.locator(".ti-add button", { hasText: "+0,50" }).click();
  await page.waitForTimeout(600);
  await shot(page, "titration", 600);

  await openTool(page, "Noise Meter");
  await page.locator("main button.primary", { hasText: "Start" }).click();
  await expect(page.locator(".nm-reading")).toContainText(/\d/, { timeout: 10_000 });
  await page.waitForTimeout(3000);
  await shot(page, "noise-meter");
  await page.getByRole("button", { name: "Show to class" }).click();
  await shot(page, "noise-meter-class-view", 600);
  await page.getByRole("button", { name: "Back to the controls" }).click();
  await nav(page, "Attendance");
  await shotOf(page, page.locator(".mini-stack .noise-mini"), "noise-mini", 4);
  await page.locator(".noise-mini").getByRole("button", { name: "Stop listening" }).click();
});

test("teaching tools: the newer simulations, and teacher mode", async ({ page }) => {
  test.setTimeout(240_000);
  await prep(page);

  // Limiting reactants: Mg with HCl in grams, reacted; the rowing crews built; and teacher mode's side panel.
  await openTool(page, "Limiting Reactants");
  await page.getByRole("button", { name: "Rowing crews" }).click();
  await page.getByRole("group", { name: "Which runs out first?" }).getByRole("button", { name: "Oars" }).click();
  await page.getByRole("button", { name: "Build the crews" }).click();
  await expect(page.locator(".sim-readout", { hasText: "Crews made" })).toContainText("3", { timeout: 10_000 });
  await shotOf(page, page.locator(".sim-board"), "limiting-reactants-rowing", 8, 400);
  await page.getByRole("button", { name: "Reactions" }).click();
  await page.getByLabel("The reaction").selectOption("magnesium");
  await page.getByRole("button", { name: "Grams", exact: true }).click();
  await page.getByLabel("Mg in g", { exact: true }).fill("12");
  await page.getByLabel("HCl in g", { exact: true }).fill("29,2");
  await page.getByRole("group", { name: "Which runs out first?" }).getByRole("button", { name: "HCl" }).click();
  await page.getByRole("button", { name: "React", exact: true }).click();
  await expect(page.locator(".sim-readout", { hasText: "Limiting reactant" })).toContainText("HCl", { timeout: 10_000 });
  await toTop(page, ".sim-controls");
  await toTop(page, ".sim-main");
  await shot(page, "limiting-reactants", 400);
  await page.getByRole("button", { name: "Show to class" }).click();
  await page.getByRole("button", { name: "Side panel" }).click();
  await shot(page, "teacher-mode-side", 600);
  await page.getByRole("button", { name: "Close teacher mode" }).click();

  // The DC motor running, with the right-hand rule; then teacher mode's floating panels on the speed graph.
  await openTool(page, "DC Motor");
  await page.getByText("Show a hand rule").click();
  await page.getByRole("button", { name: "Close the switch" }).click();
  await page.waitForTimeout(4000);
  await toTop(page, ".sim-controls");
  await toTop(page, ".sim-main");
  await shot(page, "dc-motor", 300);
  await page.getByText("Back emf", { exact: true }).click();
  await page.getByRole("button", { name: "Start again" }).click();
  await page.getByRole("group", { name: "The graph" }).getByRole("button", { name: "Speed–time" }).click();
  await page.getByRole("button", { name: "Show to class" }).click();
  await page.getByRole("button", { name: "Floating" }).click();
  await page.getByRole("button", { name: "Close the switch" }).click();
  await page.waitForTimeout(7000);
  await shot(page, "teacher-mode-floating", 300);
  await page.getByRole("button", { name: "Side panel" }).click();
  await page.getByRole("button", { name: "Close teacher mode" }).click();
  await page.getByRole("button", { name: "Open the switch" }).click();

  // Gas Laws: Charles' law, six readings with small errors, and the V–θ line back to absolute zero.
  await openTool(page, "Gas Laws");
  await page.getByRole("button", { name: "Charles' law" }).click();
  await page.getByText("Small errors in the readings", { exact: false }).click();
  for (const t of ["0", "20", "40", "60", "80", "100"]) {
    await page.getByLabel("Water bath, θ in °C").fill(t);
    await page.getByRole("button", { name: "Record a reading" }).click();
  }
  await page.getByLabel("Water bath, θ in °C").fill("50");
  // Tall enough for the apparatus and the whole graph.
  await page.setViewportSize({ width: VIEW.width, height: 1250 });
  await shotOf(page, page.locator(".sim-board"), "gas-laws", 8, 400);
  await page.setViewportSize(VIEW);
  await page.getByText("Small errors in the readings", { exact: false }).click();
  await page.getByRole("button", { name: "Boyle's law" }).click();

  // Molecular Shape: water, held still, with its lone pairs, bond dipoles and net dipole.
  await openTool(page, "Molecular Shape");
  await page.getByLabel("Spin the model").uncheck();
  await page.getByRole("button", { name: "Reset the view" }).click();
  await page.getByLabel("The molecule").selectOption("h2o");
  await page.setViewportSize({ width: VIEW.width, height: 1150 });
  await shotOf(page, page.locator(".sim-board"), "molecular-shape", 8, 400);
  await page.setViewportSize(VIEW);
  await page.getByLabel("Spin the model").check();

  // Energy on a Track: G12 with friction, run until the cart comes to rest, on the energy–time graph.
  await openTool(page, "Energy on a Track");
  await page.getByRole("button", { name: "G12: with friction" }).click();
  await page.getByLabel("Friction, μ in").fill("0,2");
  await page.getByLabel("Friction, μ in").blur();
  await page.getByRole("group", { name: "The graph" }).getByRole("button", { name: "Energy–time" }).click();
  await page.getByRole("button", { name: "Let go" }).click();
  await expect(page.getByRole("button", { name: "Let go" })).toBeVisible({ timeout: 20000 });
  await page.setViewportSize({ width: VIEW.width, height: 1250 });
  await shotOf(page, page.locator(".sim-board"), "energy-track", 8, 400);
  await page.setViewportSize(VIEW);
  await page.getByRole("group", { name: "The graph" }).getByRole("button", { name: "Energy bars" }).click();
  await page.getByRole("button", { name: "G10: no friction" }).click();

  await openTool(page, "Refraction and TIR");
  await page.getByLabel("Angle of incidence in °").fill("50");
  await page.getByLabel("Angle of incidence in °").blur();
  await page.setViewportSize({ width: VIEW.width, height: 1250 });
  await shotOf(page, page.locator(".sim-board"), "refraction", 8, 400);
  await page.setViewportSize(VIEW);
  await page.getByLabel("Angle of incidence in °").fill("40");
  await page.getByLabel("Angle of incidence in °").blur();

  await openTool(page, "Wave Machine");
  await page.getByRole("group", { name: "The wave machine" }).getByRole("button", { name: "Pulses" }).click();
  await page.getByLabel("The right pulse's amplitude in").fill("-0,3");
  await page.getByLabel("The right pulse's amplitude in").blur();
  await page.getByRole("button", { name: "Send both" }).click();
  // Halfway through overlapping: the pulses meet in the middle 3 s after they're sent.
  await page.waitForTimeout(2800);
  await page.getByRole("button", { name: "Pause" }).click();
  await page.setViewportSize({ width: VIEW.width, height: 1250 });
  await shotOf(page, page.locator(".sim-board"), "wave-machine", 8, 400);
  await page.setViewportSize(VIEW);
  await page.getByLabel("The right pulse's amplitude in").fill("0,3");
  await page.getByLabel("The right pulse's amplitude in").blur();
  await page.getByRole("group", { name: "The wave machine" }).getByRole("button", { name: "Waves", exact: true }).click();
});

test("teaching tools: the phone sensors", async ({ page }) => {
  // Made-up readings stand in for a phone's sensors (e2e/sensorFeeds.ts), and a tone for the microphone.
  await fakeTone(page);
  await page.reload();
  await prep(page);
  const start = () => page.getByRole("button", { name: "Start", exact: true }).click();
  const big = page.locator(".sensor-big");

  // Three trials of the friction practical, the phone still on the ramp.
  await openTool(page, "Tilt Meter");
  await start();
  for (const deg of [23.6, 24.8, 24.1]) {
    await tiltTo(page, deg);
    await expect(big).toHaveText(`${String(deg).replace(".", ",")}°`);
    await page.getByRole("button", { name: "Keep this trial" }).click();
  }
  await tiltTo(page, 18.4);
  await expect(big).toHaveText("18,4°");
  await shot(page, "tilt-meter", 400);
  await page.getByRole("button", { name: "Stop" }).click();

  // A ride up in a lift: speeding up, steady, slowing down.
  await openTool(page, "Motion Sensor");
  await start();
  for (const [g, ms] of [[9.8, 1500], [11.0, 2000], [9.8, 3000], [8.6, 2000], [9.8, 1500]]) {
    await feel(page, g, 0.15);
    await page.waitForTimeout(ms);
  }
  await page.getByRole("button", { name: "Stop" }).click();
  await shot(page, "motion-sensor", 400);

  // Oersted: zeroed under the wire, then the current switched on.
  await openTool(page, "Magnetic Compass");
  await start();
  await headTo(page, 2);
  await expect(page.locator(".mc-reading")).toHaveText("2°");
  await page.getByRole("button", { name: "Set zero" }).click();
  await headTo(page, 36);
  await expect(page.locator(".mc-swing-reading")).toHaveText("34° anticlockwise");
  await shot(page, "magnetic-compass", 400);
  await page.getByRole("button", { name: "Stop" }).click();

  // A buzzer at rest, then swung round at 10 m·s⁻¹.
  await openTool(page, "Pitch Meter");
  await start();
  await expect(page.locator(".pm-reading")).toContainText("Hz");
  await page.waitForTimeout(1500);
  await page.getByRole("button", { name: "Measure the source at rest" }).click();
  await expect(page.locator(".pm-line").first()).toContainText("At rest");
  await page.getByRole("button", { name: "Reset the highest and lowest" }).click();
  await swingTone(page, 10, 6);
  await page.waitForTimeout(6300);
  await page.getByRole("button", { name: "Stop" }).click();
  await toTop(page, ".sensor-tool");
  await shot(page, "pitch-meter", 400);
  await shotOf(page, page.locator(".panel", { has: page.getByRole("heading", { name: "The Doppler sums" }) }), "pitch-meter-sums", 8, 300);
});

test("settings", async ({ page }) => {
  await prep(page);
  // One section: its name, and its boxes of rows.
  const section = (name: string) => shotOf(page, [page.locator(".settings-title h2"), page.locator(".set-card").first(), page.locator(".set-card").last()], name, 12);
  await settings(page, "Screen");
  await shot(page, "settings-screen");
  await page.getByLabel("Find a setting").fill("seat");
  await shot(page, "settings-search");

  await settings(page, "Lesson");
  await section("settings-lesson");
  await settingPage(page, "Lesson", "Behaviour buttons");
  await page.setViewportSize({ width: 1280, height: 1100 });
  await shotOf(page, page.locator(".bh-table"), "settings-behaviour-buttons", 12);
  const iconButton = page.getByRole("button", { name: "Icon for Talking / off task" });
  await iconButton.click();
  await shotOf(page, [iconButton, page.locator(".icon-picker")], "behaviour-icon-picker", 6);
  await page.keyboard.press("Escape");
  await page.setViewportSize(VIEW);

  // A second grade that shares the demo grade's topics, so the picture shows Same topics as and its note.
  await settingPage(page, "Marks", "Topics");
  await page.getByRole("button", { name: "Grade", exact: true }).click();
  await modal(page).locator("input").fill("8");
  await modal(page).locator("button.primary").click();
  await page.getByLabel("Same topics as").selectOption("7");
  await shot(page, "settings-topics");
  await settings(page, "Marks");
  await section("settings-marks");
  await settings(page, "Notes");
  await section("settings-notes");

  await settingPage(page, "Data", "Export to Excel");
  await shot(page, "settings-export");
  // The data as in the installed app: with its updates, and a real folder in place of the demo's.
  await page.evaluate((version) => {
    const invoke = (command: string) => Promise.resolve(command === "plugin:app|version" ? version : null);
    Object.assign(window, { __TAURI_INTERNALS__: { invoke, transformCallback: () => 0 } });
  }, VERSION);
  await settings(page, "Data");
  await setting(page, "Data folder").locator("code").evaluate((e) => (e.textContent = "C:\\Users\\teacher\\OneDrive\\ClassroomData"));
  await expect(setting(page, "Updates")).toContainText(VERSION);
  await section("settings-data");
  await page.evaluate(() => Reflect.deleteProperty(window, "__TAURI_INTERNALS__"));

  // Colours: the teaching room plan in Dark, and in navy and gold.
  await settings(page, "Screen");
  await page.getByLabel("Light or dark", { exact: true }).selectOption("Dark");
  await nav(page, "Lesson");
  await shot(page, "lesson-dark");
  await settings(page, "Screen");
  await page.getByLabel("Light or dark", { exact: true }).selectOption("Light");
  await page.getByLabel("Colours", { exact: true }).selectOption("Navy and gold");
  await nav(page, "Lesson");
  await shot(page, "lesson-navy");
});

test("your data: when the data folder isn't ready", async ({ page }) => {
  const realDir = "G:\\My Drive\\ClassroomData";
  // The demo's in-memory folder, shown as a teacher's Google Drive one would be.
  const asDrive = async () =>
    page.locator(".waiting-panel code, .folder-banner code").evaluateAll((els, dir) => els.forEach((e) => (e.textContent = dir)), realDir);
  await page.goto("/?simulate=folder-missing&wait=30");
  await prep(page);
  await expect(page.getByRole("heading", { name: "Waiting for your data folder…" })).toBeVisible();
  await asDrive();
  await shotOf(page, page.locator(".waiting-panel"), "folder-waiting", 0);

  await page.getByRole("button", { name: "Open this computer's copy now" }).click();
  await nav(page, "Attendance");
  await page.locator(".att-seg").first().locator(".att-btn.A").click();
  // Once the message has gone, only the small chip in the top bar says so.
  await expect(page.locator(".toast")).toHaveCount(0, { timeout: 10_000 });
  await expect(page.locator(".top-bar .send-status")).toHaveText("This computer's copy");
  await shotOf(page, page.locator(".top-bar"), "folder-working-from-copy", 0);

  // Another computer recorded a register meanwhile, so the two are joined; with
  // nothing to look at, a short message says so.
  await toasts(page, true);
  await page.evaluate(async () => {
    const rel = "classes/7B-Science/attendance.csv";
    const drive = (await window.__ckDemo!.readOnDrive(rel)) ?? "date,student_id,status,note\r\n";
    await window.__ckDemo!.editOnDrive(rel, `${drive}2001-01-01,elsewhere,L,\r\n`);
    await window.__ckDemo!.folderBack();
  });
  const done = page.locator(".toast");
  await expect(done).toContainText("Your data folder is back", { timeout: 15_000 });
  await shotOf(page, done, "folder-copied-back", 0);
});
