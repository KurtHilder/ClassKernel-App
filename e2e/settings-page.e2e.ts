import { Page } from "@playwright/test";
import { CATALOGUE, SECTIONS, SettingId, settingIds } from "../src/components/settings/catalogue";
import { classTab, expect, nav, reveal, setting, settingPage, settings, test } from "./fixtures";

// The Settings page: a list of sections with a search box above it, and each
// setting in a row, in view within two clicks on a small laptop.

const title = (page: Page) => page.locator(".top-bar-title");
const heading = (page: Page, name: string) => page.getByRole("heading", { name, exact: true });
const search = (page: Page) => page.getByRole("searchbox", { name: "Find a setting" });
const toast = (page: Page) => page.locator(".toast");
const row = (page: Page, id: SettingId) => page.locator(`#set-${id}`);

/** The notice at the top of every page is only in the demo, not in the installed app. */
const hideDemoNotice = (page: Page) => page.addStyleTag({ content: ".demo-banner { display: none }" });
const idsIn = (section: (typeof SECTIONS)[number]["id"]) => settingIds().filter((id) => CATALOGUE[id].in === section);
/** The rows that are on the page, and those of them that are in view from top to bottom. */
const rowsNow = (page: Page) =>
  page.locator(".settings-rows").evaluate((area) => {
    const view = area.getBoundingClientRect();
    const rows = [...area.querySelectorAll(".set-row")].map((e) => ({ id: e.id.replace("set-", ""), box: e.getBoundingClientRect() }));
    const inView = rows.filter(({ box }) => box.height > 0 && box.top >= view.top && box.bottom <= Math.min(view.bottom, innerHeight) && box.right <= innerWidth);
    return { all: rows.map((r) => r.id), inView: inView.map((r) => r.id) };
  });

for (const size of [
  { width: 1280, height: 640 },
  { width: 1366, height: 768 },
])
  test(`every setting is in view within two clicks, without scrolling, at ${size.width} × ${size.height}`, async ({ page }) => {
    await page.setViewportSize(size);
    await hideDemoNotice(page);
    for (const { id, name } of SECTIONS) {
      await nav(page, "Home");
      await settings(page, name);
      await expect(heading(page, name)).toBeVisible();
      expect(await rowsNow(page), name).toEqual({ all: idsIn(id), inView: idsIn(id) });
    }
  });

test("what's too big for a row is a page of its own, one more click away, and leads back to its row", async ({ page }) => {
  for (const { id, name } of SECTIONS) {
    for (const own of idsIn(id)) {
      await settings(page, name);
      const open = row(page, own).getByRole("button", { name: /^(Edit|Open)/ });
      if ((await open.count()) === 0) continue;
      await open.click();
      await expect(title(page)).toHaveText(`Settings›${CATALOGUE[own].name}`);
      await page.getByRole("button", { name: "Back to Settings" }).click();
      await expect(heading(page, name)).toBeVisible();
      await expect(open).toBeFocused();

      // So does Settings itself, and its key.
      await open.click();
      if (name === "Marks") await nav(page, "Settings");
      else await page.keyboard.press("Alt+9");
      await expect(title(page)).toHaveText("Settings");
      await expect(heading(page, name)).toBeVisible();
    }
  }
});

test("it opens where it was left, ready to type in the search box", async ({ page }) => {
  await nav(page, "Settings");
  await expect(heading(page, "Screen")).toBeVisible();
  await expect(search(page)).toBeFocused();

  await settings(page, "Marks");
  await search(page).fill("dark");
  await nav(page, "Home");
  await nav(page, "Settings");
  await expect(heading(page, "Marks")).toBeVisible();
  await expect(search(page)).toHaveValue("");
  await expect(search(page)).toBeFocused();
});

test("the search box finds a setting, which is changed on the spot", async ({ page }) => {
  await nav(page, "Settings");
  await page.keyboard.type("dark");
  expect((await rowsNow(page)).all).toEqual(["look"]);
  await page.getByLabel("Light or dark", { exact: true }).selectOption("Dark");
  expect(await page.evaluate(() => document.documentElement.dataset.theme)).toBe("dark");

  // Enter goes to the first one's control.
  await search(page).fill("PIN");
  await search(page).press("Enter");
  await expect(row(page, "pin").getByRole("button", { name: "Set PIN" })).toBeFocused();

  // One with a page of its own: back is to its section.
  await search(page).fill("topics");
  await setting(page, "Topics").getByRole("button", { name: "Edit" }).click();
  await expect(title(page)).toHaveText("Settings›Topics");
  await page.getByRole("button", { name: "Back to Settings" }).click();
  await expect(heading(page, "Marks")).toBeVisible();

  await search(page).fill("xyzzy");
  await expect(page.getByRole("status").filter({ hasText: "Nothing matches “xyzzy”." })).toBeVisible();
  await search(page).press("Escape");
  await expect(search(page)).toHaveValue("");
  await expect(heading(page, "Marks")).toBeVisible();
});

test("the search box finds what's on other pages too, and opens it", async ({ page }) => {
  const open = async (typed: string, name: string) => {
    await nav(page, "Settings");
    await search(page).fill(typed);
    await expect(heading(page, "On other pages")).toBeVisible();
    await setting(page, name).getByRole("button", { name: "Open" }).click();
  };
  const tab = page.getByRole("tablist", { name: "Class" }).getByRole("tab", { selected: true });
  for (const [typed, name, opens] of [
    ["add a student", "Students", "Students"],
    ["desks", "Room layout", "Room"],
    ["seating rules", "Seating rules", "Seating rules"],
    ["rename class", "Class details", "Details"],
  ]) {
    await open(typed, name);
    await expect(tab).toHaveText(opens);
  }
  await open("periods", "Your timetable");
  await expect(title(page)).toHaveText("Timetable");
  await open("import", "Import class lists");
  await expect(title(page)).toContainText("Import");
  await page.getByRole("button", { name: "Back to Settings" }).click();
  await open("keyboard", "Keyboard shortcuts");
  await expect(page.getByRole("dialog", { name: "Keyboard shortcuts" })).toBeVisible();
  await page.keyboard.press("Escape");
  await open("timer", "Tools");
  await expect(page.getByRole("dialog", { name: "Tools" })).toBeVisible();
});

test("the sections and the search box hold still while the rows scroll", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 560 });
  await settings(page, "Notes");
  const side = page.locator(".settings-side");
  const before = await side.boundingBox();
  const rows = page.locator(".settings-rows");
  await rows.hover({ position: { x: 20, y: 200 } });
  await page.mouse.wheel(0, 1000);
  await expect.poll(() => rows.evaluate((e) => e.scrollTop)).toBeGreaterThan(0);
  await expect(page.getByRole("textbox", { name: "New section" })).toBeInViewport({ ratio: 1 });
  expect(await side.boundingBox()).toEqual(before);
  // Another section starts at its top.
  await settings(page, "Screen");
  await expect.poll(() => rows.evaluate((e) => e.scrollTop)).toBe(0);
});

test("with the largest text on a small laptop, every setting can still be reached and pressed", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 640 });
  await settings(page, "Screen");
  await page.getByLabel("Text size", { exact: true }).selectOption("175 %");
  expect(await page.evaluate(() => document.documentElement.style.zoom)).toBe("1.75");
  for (const { name } of SECTIONS) {
    await settings(page, name);
    // Each control, once it's scrolled to: is it within the window, and not under anything?
    const outOfReach = await page.locator(".settings-rows").evaluate((area) =>
      [...area.querySelectorAll<HTMLElement>(".set-row :is(button, input, select):enabled")]
        .filter((e) => {
          e.scrollIntoView({ block: "center" });
          const box = e.getBoundingClientRect();
          const top = document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2);
          return box.left < 0 || box.right > innerWidth || !top || !(e.contains(top) || top.contains(e));
        })
        .map((e) => e.closest(".set-row")!.id),
    );
    expect(outOfReach, name).toEqual([]);
  }
  for (const [section, name] of [
    ["Lesson", "Behaviour buttons"],
    ["Marks", "Topics"],
    ["Marks", "Cognitive levels"],
    ["Data", "Export to Excel"],
    ["Timetable", "Terms and days off"],
  ] as const) {
    await settingPage(page, section, name);
    await page.locator("main :is(button, input, select):enabled").last().scrollIntoViewIfNeeded();
    await expect(page.locator("main :is(button, input, select):enabled").last()).toBeInViewport({ ratio: 1 });
    await page.getByRole("button", { name: "Back to Settings" }).click();
  }
});

test("what's set under Screen stays on this computer, also with another data folder", async ({ page }) => {
  await settings(page, "Screen");
  await page.getByLabel("Text size", { exact: true }).selectOption("125 %");
  await page.getByLabel("Names on seats", { exact: true }).selectOption("First name only");
  await settings(page, "Marks");
  await page.getByLabel("Enter moves", { exact: true }).selectOption("Down (next student)");

  // The demo starts again with a new folder.
  await page.reload();
  await settings(page, "Marks");
  await expect(page.getByLabel("Enter moves", { exact: true })).toHaveValue("across");
  await settings(page, "Screen");
  await expect(page.getByLabel("Text size", { exact: true })).toHaveValue("1.25");
  await expect(page.getByLabel("Names on seats", { exact: true })).toHaveValue("first");
  expect(await page.evaluate(() => document.documentElement.style.zoom)).toBe("1.25");
});

test("what privacy mode hides is always shown without it, and says so", async ({ page }) => {
  await settings(page, "Screen");
  const hidden = ["Points on seats", "Flags in pop-ups", "Notes in pop-ups"].map((name) => page.getByRole("checkbox", { name, exact: true }));
  const privacy = page.getByRole("checkbox", { name: "Privacy mode", exact: true });
  await hidden[1].check();
  await privacy.uncheck();
  for (const one of hidden) {
    await expect(one).toBeChecked();
    await expect(one).toBeDisabled();
  }
  await expect(page.getByText("Always shown while privacy mode is off.")).toHaveCount(3);

  // With it on again, each is as it was set.
  await privacy.check();
  await expect(hidden[0]).not.toBeChecked();
  await expect(hidden[1]).toBeChecked();
  await expect(hidden[1]).toBeEnabled();
});

test("a box saves when it's left, and its name goes on the report", async ({ page }) => {
  await settings(page, "Marks");
  const school = page.getByLabel("School on reports", { exact: true });
  await expect(school).toHaveAttribute("placeholder", "e.g. Example College");
  await school.fill("  Hilltop High ");
  await settings(page, "Notes");
  await expect(toast(page)).toHaveText("Saved");
  await settings(page, "Marks");
  await expect(school).toHaveValue("Hilltop High");
});

test("the sections of a note are put in order from the keyboard, and one is added", async ({ page }) => {
  await settings(page, "Notes");
  const names = () => page.locator(".set-list li input[aria-label^='Section ']").evaluateAll((all) => all.map((e) => (e as HTMLInputElement).value));
  const before = await names();
  const handle = page.getByRole("button", { name: `Move ${before[0]}:` });
  await handle.focus();
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("ArrowDown");
  expect(await names()).toEqual([before[1], before[2], before[0], ...before.slice(3)]);
  await expect(handle).toBeFocused();

  await page.getByRole("textbox", { name: "New section" }).fill("Practical work");
  await page.keyboard.press("Enter");
  await nav(page, "Notes");
  await reveal(page);
  await page.getByRole("button", { name: "Quick note" }).click();
  await expect(page.locator(".modal.note-modal").getByRole("button", { name: "Practical work" })).toBeVisible();
});

test("the reseat PIN is set, and then needed to change or remove it", async ({ page }) => {
  const answer = async (pin: string) => {
    await page.locator(".modal input").fill(pin);
    await page.locator(".modal button.primary").click();
  };
  await settings(page, "Lesson");
  const pin = setting(page, "Reseat PIN");
  await pin.getByRole("button", { name: "Set PIN" }).click();
  await answer("2468");
  await answer("2468");
  await expect(toast(page)).toHaveText("Reseat PIN saved");
  await expect(pin).toContainText("Set. It's needed to shuffle the seats again in a lesson.");

  await pin.getByRole("button", { name: "Remove" }).click();
  await answer("1357");
  await expect(toast(page)).toHaveText("Incorrect PIN — nothing changed");
  await pin.getByRole("button", { name: "Remove" }).click();
  await answer("2468");
  await expect(toast(page)).toContainText("Reseat PIN removed");
  await expect(pin.getByRole("button", { name: "Set PIN" })).toBeVisible();
});

test("the Students page leads to the setting for flags in pop-ups, which lights up", async ({ page }) => {
  await classTab(page, "Students");
  await reveal(page);
  await page.getByRole("button", { name: "About flags" }).click();
  await page.getByRole("button", { name: "Settings › Screen" }).click();
  await expect(row(page, "popFlags")).toHaveClass(/\blit\b/);
  await expect(row(page, "popFlags")).toBeInViewport({ ratio: 1 });
  await expect(page.getByRole("checkbox", { name: "Flags in pop-ups" })).toBeFocused();
});

test("Export saves a spreadsheet of the classes and sheets that are ticked", async ({ page }) => {
  await settingPage(page, "Data", "Export to Excel");
  const download = page.waitForEvent("download");
  await page.locator("main button.primary", { hasText: "Export" }).click();
  expect((await download).suggestedFilename()).toMatch(/\.xlsx$/);

  await page.getByRole("button", { name: "7B-Science", pressed: true }).click();
  await expect(page.locator("main button.primary", { hasText: "Export" })).toBeDisabled();
});
