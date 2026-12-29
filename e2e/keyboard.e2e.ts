import { Page } from "@playwright/test";
import { expect, switchOnAndOpen as openTool, test } from "./fixtures";

// Using the tools with the keyboard or a screen reader.

const toClass = (page: Page) => page.getByRole("button", { name: "Show to class" });
const teacherMode = (page: Page) => page.locator(".teacher-mode");
/** Whether the keyboard is in teacher mode, rather than on the page under it. */
const inTeacherMode = (page: Page) => page.evaluate(() => !!document.activeElement?.closest(".teacher-mode"));

test("the keyboard stays in teacher mode, and goes back to Show to class", async ({ page }) => {
  await openTool(page, "Circuits");
  await toClass(page).focus();
  await page.keyboard.press("Enter");
  await expect(teacherMode(page)).toBeFocused();
  const stops = new Set<string>();
  for (const key of ["Tab", "Shift+Tab"]) {
    for (let i = 0; i < 70; i++) {
      await page.keyboard.press(key);
      expect(await inTeacherMode(page), `${key}, ${i + 1} times`).toBe(true);
      if (key === "Tab") stops.add(await page.evaluate(() => document.activeElement!.outerHTML.slice(0, 200)));
    }
  }
  expect(stops.size, "it goes round all the controls").toBeGreaterThan(5);
  await expect(teacherMode(page).getByRole("button", { name: "Close teacher mode" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(teacherMode(page)).toHaveCount(0);
  await expect(toClass(page)).toBeFocused();
});

test("← and → step through time in teacher mode after a button is tapped", async ({ page }) => {
  await openTool(page, "Collisions");
  await toClass(page).click();
  await teacherMode(page).getByRole("button", { name: "Run", exact: true }).click();
  await teacherMode(page).getByRole("button", { name: "Pause" }).click();
  const time = teacherMode(page).getByRole("slider", { name: "Time into the run" });
  const at = async () => Number(await time.inputValue());
  const paused = await at();
  await page.keyboard.press("ArrowRight");
  await expect.poll(at).toBeGreaterThan(paused);
  const later = await at();
  await page.keyboard.press("ArrowLeft");
  await expect.poll(at).toBeLessThan(later);
});

test("two rows of the data sheet picked with the keyboard make a cell", async ({ page }) => {
  await openTool(page, "Periodic Table");
  await page.getByRole("tab", { name: "Data sheet" }).click();
  const row = (id: string) => page.locator(`.ds-table tr[data-id='${id}'] button`);
  await row("zn").focus();
  await page.keyboard.press("Enter");
  await expect(row("zn")).toHaveAttribute("aria-pressed", "true");
  await row("cu2").focus();
  await page.keyboard.press("Space");
  await expect(page.locator(".ds-cell")).toContainText("Cathode (reduction)");
});
