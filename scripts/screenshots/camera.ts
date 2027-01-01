import { Locator, Page } from "@playwright/test";
import { fileURLToPath } from "node:url";
import { openTool as openOneMore } from "../../e2e/fixtures";

// What the picture scripts share: the user guide's (guide.shots.ts) and the
// README's (readme.shots.ts). Pictures are saved in docs/images/.

const OUT = fileURLToPath(new URL("../../docs/images/", import.meta.url));
export const VIEW = { width: 1280, height: 800 };

/** Hide what only the browser demo shows, and keep stray toasts out of the pictures. */
export async function prep(page: Page) {
  await page.addStyleTag({
    content: ".demo-banner{display:none!important} html.no-toasts .toast{display:none!important}",
  });
  await toasts(page, false);
}

export async function toasts(page: Page, on: boolean) {
  await page.evaluate((show) => document.documentElement.classList.toggle("no-toasts", !show), on);
}

export async function settle(page: Page, ms = 300) {
  // Park the pointer in a corner, so no hover styles or chart tooltips show.
  await page.mouse.move(0, 0);
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(ms);
}

/**
 * Open a tool on its own. The app keeps the tools opened before it running behind, hidden, where their controls would
 * still match this script's selectors: close them first, as a teacher would with the ✕ on each in the switcher.
 */
export async function openTool(page: Page, name: string) {
  const close = page.locator(".switch-chip-close");
  while ((await close.count()) > 0) await close.first().click();
  await openOneMore(page, name);
}

/** Scroll the page (and any scrolling column on it) back to the top. */
export async function toTop(page: Page, selector = ".main-pane") {
  await page.locator(selector).first().evaluate((e) => (e.scrollTop = 0));
}

/** The whole window. */
export async function shot(page: Page, name: string, ms?: number) {
  await settle(page, ms);
  await page.screenshot({ path: `${OUT}${name}.png` });
}

/** A close-up: the box around one or more elements, with a margin. */
export async function shotOf(page: Page, targets: Locator | Locator[], name: string, pad = 8, ms?: number) {
  const list = Array.isArray(targets) ? targets : [targets];
  await list[0].scrollIntoViewIfNeeded();
  await settle(page, ms);
  const boxes = [];
  for (const l of list) {
    const b = await l.boundingBox();
    if (!b) throw new Error(`${name}: nothing to photograph`);
    boxes.push(b);
  }
  const vp = page.viewportSize() ?? VIEW;
  const x = Math.max(0, Math.min(...boxes.map((b) => b.x)) - pad);
  const y = Math.max(0, Math.min(...boxes.map((b) => b.y)) - pad);
  const right = Math.min(vp.width, Math.max(...boxes.map((b) => b.x + b.width)) + pad);
  const bottom = Math.min(vp.height, Math.max(...boxes.map((b) => b.y + b.height)) + pad);
  await page.screenshot({ path: `${OUT}${name}.png`, clip: { x, y, width: right - x, height: bottom - y } });
}

/** Scroll a heading to the top of the page, then photograph the window. */
export async function shotFrom(page: Page, heading: Locator, name: string, ms?: number) {
  await heading.evaluate((e) => e.scrollIntoView({ block: "start" }));
  await shot(page, name, ms);
}

export const panel = (page: Page, title: string) => page.locator("main .panel", { has: page.locator("h3", { hasText: title }) }).first();
export const seats = (page: Page) => page.locator(".seat-square.occupied");
export const modal = (page: Page) => page.locator(".modal");

/** Where a callout's number sits on its outline. */
export type Corner = "tl" | "tr" | "bl" | "br" | "l" | "r" | "t" | "b";
/**
 * What a callout points at: one or more things to draw one outline around, where its number goes, the space around
 * them (sideways and up-and-down, if they differ), and what is in front of them on the right, where the outline stops.
 * `off` moves the number (right, down) where it would cover a word.
 */
export type Callout = { at: Locator | Locator[]; corner?: Corner; pad?: number | [number, number]; behind?: Locator; off?: [number, number] };

/**
 * Number parts of the page, 1, 2, 3…, with an outline around each, for a
 * picture whose text explains them in the same order. They are drawn over the
 * page and catch no clicks; `clearCallouts` takes them away again.
 */
export async function callouts(page: Page, list: Callout[]) {
  await settle(page, 0);
  const marks = [];
  for (const [i, { at, corner = "tl", pad = 4, behind, off = [0, 0] }] of list.entries()) {
    const boxes = [];
    for (const l of Array.isArray(at) ? at : [at]) {
      const b = await l.boundingBox();
      if (!b) throw new Error(`callout ${i + 1}: nothing there`);
      boxes.push(b);
    }
    const [across, down] = typeof pad === "number" ? [pad, pad] : pad;
    const left = Math.min(...boxes.map((b) => b.x)) - across;
    const top = Math.min(...boxes.map((b) => b.y)) - down;
    const inFront = behind ? (await behind.boundingBox())!.x : Infinity;
    const right = Math.min(inFront, Math.max(...boxes.map((b) => b.x + b.width)) + across);
    const bottom = Math.max(...boxes.map((b) => b.y + b.height)) + down;
    marks.push({ n: i + 1, corner, off, left, top, right, bottom });
  }
  await page.evaluate((all) => {
    document.getElementById("callouts")?.remove();
    const layer = document.createElement("div");
    layer.id = "callouts";
    layer.setAttribute("style", "position:fixed;inset:0;z-index:2147483647;pointer-events:none;overflow:hidden");
    const COLOUR = "#b5004f";
    const SIZE = 30;
    // Outlines first, so that no outline crosses another one's number.
    for (const m of all) {
      const [x, y] = [Math.max(2, m.left), Math.max(2, m.top)];
      const [w, h] = [Math.min(innerWidth - 2, m.right) - x, Math.min(innerHeight - 2, m.bottom) - y];
      const box = document.createElement("div");
      box.setAttribute("style", `position:absolute;box-sizing:border-box;left:${x}px;top:${y}px;width:${w}px;height:${h}px;border:3px solid ${COLOUR};border-radius:10px;box-shadow:0 0 0 1.5px #fff,inset 0 0 0 1.5px #fff`);
      layer.append(box);
    }
    for (const m of all) {
      const [r, b] = [Math.min(innerWidth - 2, m.right), Math.min(innerHeight - 2, m.bottom)];
      const [l, t] = [Math.max(2, m.left), Math.max(2, m.top)];
      const cx = m.corner.includes("l") ? l : m.corner.includes("r") ? r : (l + r) / 2;
      const cy = m.corner.includes("t") ? t : m.corner.includes("b") ? b : (t + b) / 2;
      const inside = (v: number, max: number) => Math.min(max - SIZE - 3, Math.max(3, v - SIZE / 2));
      const badge = document.createElement("div");
      badge.textContent = String(m.n);
      badge.setAttribute("style", `position:absolute;box-sizing:border-box;left:${inside(cx + m.off[0], innerWidth)}px;top:${inside(cy + m.off[1], innerHeight)}px;width:${SIZE}px;height:${SIZE}px;border-radius:50%;background:${COLOUR};color:#fff;border:2px solid #fff;font:700 16px/26px Roboto,sans-serif;text-align:center;box-shadow:0 1px 4px rgba(0,0,0,.45)`);
      layer.append(badge);
    }
    document.body.append(layer);
  }, marks);
}

export async function clearCallouts(page: Page) {
  await page.evaluate(() => document.getElementById("callouts")?.remove());
}
