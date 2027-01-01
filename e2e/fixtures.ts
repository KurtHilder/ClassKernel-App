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

/** Open a section of Settings. */
export async function settings(page: Page, section: "Screen" | "Lesson" | "Marks" | "Notes" | "Data" | "Timetable") {
  await nav(page, "Settings");
  await page.getByRole("navigation", { name: "Settings" }).getByRole("button", { name: section }).click();
}

/** A setting's row, by its name. */
export const setting = (page: Page, name: string) => page.locator(".set-row").filter({ has: page.getByRole("heading", { name, exact: true }) });

/** Open the page that a setting has of its own, such as Marks › Topics. */
export async function settingPage(page: Page, section: Parameters<typeof settings>[1], name: string) {
  await settings(page, section);
  await setting(page, name).getByRole("button", { name: /^(Edit|Open)/ }).click();
  await expect(page.locator(".top-bar-title")).toHaveText(`Settings›${name}`);
}

/** Open a tab of the Class page. */
export async function classTab(page: Page, label: "Students" | "Room" | "Seating rules" | "Details") {
  await nav(page, "Class");
  await page.getByRole("tablist", { name: "Class" }).getByRole("tab", { name: label }).click();
}

/** Change to another class, on the page that's open. */
export async function openClass(page: Page, name: string) {
  await page.locator(".top-bar .class-picker-btn").click();
  await page.locator(".top-bar .menu .menu-item", { hasText: name }).click();
  await expect(page.locator(".top-bar .class-picker-name")).toHaveText(name);
}

/** Make another class, which is then open, with a list of students ("Zane Zulu"). `more`: its grade, subject and room. Ends on its Students. */
export async function addClass(page: Page, name: string, students: string[], more: string[] = []) {
  await page.locator(".top-bar .class-picker-btn").click();
  await page.locator(".top-bar .menu .menu-item", { hasText: "New class" }).click();
  for (const [i, text] of [name, ...more].entries()) await page.locator(".modal input").nth(i).fill(text);
  await page.locator(".modal button.primary").click();
  await expect(page.locator(".top-bar .class-picker-name")).toHaveText(name);

  await classTab(page, "Students");
  await reveal(page);
  await page.getByRole("button", { name: "Import…" }).click();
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

/** The list of every tool, once Tools is pressed. */
export const toolsList = (page: Page) => page.getByRole("dialog", { name: "Tools" });

/** Open a tool from the open Tools list, by its exact name: "Clock" must not also match "Stopwatch"'s text. */
export async function pickTool(page: Page, name: string) {
  await toolsList(page).locator(".tool-open").filter({ has: page.getByText(name, { exact: true }) }).click();
  await expect(page.locator(".top-bar-title")).toHaveText(name);
}

/** Open a tool, by its exact name. */
export async function openTool(page: Page, name: string) {
  await nav(page, "Tools");
  await pickTool(page, name);
}

/** Pin tools, so that they stay on Home: these, by their exact names, or every one. Ends on the page that was open. */
export async function pinTools(page: Page, names?: string[]) {
  await nav(page, "Tools");
  const list = toolsList(page);
  const pins = names?.map((name) => list.getByRole("button", { name: `Keep ${name} on Home`, exact: true })) ?? (await list.locator(".pin-btn").all());
  for (const pin of pins) await pin.click();
  await list.getByRole("button", { name: "Close", exact: true }).click();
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
