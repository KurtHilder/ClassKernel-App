import { Page } from "@playwright/test";
import { enableTools, expect, nav, openTool, reveal, settingsTab, test } from "./fixtures";

// Switching between the classroom and the open tools, like switching between
// apps: each stays just as it was left, the switcher in the top bar brings any
// of them back, Ctrl+Tab flicks between the last two, and × closes a tool.

const switcher = (page: Page) => page.getByRole("navigation", { name: /Switch between the classroom/ });
const chip = (page: Page, name: string) => switcher(page).getByRole("button", { name, exact: true });
const classroom = (page: Page) => switcher(page).locator(".switch-chip.classroom");

test("a tool stays as it was left while the teacher goes back to the classroom, and so does the classroom page", async ({ page }) => {
  await enableTools(page, ["chemistry-reference"]);
  // Half-way through entering a test's marks.
  await nav(page, "Marks");
  await page.locator("tr", { hasText: "Mid-term exam" }).getByRole("button", { name: "Enter marks" }).click();
  await reveal(page);
  await expect(page.locator(".top-bar-title")).toContainText("Marks");
  await expect(page.locator(".quick-mark-row").first()).toBeVisible();

  // Open the chemistry reference from the Tools list on the rail, on its Substances tab.
  await page.locator(".nav-rail .nav-item", { hasText: "Tools" }).click();
  await page.getByRole("dialog", { name: "Tools" }).getByRole("button", { name: /Chemistry reference/ }).click();
  await expect(page.locator(".top-bar-title")).toHaveText("Chemistry reference");
  await page.locator("main .md-tab", { hasText: "Substances & bonds" }).click();
  await expect(page.locator(".sub-detail")).toContainText("Water");

  // The switcher: back to the classroom, as it was, marks and all (behind the
  // privacy cover again, as after any move away from them).
  await expect(classroom(page)).toContainText("Marks");
  await classroom(page).click();
  await reveal(page);
  await expect(page.locator(".quick-mark-row").first()).toBeVisible();
  await expect(page.locator(".top-bar-title")).toContainText("Marks");
  await expect(page.locator(".chemistry")).toBeHidden();

  // And back to the tool, still on its Substances tab.
  await chip(page, "Chemistry reference").click();
  await expect(page.locator("main .md-tab.active")).toHaveText("Substances & bonds");
  await expect(page.locator(".quick-mark-row").first()).toBeHidden();
  // The ← goes back to the classroom page too.
  await page.getByRole("button", { name: "Back to the classroom: Marks" }).click();
  await reveal(page);
  await expect(page.locator(".quick-mark-row").first()).toBeVisible();
});

test("Ctrl+Tab flicks between the last two, and × closes a tool, which then opens afresh", async ({ page }) => {
  await enableTools(page, ["chemistry-reference", "clock"]);
  await openTool(page, "Chemistry reference");
  await page.locator("main .md-tab", { hasText: "Polyatomic ions" }).click();
  // Straight from one tool to the next, with the switcher's +.
  await switcher(page).getByRole("button", { name: "Open another tool" }).click();
  await page.getByRole("dialog", { name: "Tools" }).locator(".launcher-tool").filter({ has: page.getByText("Clock", { exact: true }) }).click();
  await expect(page.locator(".top-bar-title")).toHaveText("Clock");
  await page.keyboard.press("Control+Tab");
  await expect(page.locator(".top-bar-title")).toHaveText("Chemistry reference");
  await expect(page.locator("main .md-tab.active")).toHaveText("Polyatomic ions");
  await page.keyboard.press("Control+Tab");
  await expect(page.locator(".top-bar-title")).toHaveText("Clock");

  // Closing the one in front goes back to what was used before it.
  await switcher(page).getByRole("button", { name: "Close Clock" }).click();
  await expect(page.locator(".top-bar-title")).toHaveText("Chemistry reference");
  await expect(chip(page, "Clock")).toHaveCount(0);
  await switcher(page).getByRole("button", { name: "Close Chemistry reference" }).click();
  await expect(page.locator(".top-bar-title")).toHaveText("ClassKernel");
  // Nothing open: no switcher. Opened again, the tool starts afresh.
  await expect(switcher(page)).toHaveCount(0);
  await openTool(page, "Chemistry reference");
  await expect(page.locator("main .md-tab.active")).toHaveText("Periodic table");
});

test("a tool switched off in Settings closes; one shown to the class keeps the screen from Ctrl+Tab", async ({ page }) => {
  await enableTools(page, ["clock", "collisions"]);
  await openTool(page, "Clock");
  await settingsTab(page, "Tools");
  await page.locator("#plugin-clock").uncheck();
  // Closed with it: nothing left in the switcher, and Ctrl+Tab has nowhere to go.
  await expect(switcher(page)).toHaveCount(0);
  await page.keyboard.press("Control+Tab");
  await expect(page.locator("#plugin-clock")).toBeVisible();

  // Shown to the class, a tool keeps the screen until it hands it back.
  await openTool(page, "Collisions and impulse");
  await page.getByRole("button", { name: "Show to class" }).click();
  const board = page.locator(".sim-board.class-view");
  await expect(board).toBeVisible();
  await page.keyboard.press("Control+Tab");
  await expect(board).toBeVisible();
  await board.getByRole("button", { name: "Back to the controls" }).click();
  await page.keyboard.press("Control+Tab");
  await expect(page.locator(".top-bar-title")).not.toHaveText("Collisions and impulse");
});

test("a tool behind the classroom leaves the keys alone", async ({ page }) => {
  await enableTools(page, ["stopwatch"]);
  await openTool(page, "Stopwatch");
  const display = page.locator(".sw-display");
  const reading = await display.getAttribute("aria-label");
  await nav(page, "Attendance");
  await page.locator("body").press("Space");
  await page.waitForTimeout(300);
  await chip(page, "Stopwatch").click();
  await expect(display).toHaveAttribute("aria-label", reading!);
  const panel = page.locator(".sw-controls");
  await expect(panel.getByRole("button", { name: "Start", exact: true })).toBeVisible();
  // In front, Space starts it as before.
  await page.locator("body").press("Space");
  await expect(panel.getByRole("button", { name: "Pause", exact: true })).toBeVisible();
});

test("a simulation behind the classroom stands still, and carries on from there when it is back", async ({ page }) => {
  await enableTools(page, ["collisions"]);
  await openTool(page, "Collisions and impulse");
  const time = page.locator(".sim-readout", { hasText: /^Time/ }).locator(".sim-readout-value");
  const seconds = async () => Number((await time.textContent())!.replace(" s", "").replace(",", "."));
  await page.getByRole("button", { name: "Run", exact: true }).click();
  await expect.poll(seconds).toBeGreaterThan(0.05);
  await classroom(page).click();
  await page.waitForTimeout(150);
  const left = await seconds();
  await page.waitForTimeout(800);
  expect(await seconds()).toBe(left);
  // Back in front, still running, from the moment it was left.
  await chip(page, "Collisions and impulse").click();
  await expect(page.getByRole("button", { name: "Pause", exact: true })).toBeVisible();
  await expect.poll(seconds).toBeGreaterThan(left);
});

test("the Tools list finds a tool and switches it on; past eight open, the one used longest ago closes", async ({ page }) => {
  await page.locator(".nav-rail .nav-item", { hasText: "Tools" }).click();
  const dialog = page.getByRole("dialog", { name: "Tools" });
  await expect(dialog.locator(".launcher-tool.off")).not.toHaveCount(0);
  await dialog.getByRole("searchbox", { name: "Find a tool" }).fill("Nernst");
  await expect(dialog.locator(".launcher-tool")).toHaveCount(1);
  await page.keyboard.press("Enter");
  await expect(page.locator(".top-bar-title")).toHaveText("Galvanic cell animator");
  await expect(page.locator(".toast")).toContainText("switched on");

  // Seven more from the switcher's +, then a ninth.
  const more = ["Clock", "Stopwatch", "Graph paper generator", "Practical graph plotter", "Motion graph builder", "Block on a slope", "Generator", "Reaction rates"];
  for (const name of more) {
    await switcher(page).getByRole("button", { name: "Open another tool" }).click();
    await page.getByRole("dialog", { name: "Tools" }).locator(".launcher-tool").filter({ has: page.getByText(name, { exact: true }) }).click();
    await expect(page.locator(".top-bar-title")).toHaveText(name);
  }
  await expect(page.locator(".toast")).toContainText("Galvanic cell animator was closed");
  await expect(switcher(page).locator(".switch-chip.tool")).toHaveCount(8);
  await expect(page.locator(".tool-pane")).toHaveCount(8);
});

test("Explanations hides the notes under a simulation's settings, and is remembered", async ({ page }) => {
  await enableTools(page, ["collisions"]);
  await openTool(page, "Collisions and impulse");
  const notes = page.locator(".sim-controls p.muted.sim-note");
  await expect(notes.first()).toBeVisible();
  const toggle = page.getByRole("switch", { name: "Explanations" });
  await expect(toggle).toHaveAttribute("aria-checked", "true");
  await toggle.click();
  await expect(toggle).toHaveAttribute("aria-checked", "false");
  await expect(notes.first()).toBeHidden();
  await page.reload();
  await enableTools(page, ["collisions"]);
  await openTool(page, "Collisions and impulse");
  await expect(page.getByRole("switch", { name: "Explanations" })).toHaveAttribute("aria-checked", "false");
  await expect(page.locator(".sim-controls p.muted.sim-note").first()).toBeHidden();
});
