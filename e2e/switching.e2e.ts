import { Page } from "@playwright/test";
import { expect, nav, openTool, pickTool, pinTools, reveal, test, toolsList } from "./fixtures";

// Switching between the classroom and the open tools, like switching between
// apps: each stays just as it was left, the switcher in the top bar brings any
// of them back, Ctrl+Tab flicks between the last two, and × closes a tool.

const switcher = (page: Page) => page.getByRole("navigation", { name: /Switch between the classroom/ });
const chip = (page: Page, name: string) => switcher(page).getByRole("button", { name, exact: true });
const classroom = (page: Page) => switcher(page).locator(".switch-chip.classroom");

test("a tool stays as it was left while the teacher goes back to the classroom, and so does the classroom page", async ({ page }) => {
  // Half-way through entering a test's marks.
  await nav(page, "Marks");
  await page.locator("tr", { hasText: "Mid-term exam" }).getByRole("button", { name: "Enter marks" }).click();
  await reveal(page);
  await expect(page.locator(".top-bar-title")).toContainText("Marks");
  await expect(page.locator(".quick-mark-row").first()).toBeVisible();

  // Open the chemistry reference from the Tools list on the rail, on its Substances tab.
  await page.locator(".nav-rail .nav-item", { hasText: "Tools" }).click();
  await pickTool(page, "Periodic Table");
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
  await chip(page, "Periodic Table").click();
  await expect(page.locator("main .md-tab.active")).toHaveText("Substances & bonds");
  await expect(page.locator(".quick-mark-row").first()).toBeHidden();
  // The ← goes back to the classroom page too.
  await page.getByRole("button", { name: "Back to the classroom: Marks" }).click();
  await reveal(page);
  await expect(page.locator(".quick-mark-row").first()).toBeVisible();
});

test("Ctrl+Tab flicks between the last two, and × closes a tool, which then opens afresh", async ({ page }) => {
  await openTool(page, "Periodic Table");
  await page.locator("main .md-tab", { hasText: "Polyatomic ions" }).click();
  // Straight from one tool to the next, with the switcher's +.
  await switcher(page).getByRole("button", { name: "Open another tool" }).click();
  await pickTool(page, "Clock");
  await page.keyboard.press("Control+Tab");
  await expect(page.locator(".top-bar-title")).toHaveText("Periodic Table");
  await expect(page.locator("main .md-tab.active")).toHaveText("Polyatomic ions");
  await page.keyboard.press("Control+Tab");
  await expect(page.locator(".top-bar-title")).toHaveText("Clock");

  // Closing the one in front goes back to what was used before it.
  await switcher(page).getByRole("button", { name: "Close Clock" }).click();
  await expect(page.locator(".top-bar-title")).toHaveText("Periodic Table");
  await expect(chip(page, "Clock")).toHaveCount(0);
  await switcher(page).getByRole("button", { name: "Close Periodic Table" }).click();
  await expect(page.locator(".top-bar-title")).toHaveText("ClassKernel");
  // Nothing open: no switcher. Opened again, the tool starts afresh.
  await expect(switcher(page)).toHaveCount(0);
  await openTool(page, "Periodic Table");
  await expect(page.locator("main .md-tab.active")).toHaveText("Periodic table");
});

test("a tool opens without a pin and stays off Home; taking its pin out leaves it open, and Undo puts it back", async ({ page }) => {
  await openTool(page, "Clock");
  await nav(page, "Home");
  const cards = page.locator(".tool-card");
  await expect(cards).toHaveCount(0);
  await pinTools(page, ["Clock", "Stopwatch"]);
  await expect(cards).toHaveCount(2);
  await cards.getByRole("button", { name: "Keep Clock on Home" }).click();
  await expect(cards).toHaveCount(1);
  await expect(chip(page, "Clock")).toBeVisible();
  await page.locator(".toast").getByRole("button", { name: "Undo" }).click();
  await expect(cards).toHaveCount(2);
  // The card itself opens the tool.
  await cards.locator(".tool-open", { hasText: "Stopwatch" }).click();
  await expect(page.locator(".top-bar-title")).toHaveText("Stopwatch");
});

test("a tool shown to the class keeps the screen from Ctrl+Tab until it hands it back", async ({ page }) => {
  await openTool(page, "Collisions");
  await page.getByRole("button", { name: "Show to class" }).click();
  const board = page.locator(".teacher-mode");
  await expect(board).toBeVisible();
  await page.keyboard.press("Control+Tab");
  await expect(board).toBeVisible();
  await board.getByRole("button", { name: "Close teacher mode" }).click();
  await page.keyboard.press("Control+Tab");
  await expect(page.locator(".top-bar-title")).not.toHaveText("Collisions");
});

test("a tool behind the classroom leaves the keys alone", async ({ page }) => {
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
  await openTool(page, "Collisions");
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
  await chip(page, "Collisions").click();
  await expect(page.getByRole("button", { name: "Pause", exact: true })).toBeVisible();
  await expect.poll(seconds).toBeGreaterThan(left);
});

test("the Tools list finds a tool and opens it; past eight open, the one used longest ago closes", async ({ page }) => {
  await nav(page, "Tools");
  const dialog = toolsList(page);
  await dialog.getByRole("searchbox", { name: "Find a tool" }).fill("Nernst");
  await expect(dialog.locator(".launcher-tool")).toHaveCount(1);
  await page.keyboard.press("Enter");
  await expect(page.locator(".top-bar-title")).toHaveText("Galvanic Cells");

  // Seven more from the switcher's +, then a ninth.
  const more = ["Clock", "Stopwatch", "Graph Paper", "Plot Data", "Kinematic Graphs", "Inclined Plane", "AC Generator", "Collision Theory"];
  for (const name of more) {
    await switcher(page).getByRole("button", { name: "Open another tool" }).click();
    await pickTool(page, name);
  }
  await expect(page.locator(".toast")).toContainText("Galvanic Cells was closed");
  await expect(switcher(page).locator(".switch-chip.tool")).toHaveCount(8);
  await expect(page.locator(".tool-pane")).toHaveCount(8);
});

test("Explanations hides the notes under a simulation's settings, and is remembered", async ({ page }) => {
  await openTool(page, "Collisions");
  const notes = page.locator(".sim-controls p.muted.sim-note");
  await expect(notes.first()).toBeVisible();
  const toggle = page.getByRole("switch", { name: "Explanations" });
  await expect(toggle).toHaveAttribute("aria-checked", "true");
  await toggle.click();
  await expect(toggle).toHaveAttribute("aria-checked", "false");
  await expect(notes.first()).toBeHidden();
  await page.reload();
  await openTool(page, "Collisions");
  await expect(page.getByRole("switch", { name: "Explanations" })).toHaveAttribute("aria-checked", "false");
  await expect(page.locator(".sim-controls p.muted.sim-note").first()).toBeHidden();
});
