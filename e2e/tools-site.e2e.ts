import { Page, expect, test as base } from "@playwright/test";
import { ALL_TOOLS, FULL_TOOLBOX } from "./fixtures";

// The tools website (`npm run build:tools`): the tools on their own, grouped
// on the front page, each at an address of its own, with nothing from the
// class pages around them, in St Benedict's navy and gold.

const SITE = "http://localhost:4174/";
/** The tools that need a class's records stay in the desktop app, as do those that ClassKernel Science locks. */
const WEB_TOOLS = ALL_TOOLS.filter((id) => id !== "class-dashboards" && id !== "parent-reports" && !FULL_TOOLBOX.includes(id));

/** Fails a test if anything reaches the browser console as an error. */
const test = base.extend({
  page: async ({ page }, use) => {
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("console", (m) => {
      if (m.type() === "error") errors.push(m.text());
    });
    await use(page);
    expect(errors, "errors in the browser console").toEqual([]);
  },
});

const title = (page: Page) => page.locator(".top-bar-title");
const hash = (page: Page) => page.evaluate(() => location.hash);
const tools = (page: Page) => page.locator(".site-tool");

test("lists the tools that need no class data and aren't locked on ClassKernel Science, and nothing of the class pages", async ({ page }) => {
  await page.goto(SITE);
  await expect(tools(page)).toHaveCount(WEB_TOOLS.length);
  await expect(tools(page).filter({ hasText: "dashboards" })).toHaveCount(0);
  await expect(tools(page).filter({ hasText: "Parent reports" })).toHaveCount(0);
  await expect(page.locator(".nav-rail")).toHaveCount(0);
  await expect(page.locator(".demo-banner")).toHaveCount(0);
  await expect(page).toHaveTitle("ClassKernel tools");
});

test("the front page groups the tools: Classroom, Assessment Tools, Physics, Chemistry", async ({ page }) => {
  await page.goto(SITE);
  await expect(page.getByRole("heading", { level: 2 })).toHaveText(["Classroom", "Assessment Tools", "Physics", "Chemistry"]);
  const group = (name: string) => page.getByRole("region", { name }).locator(".site-tool-name");
  await expect(group("Classroom")).toHaveText(["Test Timer", "Clock", "Stopwatch", "Noise Meter"]);
  await expect(group("Assessment Tools")).toHaveText(["Graph Paper", "Plot Data", "Kinematic Graphs"]);
  await expect(group("Physics")).toContainText(["Inclined Plane", "Collisions", "AC Generator", "Circuits"]);
  await expect(group("Chemistry")).toContainText(["Periodic Table", "Collision Theory", "pH Curves", "Galvanic Cells"]);
  // Every tool is in view at once on a classroom screen.
  for (const row of await tools(page).all()) await expect(row).toBeInViewport();
});

test("the site is in St Benedict's navy and gold, whatever this browser chose for the app", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("classkernel.palette", "green"));
  await page.goto(SITE);
  expect(await page.evaluate(() => document.documentElement.dataset.palette)).toBe("navy");
  await expect(page.locator(".site-bar")).toHaveCSS("background-color", "rgb(50, 50, 118)");
  await expect(page.locator(".site-bar")).toHaveCSS("border-bottom-color", "rgb(209, 173, 83)");
  // The app's own choice is left as it was.
  expect(await page.evaluate(() => localStorage.getItem("classkernel.palette"))).toBe("green");
});

test("every tool opens at its own address, under its group's name, and Back returns to it", async ({ page }) => {
  await page.goto(SITE);
  const ids = await tools(page).evaluateAll((rows) => rows.map((r) => r.getAttribute("data-tool")));
  expect([...ids].sort()).toEqual([...WEB_TOOLS].sort());
  for (const id of ids) {
    const row = page.locator(`.site-tool[data-tool="${id}"]`);
    const name = await row.locator(".site-tool-name").innerText();
    const group = await row.locator("xpath=ancestor::section").locator("h2").innerText();
    await row.click();
    await expect(title(page)).toHaveText(name);
    await expect(page.locator(".site-overline")).toHaveText(group, { ignoreCase: true });
    expect(await hash(page)).toBe(`#/${id}`);
    await expect(page.locator(".plugin-loading")).toHaveCount(0);
    await expect(page.getByText("stopped working")).toHaveCount(0);
    await page.getByRole("button", { name: "Back to all tools" }).click();
    await expect(tools(page)).toHaveCount(WEB_TOOLS.length);
    expect(await hash(page)).toBe("");
    // Back on the front page beside the tool just closed.
    await expect(row).toBeFocused();
  }
});

test("finds a tool by its topic: Enter opens the only match, Escape shows them all again", async ({ page }) => {
  await page.goto(SITE);
  const search = page.getByRole("searchbox", { name: "Find a tool" });
  await expect(search).toBeVisible();
  await page.keyboard.press("/");
  await expect(search).toBeFocused();
  await search.fill("Nernst");
  await expect(tools(page)).toHaveCount(1);
  await expect(tools(page)).toHaveText(/Galvanic Cells/);
  await expect(page.getByRole("heading", { level: 2 })).toHaveText(["Chemistry"]);
  await search.press("Escape");
  await expect(tools(page)).toHaveCount(WEB_TOOLS.length);
  await search.fill("momentum");
  await expect(tools(page).filter({ hasText: "Collisions" })).toHaveCount(1);
  await search.fill("no such topic");
  await expect(tools(page)).toHaveCount(0);
  await expect(page.getByText("No tool matches")).toBeVisible();
  await page.getByRole("button", { name: "show all the tools" }).click();
  await expect(tools(page)).toHaveCount(WEB_TOOLS.length);
  await search.fill("pH");
  await search.fill("titration");
  await search.press("Enter");
  await expect(title(page)).toHaveText("pH Curves");
  expect(await hash(page)).toBe("#/titration");
});

test("a tool's address opens it directly, and Back and Forward move between the list and the tool", async ({ page }) => {
  await page.goto(`${SITE}#/galvanic-cell`);
  await expect(title(page)).toHaveText("Galvanic Cells");
  await expect(page).toHaveTitle("Galvanic Cells — ClassKernel tools");
  await page.getByRole("button", { name: "Back to all tools" }).click();
  await expect(title(page)).toHaveText("ClassKernel tools");
  await page.goBack();
  await expect(title(page)).toHaveText("Galvanic Cells");
  await page.goForward();
  await expect(title(page)).toHaveText("ClassKernel tools");
});

test("arriving by a tool's address adds nothing to the history: Back leaves the site", async ({ page }) => {
  await page.goto("about:blank");
  await page.goto(`${SITE}#/clock`);
  await expect(title(page)).toHaveText("Clock");
  await page.goBack();
  expect(page.url()).toBe("about:blank");
});

test("an address that names no tool, or a desktop-only or locked one, shows the list", async ({ page }) => {
  await page.goto(`${SITE}#/class-dashboards`);
  await expect(tools(page)).toHaveCount(WEB_TOOLS.length);
  await page.goto(`${SITE}#/gas-laws`);
  await expect(tools(page)).toHaveCount(WEB_TOOLS.length);
  await page.goto(`${SITE}#/no-such-tool`);
  await expect(tools(page)).toHaveCount(WEB_TOOLS.length);
});

test("the test timer's presets are remembered by the browser", async ({ page }) => {
  await page.goto(`${SITE}#/test-timer`);
  await page.getByRole("button", { name: "Save current settings" }).click();
  await page.locator(".modal input").fill("Physics P1");
  await page.locator(".modal button.primary").click();
  await expect(page.locator("main select option", { hasText: "Physics P1" })).toHaveCount(1);
  await page.reload();
  await expect(title(page)).toHaveText("Test Timer");
  await expect(page.locator("main select option", { hasText: "Physics P1" })).toHaveCount(1);
});

test("a running timer follows to the list as a pop-up that opens the timer again", async ({ page }) => {
  await page.goto(`${SITE}#/test-timer`);
  await page.locator("main button.primary", { hasText: "Start" }).click();
  await page.getByRole("button", { name: "Back to all tools" }).click();
  await expect(page.locator(".timer-mini")).toBeVisible();
  await page.locator(".timer-mini").getByRole("button", { name: "Open the test timer" }).click();
  await expect(title(page)).toHaveText("Test Timer");
  expect(await hash(page)).toBe("#/test-timer");
});
