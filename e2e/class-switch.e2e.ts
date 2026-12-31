import { Page } from "@playwright/test";
import { expect, nav, reveal, settingsTab, test } from "./fixtures";

// Changing class: whatever was going on in the one before stays there. Its Undo
// goes, a Randomise under way stops, and the pages start afresh.

const DEMO = "7B-Science";
const OTHER = "8C-Science";

const toast = (page: Page) => page.locator(".toast");
const seats = (page: Page) => page.locator(".seat-square.occupied");
/** The students in Settings → Students, one row each. */
const students = (page: Page) => page.locator("table.data tbody tr");

async function openClass(page: Page, name: string) {
  await page.locator(".top-bar .class-picker-btn").click();
  await page.locator(".top-bar .menu .menu-item", { hasText: name }).click();
  await expect(page.locator(".top-bar .class-picker-name")).toHaveText(name);
}

/** A second class: four students, one double desk with one of them at it. Ends back in the demo class. */
async function addOtherClass(page: Page) {
  await page.locator(".top-bar .class-picker-btn").click();
  await page.locator(".top-bar .menu .menu-item", { hasText: "New class" }).click();
  await page.locator(".modal input").first().fill(OTHER);
  await page.locator(".modal button.primary").click();
  await expect(page.locator(".top-bar .class-picker-name")).toHaveText(OTHER);

  await settingsTab(page, "Students");
  await reveal(page);
  await page.getByRole("button", { name: /Import list/ }).click();
  await page.locator(".modal textarea").fill("Zane Zulu\nYusuf Young\nXola Xaba\nWill White");
  await page.locator(".modal button.primary").click();
  await expect(students(page)).toHaveCount(4);

  await settingsTab(page, "Room layout");
  await page.getByRole("button", { name: "Start with an empty room" }).click();
  await page.getByRole("button", { name: "Double", exact: true }).click();
  await nav(page, "Seats");
  await page.locator(".roster-chips .chip").first().click();
  await page.locator(".seat-square").first().click({ force: true });
  await expect(seats(page)).toHaveCount(1);
  await openClass(page, DEMO);
}

async function removeFirstStudent(page: Page) {
  await students(page).first().getByTitle("Remove student").click();
  await page.locator(".modal").getByRole("button", { name: "Remove" }).click();
  await expect(toast(page)).toContainText("Student removed");
}

test("an Undo goes when another class is opened, so it can't change that one", async ({ page }) => {
  await addOtherClass(page);
  await settingsTab(page, "Students");
  await reveal(page);
  const before = await students(page).count();
  await removeFirstStudent(page);

  await openClass(page, OTHER);
  await expect(toast(page)).toHaveCount(0);
  await page.locator(".settings-for").click();
  await page.keyboard.press("Control+Z");
  await reveal(page);
  await expect(students(page)).toHaveCount(4);

  await openClass(page, DEMO);
  await reveal(page);
  await expect(students(page)).toHaveCount(before - 1);
});

test("a Randomise under way is called off when another class is opened", async ({ page }) => {
  await addOtherClass(page);
  await nav(page, "Seats");
  await page.locator("main button", { hasText: "Randomise" }).click();
  await expect(page.locator(".shuffle-overlay")).toBeVisible();
  await openClass(page, OTHER);

  // Longer than the names flash for: nobody is seated, marked present or locked in, in either class.
  await page.waitForTimeout(1_800);
  await expect(toast(page)).toHaveCount(0);
  for (const name of [OTHER, DEMO]) {
    await openClass(page, name);
    await expect(page.locator("main button", { hasText: "Randomise" })).toBeEnabled();
    if (name === OTHER) await expect(seats(page)).toHaveCount(1);
  }
  await nav(page, "Lesson");
  await expect(page.getByRole("button", { name: "Start lesson" })).toBeVisible();
});

test("the register goes back to today for the next class, and says which day it shows", async ({ page }) => {
  await addOtherClass(page);
  await nav(page, "Attendance");
  const date = page.locator('.view-header input[type="date"]');
  const heading = page.locator("table.data thead th").nth(1);
  const today = await date.inputValue();
  await date.fill("2020-01-06");
  await openClass(page, OTHER);
  await expect(date).toHaveValue(today);
  await expect(heading).toHaveText("Today");
  await expect(page.locator(".att-summary")).toContainText("4 unmarked");
  await date.fill("2020-01-06");
  await expect(heading).toHaveText("6 January 2020");
});

test("Notes shows the next class's notes, not only those of a student chosen in the last", async ({ page }) => {
  await addOtherClass(page);
  await openClass(page, OTHER);
  await nav(page, "Notes");
  await reveal(page);
  await page.getByRole("button", { name: "Quick note" }).first().click();
  await page.locator(".modal textarea").fill("Bring safety goggles on Friday");
  await page.locator(".modal button.primary").click();
  const note = page.locator(".note-card", { hasText: "Bring safety goggles on Friday" });
  await expect(note).toBeVisible();

  await openClass(page, DEMO);
  await reveal(page);
  await page.getByLabel("Whose notes").selectOption({ index: 2 });
  await openClass(page, OTHER);
  await reveal(page);
  await expect(note).toBeVisible();
});

test("students picked for a batch aren't taken to the next class", async ({ page }) => {
  await addOtherClass(page);
  await nav(page, "Lesson");
  await page.getByRole("button", { name: "Batch entry" }).click();
  await page.locator(".batch-panel .bh-btn").first().click();
  await seats(page).nth(3).click({ force: true });
  await expect(page.locator(".batch-panel button.primary", { hasText: "Save (1)" })).toBeVisible();
  await openClass(page, OTHER);
  await expect(seats(page)).toHaveCount(1);
  await expect(page.locator(".batch-panel")).toHaveCount(0);
});

test("a student picked up on the Seats page isn't taken to the next class", async ({ page }) => {
  await addOtherClass(page);
  await nav(page, "Seats");
  const hint = page.locator("main .panel p.muted");
  await seats(page).first().click({ force: true });
  await expect(hint).toContainText("Click a seat to place");
  await openClass(page, OTHER);
  await expect(hint).toContainText("Click a student chip, then a seat");
  await expect(seats(page)).toHaveCount(1);
});

test("removing a student frees their seat, and Undo gives it back", async ({ page }) => {
  await nav(page, "Seats");
  const seated = await seats(page).count();
  const unseated = page.locator("main .panel b").first();
  const before = await unseated.textContent();

  await settingsTab(page, "Students");
  await reveal(page);
  const list = await students(page).count();
  await removeFirstStudent(page);
  await expect(students(page)).toHaveCount(list - 1);
  await nav(page, "Seats");
  await expect(seats(page)).toHaveCount(seated - 1);
  // The empty seat is an ordinary empty seat: tapping it does nothing.
  await page.locator(".seat-square:not(.occupied)").first().click({ force: true });
  await expect(unseated).toHaveText(before!);

  await toast(page).getByRole("button", { name: "Undo" }).click();
  await expect(seats(page)).toHaveCount(seated);
  await expect(unseated).toHaveText(before!);
});
