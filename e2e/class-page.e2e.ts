import { Page } from "@playwright/test";
import { classTab, expect, nav, test } from "./fixtures";

// The Class page: everything about one class under four tabs, one tap from
// any page. Students and Seating rules are covered until the teacher says so.

const CLASS = "7B-Science";

const show = (page: Page) => page.getByRole("button", { name: "Show student details" });
const title = (page: Page) => page.locator(".top-bar-title");
const toast = (page: Page) => page.locator(".toast");
const tab = (page: Page, name: string) => page.getByRole("tablist", { name: "Class" }).getByRole("tab", { name });

test("it opens on Students, covered; one tap uncovers Seating rules too, until Class is left", async ({ page }) => {
  await nav(page, "Class");
  await expect(title(page)).toHaveText(`Class·${CLASS}`);
  await expect(tab(page, "Students")).toHaveAttribute("aria-selected", "true");
  await expect(show(page)).toBeVisible();
  await expect(page.locator("main")).not.toContainText("Adam no.");
  await expect(page.locator('main input[value="Amelia"]')).toHaveCount(0);

  // So is Seating rules: who sits apart isn't for the class to see.
  await tab(page, "Seating rules").click();
  await expect(show(page)).toBeVisible();
  await expect(page.locator("main")).not.toContainText("Amelia");

  await show(page).click();
  await expect(page.getByRole("button", { name: "Amelia Adams" })).toBeVisible();
  for (const other of ["Room", "Details", "Students"]) await tab(page, other).click();
  await expect(show(page)).toHaveCount(0);
  await expect(page.locator('main input[value="Amelia"]')).toBeVisible();

  await nav(page, "Seats");
  for (const covered of ["Students", "Seating rules"] as const) {
    await classTab(page, covered);
    await expect(show(page)).toBeVisible();
  }
});

test("a seating rule is added, taken away, and brought back with Undo", async ({ page }) => {
  await classTab(page, "Seating rules");
  await show(page).click();
  const rules = page.locator(".rule-chip");
  const add = async (first: string, second: string, how: string) => {
    await page.getByLabel("First student").selectOption({ label: first });
    await page.getByLabel("Second student").selectOption({ label: second });
    await page.getByRole("button", { name: how }).click();
  };
  await add("Amelia Adams", "Ben Hughes", "Keep apart");
  await add("Chloe Owen", "Ella Evans", "Keep together");
  await expect(rules).toHaveText(["Amelia Adams apart from Ben Hughes", "Chloe Owen with Ella Evans"]);
  // The same student twice is no rule.
  await add("Amelia Adams", "Amelia Adams", "Keep apart");
  await expect(toast(page)).toHaveText("Choose two different students first");
  await expect(rules).toHaveCount(2);

  await page.getByRole("button", { name: "Remove: Amelia Adams apart from Ben Hughes" }).click();
  await expect(rules).toHaveText(["Chloe Owen with Ella Evans"]);
  await toast(page).getByRole("button", { name: "Undo" }).click();
  await expect(rules).toHaveText(["Amelia Adams apart from Ben Hughes", "Chloe Owen with Ella Evans"]);

  const front = page.getByRole("button", { name: "Grace Smith" });
  await front.click();
  await expect(front).toHaveAttribute("aria-pressed", "true");
  await front.click();
  await expect(front).toHaveAttribute("aria-pressed", "false");
});

test("Details saves each box as it's left, and a class is archived and brought back there", async ({ page }) => {
  await classTab(page, "Details");
  await expect(page.getByRole("button", { name: /^Save/ })).toHaveCount(0);
  await page.getByLabel("Room", { exact: true }).fill("Lab 9");
  await page.getByLabel("Subject", { exact: true }).click();
  await expect(toast(page)).toHaveText("Saved");
  await expect(page.locator(".top-bar .class-picker")).toContainText("Lab 9");

  // The notes show beside the box while they're typed.
  await page.getByLabel("Notes", { exact: true }).fill("# Trip\n\n- Bring a hat");
  await expect(page.locator(".class-notes-shown h1")).toHaveText("Trip");
  await expect(page.locator(".class-notes-shown li")).toHaveText("Bring a hat");
  await tab(page, "Students").click();
  await tab(page, "Details").click();
  await expect(page.getByLabel("Notes", { exact: true })).toHaveValue("# Trip\n\n- Bring a hat");

  await page.getByRole("button", { name: "Archive" }).click();
  await nav(page, "Home");
  await expect(page.locator(".class-card")).toHaveCount(0);
  await page.locator(".class-picker-btn").click();
  await page.getByRole("button", { name: "Archived (1)" }).click();
  await page.getByRole("menuitemradio", { name: CLASS }).click();
  await classTab(page, "Details");
  await page.getByRole("button", { name: "Restore" }).click();
  await nav(page, "Home");
  await expect(page.locator(".class-card")).toHaveCount(1);
});

test("the room under its tab: no way back from there, but one to Seats when it was opened from Seats", async ({ page }) => {
  await classTab(page, "Room");
  await expect(page.locator(".room-page")).toBeVisible();
  const ways = [page.getByRole("button", { name: "Done" }), page.getByRole("button", { name: "Back to Seats" })];
  for (const way of ways) await expect(way).toHaveCount(0);
  for (const way of ways) {
    await nav(page, "Seats");
    await page.getByRole("button", { name: "Edit room" }).click();
    await expect(title(page)).toHaveText(`Class·${CLASS}`);
    await expect(tab(page, "Room")).toHaveAttribute("aria-selected", "true");
    await way.click();
    await expect(title(page)).toHaveText("Seats");
  }
  // Back on the Class page by the tab, the way to Seats is gone.
  await page.getByRole("button", { name: "Edit room" }).click();
  await tab(page, "Students").click();
  await tab(page, "Room").click();
  for (const way of ways) await expect(way).toHaveCount(0);
});

for (const [width, height] of [[1280, 640], [1366, 690]])
  test(`on a small laptop (${width} × ${height}) every place on the left is in view, and the tabs stay at the top`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    const places = page.locator(".nav-rail .nav-item");
    await expect(places).toHaveCount(11);
    for (const place of await places.all()) await expect(place).toBeInViewport({ ratio: 1 });
    expect(await page.locator(".nav-scroll").evaluate((e) => e.scrollHeight - e.clientHeight)).toBe(0);

    await classTab(page, "Students");
    await show(page).click();
    await page.locator("main").hover();
    await page.mouse.wheel(0, 500);
    await expect.poll(() => page.locator("main").evaluate((e) => e.scrollTop)).toBeGreaterThan(200);
    for (const name of ["Students", "Room", "Seating rules", "Details"]) await expect(tab(page, name)).toBeInViewport({ ratio: 1 });
  });
