import { Page } from "@playwright/test";
import { enableTools, expect, nav, openTool, reveal, settingsTab, test } from "./fixtures";

// The keyboard shortcuts (src/lib/shortcuts.ts): the list on F1, the keys that
// work on every screen, each page's single letters, and Space for the
// simulations. Letters typed into a box stay letters, and nothing answers
// from a page hidden behind a tool or a dialog.

const title = (page: Page) => page.locator(".top-bar-title");
const list = (page: Page) => page.getByRole("dialog", { name: "Keyboard shortcuts" });
const toast = (page: Page) => page.locator(".toast");
const switcher = (page: Page) => page.getByRole("navigation", { name: /Switch between the classroom/ });

test("F1 and ? show the list of shortcuts and hide it again; Settings has it too", async ({ page }) => {
  await page.keyboard.press("F1");
  await expect(list(page)).toBeVisible();
  await expect(list(page).getByRole("heading", { name: "Anywhere in the app" })).toBeVisible();
  await expect(list(page).getByRole("heading", { name: "Attendance" })).toBeVisible();
  await page.keyboard.press("F1");
  await expect(list(page)).toHaveCount(0);
  await page.keyboard.press("?");
  await expect(list(page)).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(list(page)).toHaveCount(0);

  // A ? typed in a box is just a ?.
  await nav(page, "Notes");
  await reveal(page);
  const search = page.getByRole("searchbox", { name: "Search the notes" });
  await search.click();
  await page.keyboard.type("why?");
  await expect(search).toHaveValue("why?");
  await expect(list(page)).toHaveCount(0);

  await settingsTab(page, "General");
  await page.getByRole("button", { name: "Show the shortcuts" }).click();
  await expect(list(page)).toBeVisible();
  await list(page).getByRole("button", { name: "Close" }).click();
  await expect(list(page)).toHaveCount(0);
});

test("Alt and a number go to the pages, in the rail's order, with Settings on 9 and the timetable on 0", async ({ page }) => {
  await page.keyboard.press("Alt+0");
  await expect(title(page)).toHaveText("Timetable");
  await page.keyboard.press("Alt+2");
  await expect(title(page)).toHaveText("Attendance");
  await page.keyboard.press("Alt+7");
  await expect(title(page)).toHaveText("Marks");
  await page.keyboard.press("Alt+9");
  await expect(title(page)).toHaveText("Settings");
  await page.keyboard.press("Alt+1");
  await expect(title(page)).toHaveText("ClassKernel");
  // The rail's tooltips give the keys.
  await expect(page.locator(".nav-rail .nav-item", { hasText: "Attendance" })).toHaveAttribute("title", "Attendance (Alt+2)");
  await expect(page.locator(".nav-rail .nav-item", { hasText: "Timetable" })).toHaveAttribute("title", "Timetable (Alt+0)");
  await expect(page.locator(".nav-rail .nav-item", { hasText: "Tools" })).toHaveAttribute("title", "Tools (Ctrl+K)");
});

test("Ctrl+K opens a tool, Ctrl+Tab goes back and forth, Ctrl+W closes it; the page's letters wait behind it", async ({ page }) => {
  await nav(page, "Lesson");
  await page.keyboard.press("Control+K");
  const tools = page.getByRole("dialog", { name: "Tools" });
  await expect(tools).toBeVisible();
  await tools.locator(".launcher-tool").filter({ has: page.getByText("Clock", { exact: true }) }).click();
  await expect(title(page)).toHaveText("Clock");

  // The Lesson page is still open behind the clock, but its P waits.
  await page.keyboard.press("p");
  await expect(page.locator(".picker-overlay")).toHaveCount(0);

  await page.keyboard.press("Control+Tab");
  await expect(title(page)).toHaveText("Lesson");
  await page.keyboard.press("Control+Tab");
  await expect(title(page)).toHaveText("Clock");
  await expect(switcher(page).getByRole("button", { name: "Close Clock" })).toHaveAttribute("title", "Close Clock (Ctrl+W)");
  await page.keyboard.press("Control+W");
  await expect(title(page)).toHaveText("Lesson");
  await expect(switcher(page)).toHaveCount(0);
});

test("Ctrl+O opens the class menu on the class in use; the arrows move through it and Escape closes it", async ({ page }) => {
  const button = page.locator(".top-bar .class-picker-btn");
  await expect(button).toHaveAttribute("title", "Change class (Ctrl+O)");
  await page.keyboard.press("Control+O");
  const menu = page.getByRole("menu", { name: "Classes" });
  await expect(menu).toBeVisible();
  const inUse = menu.getByRole("menuitemradio", { checked: true });
  await expect(inUse).toBeFocused();
  // Round from the first to the last, and End and Home to the ends.
  await page.keyboard.press("End");
  await expect(menu.getByRole("menuitem", { name: "New class" })).toBeFocused();
  await page.keyboard.press("ArrowDown");
  await expect(menu.locator(".menu-item").first()).toBeFocused();
  await page.keyboard.press("ArrowUp");
  await expect(menu.getByRole("menuitem", { name: "New class" })).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(menu).toHaveCount(0);
  await expect(button).toBeFocused();
  // Ctrl+O again opens it, and once more closes it.
  await page.keyboard.press("Control+O");
  await expect(menu).toBeVisible();
  await page.keyboard.press("Control+O");
  await expect(menu).toHaveCount(0);
});

test("Ctrl+Z presses a toast's Undo", async ({ page }) => {
  await nav(page, "Attendance");
  // A school day long ago, with nobody marked yet.
  await page.locator('input[type="date"]').fill("2020-01-06");
  const students = await page.locator(".att-seg").count();
  const summary = page.locator(".att-summary");
  await expect(summary).toContainText(`${students} unmarked`);
  await page.getByRole("button", { name: "All present" }).click();
  await expect(summary).toContainText("0 unmarked");
  await page.keyboard.press("Control+Z");
  await expect(summary).toContainText(`${students} unmarked`);
  await expect(toast(page)).toHaveCount(0);
  // With no Undo showing, Ctrl+Z changes nothing.
  await page.getByRole("button", { name: "All present" }).click();
  await page.keyboard.press("Control+Z");
  await page.keyboard.press("Control+Z");
  await expect(summary).toContainText(`${students} unmarked`);
});

test("the register from the keyboard: a letter marks the next student, the arrows choose another", async ({ page }) => {
  await nav(page, "Attendance");
  const date = page.locator('input[type="date"]');
  await date.fill("2020-01-06");
  const rows = page.locator(".att-seg");
  // In the date box, a letter is not a mark.
  await page.keyboard.press("p");
  await expect(rows.locator(".att-btn.on")).toHaveCount(0);
  await page.locator(".att-legend").click();

  // Nobody chosen: the first without a mark, then on to the next.
  await page.keyboard.press("p");
  await expect(rows.nth(0).locator(".att-btn.P")).toHaveClass(/\bon\b/);
  await expect(rows.nth(1).locator(".att-btn.P")).toBeFocused();
  await page.keyboard.press("a");
  await expect(rows.nth(1).locator(".att-btn.A")).toHaveClass(/\bon\b/);
  await expect(rows.nth(2).locator(".att-btn.P")).toBeFocused();

  // Back up one and change it; the next without a mark comes next.
  await page.keyboard.press("ArrowUp");
  await expect(rows.nth(1).locator(".att-btn.A")).toBeFocused();
  await page.keyboard.press("l");
  await expect(rows.nth(1).locator(".att-btn.L")).toHaveClass(/\bon\b/);
  await expect(rows.nth(2).locator(".att-btn.P")).toBeFocused();

  // Along a student's buttons, and Enter presses one.
  await page.keyboard.press("ArrowRight");
  await expect(rows.nth(2).locator(".att-btn.A")).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(rows.nth(2).locator(".att-btn.A")).toHaveClass(/\bon\b/);

  // Everyone marked and nobody chosen: it says how to choose.
  await page.getByRole("button", { name: "All present" }).click();
  await page.keyboard.press("e");
  await expect(toast(page)).toContainText("Everyone has a mark");
  await page.keyboard.press("ArrowDown");
  await expect(rows.nth(0).locator(".att-btn.P")).toBeFocused();
  await page.keyboard.press("e");
  await expect(rows.nth(0).locator(".att-btn.E")).toHaveClass(/\bon\b/);
});

test("the lesson's keys: P picks, N writes a note, B starts a batch, T goes into teaching mode and out", async ({ page }) => {
  await nav(page, "Lesson");
  await expect(page.getByRole("button", { name: "Pick a student" })).toHaveAttribute("title", "Choose a random student (P)");
  await page.keyboard.press("p");
  await expect(page.locator(".picker-overlay")).toBeVisible();
  // The picker has the keys to itself.
  await page.keyboard.press("n");
  await expect(page.locator(".modal.note-modal")).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(page.locator(".picker-overlay")).toHaveCount(0);

  await page.keyboard.press("n");
  const note = page.locator(".modal.note-modal");
  await expect(note).toBeVisible();
  // Typed into the note, the letters are words.
  await page.keyboard.type("Brilliant practical today");
  await expect(note.locator("textarea")).toHaveValue("Brilliant practical today");
  await expect(page.locator(".picker-overlay")).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(note).toHaveCount(0);

  await page.keyboard.press("b");
  await expect(page.locator(".batch-panel")).toContainText("Choose what to record");
  await page.keyboard.press("Escape");
  await expect(page.locator(".batch-panel")).toHaveCount(0);

  await page.keyboard.press("t");
  await expect(page.locator(".focus-shell")).toBeVisible();
  await expect(page.locator(".nav-rail")).toBeHidden();
  // Teaching mode keeps to the lesson: Alt+2 stays here, F1 still lists the keys.
  await page.keyboard.press("Alt+2");
  await expect(page.locator(".focus-shell")).toBeVisible();
  await page.keyboard.press("F1");
  await expect(list(page)).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(list(page)).toHaveCount(0);
  await expect(page.locator(".focus-shell")).toBeVisible();
  await page.keyboard.press("p");
  await expect(page.locator(".picker-overlay")).toBeVisible();
  await page.keyboard.press("Escape");
  await page.keyboard.press("t");
  await expect(page.locator(".nav-rail")).toBeVisible();
  await expect(title(page)).toHaveText("Lesson");
});

test("the side panel answers P and T as the room plan does", async ({ page }) => {
  await nav(page, "Lesson");
  await page.getByRole("button", { name: "Side panel" }).click();
  await expect(page.locator(".strip")).toBeVisible();
  await page.keyboard.press("p");
  await expect(page.locator(".picker-overlay")).toBeVisible();
  await page.keyboard.press("Escape");
  await page.keyboard.press("t");
  await expect(page.locator(".nav-rail")).toBeVisible();
});

test("N on the Notes page writes a quick note", async ({ page }) => {
  await nav(page, "Notes");
  await page.keyboard.press("n");
  await expect(page.locator(".modal.note-modal")).toBeVisible();
});

test("Space runs and pauses a simulation, in its class view too; a button reached with Tab takes Space itself", async ({ page }) => {
  await enableTools(page, ["collisions"]);
  await openTool(page, "Collisions");
  const run = page.getByRole("button", { name: "Run", exact: true });
  const pause = page.getByRole("button", { name: "Pause", exact: true });
  await expect(run).toHaveAttribute("title", "Or press Space");

  // Behind the classroom, Space leaves it alone.
  await page.keyboard.press("Control+Tab");
  await page.locator("body").press("Space");
  await page.keyboard.press("Control+Tab");
  await expect(run).toBeVisible();

  await page.locator("body").press("Space");
  await expect(pause).toBeVisible();
  await page.locator("body").press("Space");
  await expect(run).toBeVisible();

  // A button clicked a moment ago keeps the focus, but Space still runs and pauses, once.
  await run.click();
  await expect(pause).toBeVisible();
  await page.keyboard.press("Space");
  await expect(run).toBeVisible();

  // Reached with Tab, Reset takes Space as any button does.
  const time = page.locator(".sim-readout", { hasText: /^Time/ }).locator(".sim-readout-value");
  const seconds = async () => Number((await time.textContent())!.replace(" s", "").replace(",", "."));
  expect(await seconds()).toBeGreaterThan(0);
  const reset = page.getByRole("button", { name: "Reset", exact: true }).first();
  await reset.focus();
  await page.keyboard.press("Shift+Tab");
  await page.keyboard.press("Tab");
  await expect(reset).toBeFocused();
  await page.keyboard.press("Space");
  await expect.poll(seconds).toBe(0);
  await expect(run).toBeVisible();

  // Shown to the class, Space runs it there.
  await page.getByRole("button", { name: "Show to class" }).click();
  const board = page.locator(".teacher-mode");
  await expect(board).toBeVisible();
  await page.locator("body").press("Space");
  await expect(board.getByRole("button", { name: "Pause", exact: true })).toBeVisible();
  await page.locator("body").press("Space");
  await expect(board.getByRole("button", { name: "Run", exact: true })).toBeVisible();
});
