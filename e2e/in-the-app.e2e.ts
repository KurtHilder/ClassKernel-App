import { Page } from "@playwright/test";
import { enableTools, expect, nav, openTool, switchOnAndOpen, test } from "./fixtures";

// What the desktop app asks of a tool that the website doesn't: open tools stay
// open behind the classroom and each other, so one that is hidden must stand
// still, and Space must run the one in front, in teacher mode as well.

/** Its Drop tab, and the keyboard off the tab's own button. */
async function dropTab(page: Page) {
  const tab = page.getByRole("button", { name: "Drop", exact: true });
  await tab.click();
  await tab.blur();
}

/** The simulations with something to run: each one's name, and what to do first for it to have a run button. */
const RUNS: Array<{ name: string; ready?: (page: Page) => Promise<void> }> = [
  { name: "Collisions" },
  { name: "Trampoline" },
  { name: "Energy on a Track" },
  { name: "AC Generator" },
  { name: "DC Motor" },
  { name: "Faraday's Law", ready: dropTab },
  { name: "Photoelectric Effect" },
  { name: "Wave Machine" },
  { name: "Collision Theory" },
  { name: "Chemical Equilibrium" },
  { name: "pH Curves" },
  { name: "Galvanic Cells" },
  { name: "Electrolytic Cells" },
  { name: "Particle Model" },
  { name: "Limiting Reactants" },
  { name: "Molecular Shape" },
];

for (const { name, ready } of RUNS) {
  test(`${name}: Space presses its run button, in teacher mode too`, async ({ page }) => {
    await switchOnAndOpen(page, name);
    await ready?.(page);
    // Counts the presses of the marked buttons.
    await page.evaluate(() => {
      const seen = { presses: 0 };
      document.addEventListener("click", (e) => (e.target as Element).closest('[aria-keyshortcuts~="Space"]') && seen.presses++, true);
      Object.assign(window, { seen });
    });
    const presses = () => page.evaluate(() => (window as unknown as { seen: { presses: number } }).seen.presses);
    const run = page.locator('.tool-pane [aria-keyshortcuts~="Space"]:visible').first();
    await expect(run).toBeEnabled();
    await page.keyboard.press("Space");
    expect(await presses()).toBe(1);

    await page.getByRole("button", { name: "Show to class" }).first().click();
    const shown = page.locator(".teacher-mode");
    await expect(shown).toBeVisible();
    const there = shown.locator('[aria-keyshortcuts~="Space"]:enabled:visible').first();
    await expect(there).toBeVisible({ timeout: 15_000 }); // a run that was still going may have to finish
    const before = await presses();
    await page.keyboard.press("Space");
    expect(await presses()).toBe(before + 1);
    // The app's own keys wait until teacher mode is closed.
    await page.keyboard.press("Control+Tab");
    await expect(shown).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(shown).toHaveCount(0);
  });
}

test("open tools stand still behind the classroom, and go on when they are back in front", async ({ page }) => {
  const names = ["Energy on a Track", "DC Motor", "Wave Machine", "Chemical Equilibrium", "Particle Model", "Gas Laws", "Molecular Shape", "Limiting Reactants"];
  await page.evaluate(() => {
    const drawn = new WeakMap<HTMLCanvasElement, number>();
    const real = CanvasRenderingContext2D.prototype.beginPath;
    CanvasRenderingContext2D.prototype.beginPath = function () {
      drawn.set(this.canvas, (drawn.get(this.canvas) ?? 0) + 1);
      real.call(this);
    };
    Object.assign(window, { drawnOn: (canvas: HTMLCanvasElement) => drawn.get(canvas) ?? 0 });
  });
  /** The tools whose pictures are drawn on within half a second. */
  const moving = () =>
    page.evaluate(async () => {
      const { drawnOn } = window as unknown as { drawnOn: (canvas: HTMLCanvasElement) => number };
      const pictures = [...document.querySelectorAll<HTMLCanvasElement>(".tool-pane canvas")];
      const before = pictures.map(drawnOn);
      await new Promise((done) => setTimeout(done, 500));
      return [...new Set(pictures.flatMap((p, i) => (drawnOn(p) === before[i] ? [] : [p.closest<HTMLElement>(".tool-pane")!.dataset.tool])))];
    });

  const running: Record<string, string> = { "Energy on a Track": "Let go", "DC Motor": "Close the switch", "Chemical Equilibrium": "Run" }; // the others run as they open
  for (const name of names) {
    await switchOnAndOpen(page, name);
    // Waits for the button: the tool may still be loading.
    if (running[name]) await page.locator(".tool-pane:not([hidden])").getByRole("button", { name: running[name], exact: true }).first().click();
    await expect.poll(async () => (await moving()).length, `${name} moves, and nothing behind it`).toBe(1);
  }
  await nav(page, "Attendance");
  await expect.poll(moving).toEqual([]);
  await openTool(page, "Particle Model");
  await expect.poll(moving).toEqual(["particle-model"]);
});

test("a sensor switches off when its tool goes behind another page, and a compass that isn't there says so", async ({ page }) => {
  await enableTools(page, ["pitch-meter", "magnetic-compass"]);
  await openTool(page, "Pitch Meter");
  await page.getByRole("button", { name: "Start", exact: true }).click();
  await expect(page.getByRole("button", { name: "Stop", exact: true })).toBeVisible();
  await expect(page.locator(".pm-reading")).toContainText("Hz");
  await nav(page, "Attendance");
  await openTool(page, "Pitch Meter");
  await expect(page.getByRole("button", { name: "Start", exact: true })).toBeVisible();

  await openTool(page, "Magnetic Compass");
  await page.locator(".tool-pane:not([hidden])").getByRole("button", { name: "Start", exact: true }).click();
  await expect(page.getByRole("alert")).toContainText("this computer doesn't seem to have a compass");
});

test("Esc in teacher mode gives the keyboard back to this tool's Show to class, with another simulation open", async ({ page }) => {
  await enableTools(page, ["collisions", "gas-laws"]);
  await openTool(page, "Collisions");
  await openTool(page, "Gas Laws");
  const show = page.locator(".tool-pane:not([hidden])").getByRole("button", { name: "Show to class" });
  await show.click();
  await expect(page.locator(".teacher-mode")).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(show).toBeFocused();
});
