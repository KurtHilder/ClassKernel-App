import { Page, expect, test as base } from "@playwright/test";

/**
 * Every test opens the app fresh (a new demo class) and fails if anything
 * reaches the browser console as an error, even when its own checks pass.
 */
export const test = base.extend({
  page: async ({ page }, use) => {
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("console", (m) => {
      if (m.type() === "error") errors.push(m.text());
    });
    await page.goto("/");
    await expect(page.locator(".nav-rail")).toBeVisible();
    await use(page);
    expect(errors, "errors in the browser console").toEqual([]);
  },
});

export { expect };

/** Go to a place in the navigation rail by its label. */
export async function nav(page: Page, label: string) {
  await page.locator(".nav-rail .nav-item", { hasText: label }).click();
}

/**
 * Lift the privacy cover (on by default) if the page puts one up. Tools load
 * lazily, so give it a moment to appear before deciding there isn't one.
 */
export async function reveal(page: Page) {
  const show = page.locator(".privacy-gate-btn").first();
  try {
    await show.waitFor({ state: "visible", timeout: 2_000 });
  } catch {
    return;
  }
  await show.click();
  await expect(show).toHaveCount(0);
}

/** Open a Settings tab by its label. */
export async function settingsTab(page: Page, label: string) {
  await nav(page, "Settings");
  await page.locator(".md-tabs .md-tab", { hasText: label }).click();
}

/** Change to another class, on the page that's open. */
export async function openClass(page: Page, name: string) {
  await page.locator(".top-bar .class-picker-btn").click();
  await page.locator(".top-bar .menu .menu-item", { hasText: name }).click();
  await expect(page.locator(".top-bar .class-picker-name")).toHaveText(name);
}

/** Make another class, which is then open, with a list of students ("Zane Zulu"). `more`: its grade, subject and room. Ends on its Students page. */
export async function addClass(page: Page, name: string, students: string[], more: string[] = []) {
  await page.locator(".top-bar .class-picker-btn").click();
  await page.locator(".top-bar .menu .menu-item", { hasText: "New class" }).click();
  for (const [i, text] of [name, ...more].entries()) await page.locator(".modal input").nth(i).fill(text);
  await page.locator(".modal button.primary").click();
  await expect(page.locator(".top-bar .class-picker-name")).toHaveText(name);

  await settingsTab(page, "Students");
  await reveal(page);
  await page.getByRole("button", { name: "Import students…" }).click();
  // (Surname first, with a comma: then there's no question about which is which.)
  await page.locator("#import-text").fill(students.map((s) => s.replace(/^(\S+) (.+)$/, "$2, $1")).join("\n"));
  await page.getByRole("button", { name: "Read the list" }).click();
  await page.locator(".import-foot .primary").click();
  await reveal(page);
  await expect(page.locator("table.data tbody tr")).toHaveCount(students.length);
}

/** While a test is being marked per question: take out every question but the first. Its one-mark list opens. */
export async function cutToOneQuestion(page: Page) {
  await page.getByRole("button", { name: "Edit questions" }).click();
  const questions = page.locator("table.data tbody tr");
  for (let n = await questions.count(); n > 1; n--) {
    await questions.last().getByTitle("Remove question").click();
    await page.locator(".modal").getByRole("button", { name: "Remove" }).click();
    await expect(questions).toHaveCount(n - 1);
  }
  await page.getByRole("button", { name: "Start marking" }).click();
  await expect(page.locator(".mark-input").first()).toBeVisible();
}

/** Switch tools on in Settings → Tools, by their ids in src/plugins/registry.ts. */
export async function enableTools(page: Page, ids: string[]) {
  await settingsTab(page, "Tools");
  for (const id of ids) await page.locator(`#plugin-${id}`).check();
}

/**
 * Open a tool from its card on Home, by its exact name: "Clock" must not also
 * match "Stopwatch"'s text, or another tool's line.
 */
export async function openTool(page: Page, name: string) {
  await nav(page, "Home");
  await page.locator(".tool-card").filter({ has: page.getByText(name, { exact: true }) }).click();
  await expect(page.locator(".top-bar-title")).toHaveText(name);
}

/** Switch a tool on by its exact name, if it isn't yet, and open it. */
export async function switchOnAndOpen(page: Page, name: string) {
  await settingsTab(page, "Tools");
  await page.locator(".plugin-row").filter({ has: page.getByText(name, { exact: true }) }).locator("input.switch").check();
  await openTool(page, name);
}

/** Every tool, in catalogue order. */
export const ALL_TOOLS = [
  "class-dashboards",
  "parent-reports",
  "test-timer",
  "clock",
  "stopwatch",
  "noise-meter",
  "graph-paper",
  "practical-graph",
  "motion-graph",
  "free-body-diagrams",
  "energy-profiles",
  "question-variants",
  "slope-simulator",
  "collisions",
  "trampoline",
  "energy-track",
  "generator",
  "dc-motor",
  "induction",
  "circuit-builder",
  "photoelectric",
  "fields",
  "refraction",
  "wave-machine",
  "chemistry-reference",
  "reaction-rates",
  "chemical-equilibrium",
  "titration",
  "galvanic-cell",
  "electrolytic-cell",
  "particle-model",
  "limiting-reactants",
  "gas-laws",
  "molecular-shape",
  "tilt-meter",
  "motion-sensor",
  "magnetic-compass",
  "pitch-meter",
];

/** The new simulations and sensors that ClassKernel Science keeps behind its password: in the app, not on this repository's tools website. */
export const FULL_TOOLBOX = [
  "free-body-diagrams",
  "energy-profiles",
  "question-variants",
  "energy-track",
  "dc-motor",
  "fields",
  "refraction",
  "wave-machine",
  "chemical-equilibrium",
  "particle-model",
  "limiting-reactants",
  "gas-laws",
  "molecular-shape",
  "tilt-meter",
  "motion-sensor",
  "magnetic-compass",
  "pitch-meter",
];
