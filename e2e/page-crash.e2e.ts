import { Page, expect, test } from "@playwright/test";
import { nav } from "./fixtures";

// A page that breaks says so in its own place, and the rest of the app carries
// on. Playwright's own `test`, not the one in fixtures.ts: these make a page
// break, and React reports that to the console.

declare global {
  interface Window {
    __faultAt?: string;
  }
}

test.beforeEach(async ({ page }) => {
  // The stand-in for a fault: showing a name that starts with __faultAt fails.
  await page.addInitScript(() => {
    const trim = String.prototype.trim;
    String.prototype.trim = function () {
      if (window.__faultAt && this.startsWith(window.__faultAt)) throw new Error("a fault made by this test");
      return trim.call(this);
    };
  });
  await page.goto("/");
  await expect(page.locator(".nav-rail")).toBeVisible();
});

const setFault = (page: Page, name: string) => page.evaluate((n) => (window.__faultAt = n), name);

/** The first name of the first student on the register. */
async function someone(page: Page): Promise<string> {
  await nav(page, "Attendance");
  const name = await page.locator("table.data tbody tr").first().locator("td").first().innerText();
  return name.split(" ")[0];
}

test("a page that breaks says so; the others still open, and Try again brings it back", async ({ page }) => {
  const name = await someone(page);
  await nav(page, "Home");
  await setFault(page, name);
  await nav(page, "Attendance");
  const message = page.getByRole("alert");
  await expect(message).toContainText("This page stopped working: a fault made by this test");

  await nav(page, "Marks");
  await expect(message).toHaveCount(0);
  await expect(page.getByRole("button", { name: "New assessment" })).toBeVisible();

  await nav(page, "Attendance");
  await expect(message).toBeVisible();
  await setFault(page, "");
  await message.getByRole("button", { name: "Try again" }).click();
  await expect(message).toHaveCount(0);
  await expect(page.locator(".att-seg").first()).toBeVisible();
});

test("teaching mode that breaks can be left", async ({ page }) => {
  const name = await someone(page);
  await nav(page, "Lesson");
  await setFault(page, name);
  await page.getByRole("button", { name: "Teaching mode" }).click();
  const message = page.getByRole("alert");
  await expect(message).toContainText("Teaching mode stopped working");
  await setFault(page, "");
  await message.getByRole("button", { name: "Exit teaching mode" }).click();
  await expect(message).toHaveCount(0);
  await expect(page.locator(".nav-rail")).toBeVisible();
  await expect(page.locator(".seat-square.occupied").first()).toBeVisible();
});
