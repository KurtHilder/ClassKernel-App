import { Locator, Page } from "@playwright/test";
import { addClass, classTab, expect, nav, openClass, settingPage, test } from "./fixtures";

// The page where the room is arranged. The toolbar and the column beside the
// room hold still while the room zooms and scrolls in its own view (the Adobe
// keys and mouse, and a touch screen's fingers); everything done there can be
// undone; and nobody loses their seat without a word.

const view = (page: Page) => page.locator(".layout-viewport");
const scrollOf = (page: Page) => view(page).evaluate((e) => ({ x: e.scrollLeft, y: e.scrollTop }));
const svgOf = (page: Page) => page.locator(".layout-viewport svg.room-canvas");
/** The zoom, in whole percents: the room is 900 wide at 100%. */
const zoomOf = async (page: Page) => Math.round((await svgOf(page).boundingBox())!.width / 9);
const desks = (page: Page) => page.locator(".layout-viewport g.desk[data-desk]");
const picked = (page: Page) => page.locator(".layout-viewport g.desk.selected");
const bar = (page: Page) => page.locator(".desk-bar");
const add = (page: Page, label: string) => page.locator(".room-item", { hasText: label });

/** The demo class's room: the teacher's desk and a label, then twelve desks for two, three in a row. */
async function openRoom(page: Page) {
  await classTab(page, "Room");
  await expect(desks(page)).toHaveCount(14);
}
/** Desk 1 to 12 of the demo class. */
const desk = (page: Page, n: number) => desks(page).nth(n + 1);
/** Where an item is in the room, in the room's own units. */
const placeOf = async (item: Locator) => {
  const body = item.locator("rect.desk-body").first();
  return { x: Number(await body.getAttribute("x")), y: Number(await body.getAttribute("y")) };
};
/** A point on the screen on the desk's edge, between its seats and its border. */
const onDesk = async (item: Locator) => {
  const b = (await item.locator("rect.desk-body").first().boundingBox())!;
  return { x: b.x + b.width / 2, y: b.y + b.height / 2 };
};
async function drag(page: Page, from: { x: number; y: number }, to: { x: number; y: number }) {
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(to.x, to.y, { steps: 6 });
  await page.mouse.up();
}
/** Every box in the room that lies on another, in the room's units. */
const overlapping = (page: Page) =>
  desks(page).evaluateAll((all) => {
    const boxes = all.map((g) => g.querySelector(".desk-body")!.getBoundingClientRect());
    return boxes.flatMap((a, i) => boxes.slice(i + 1).filter((b) => a.left < b.right - 2 && b.left < a.right - 2 && a.top < b.bottom - 2 && b.top < a.bottom - 2)).length;
  });

test("a + Grade dialog closes on Enter and stays closed", async ({ page }) => {
  // A dialog opened straight from a page button, whose Enter could press the button again.
  await settingPage(page, "Marks", "Topics");
  await page.getByRole("button", { name: "Grade", exact: true }).click();
  await page.locator(".modal input").fill("9");
  await page.keyboard.press("Enter");
  await expect(page.locator(".modal")).toHaveCount(0);
  await page.waitForTimeout(300);
  await expect(page.locator(".modal")).toHaveCount(0);
});

test("the room zooms and scrolls in its own view while the toolbar holds still", async ({ page }) => {
  await openRoom(page);
  const fit = await zoomOf(page);
  const toolbarY = (await page.locator(".room-toolbar").boundingBox())!.y;
  const box = (await view(page).boundingBox())!;

  // Ctrl + wheel zooms in about the pointer...
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.keyboard.down("Control");
  await page.mouse.wheel(0, -400);
  await page.keyboard.up("Control");
  await expect.poll(() => zoomOf(page)).toBeGreaterThan(fit);
  // ...and the wheel then scrolls the room, not the page.
  await page.mouse.wheel(0, 200);
  await expect.poll(async () => (await scrollOf(page)).y).toBeGreaterThan(0);
  expect((await page.locator(".room-toolbar").boundingBox())!.y).toBe(toolbarY);
  expect(await page.locator(".main-pane").evaluate((e) => e.scrollTop)).toBe(0);

  // Ctrl 1 is 100%, Ctrl + and the buttons step, Ctrl 0 fits the room again.
  await page.keyboard.press("Control+1");
  await expect.poll(() => zoomOf(page)).toBe(100);
  await expect(page.getByRole("button", { name: "Fit" })).toHaveAttribute("aria-pressed", "false");
  await page.keyboard.press("Control+Equal");
  await expect.poll(() => zoomOf(page)).toBe(125);
  await page.getByRole("button", { name: "Zoom out" }).click();
  await expect.poll(() => zoomOf(page)).toBe(100);
  await page.keyboard.press("Control+0");
  await expect.poll(() => zoomOf(page)).toBe(fit);
  await expect(page.getByRole("button", { name: "Fit" })).toHaveAttribute("aria-pressed", "true");
});

test("on a zoomed-in room a desk still moves by what it's dragged over", async ({ page }) => {
  await openRoom(page);
  await page.keyboard.press("Control+1");
  await page.getByRole("button", { name: "Zoom in" }).click();
  await expect.poll(() => zoomOf(page)).toBe(125);
  const item = desk(page, 1);
  const from = await placeOf(item);
  const b = (await item.locator("rect.desk-body").boundingBox())!;
  await drag(page, { x: b.x + 5, y: b.y + 5 }, { x: b.x + 5 - 60 * 1.25, y: b.y + 5 + 30 * 1.25 });
  expect(await placeOf(item)).toEqual({ x: from.x - 60, y: from.y + 30 });
});

test("dragging the empty floor scrolls; Space + drag pans over a desk without moving it", async ({ page }) => {
  await openRoom(page);
  await page.keyboard.press("Control+1");
  await page.getByRole("button", { name: "Zoom in" }).click();
  await page.getByRole("button", { name: "Zoom in" }).click();
  await view(page).evaluate((e) => {
    e.scrollLeft = 100;
    e.scrollTop = 100;
  });

  // The floor: a corner of the room with nothing on it.
  const svg = (await svgOf(page).boundingBox())!;
  const vp = (await view(page).boundingBox())!;
  const fx = Math.max(svg.x, vp.x) + 20;
  const fy = Math.max(svg.y, vp.y) + 40;
  await drag(page, { x: fx, y: fy }, { x: fx + 60, y: fy + 50 });
  expect(await scrollOf(page)).toEqual({ x: 40, y: 50 });

  // Hold Space and drag from a desk: the room pans, the desk stays where it is.
  const before = await placeOf(desk(page, 1));
  const b = (await desk(page, 1).locator("rect.desk-body").boundingBox())!;
  await view(page).focus();
  await page.mouse.move(b.x + 10, b.y + 10);
  await page.keyboard.down("Space");
  await page.mouse.down();
  await page.mouse.move(b.x - 10, b.y - 10, { steps: 5 });
  await page.mouse.up();
  await page.keyboard.up("Space");
  expect(await scrollOf(page)).toEqual({ x: 60, y: 70 });
  expect(await placeOf(desk(page, 1))).toEqual(before);
});

test("on a touch screen two fingers pinch to zoom, one on the floor scrolls, and one on a desk picks or moves it", async ({ page }) => {
  await openRoom(page);
  const fit = await zoomOf(page);
  const cdp = await page.context().newCDPSession(page);
  const touch = (type: "touchStart" | "touchMove" | "touchEnd", points: number[][]) =>
    cdp.send("Input.dispatchTouchEvent", { type, touchPoints: points.map(([x, y], id) => ({ x, y, id })) });
  const box = (await view(page).boundingBox())!;

  // A tap picks a desk, and a finger that shakes a little doesn't move it.
  const start = await placeOf(desk(page, 1));
  const on = await onDesk(desk(page, 1));
  await touch("touchStart", [[on.x, on.y]]);
  await touch("touchMove", [[on.x + 5, on.y + 4]]);
  await touch("touchEnd", []);
  await expect(picked(page)).toHaveCount(1);
  expect(await placeOf(desk(page, 1))).toEqual(start);
  // A drag moves it, and a second finger puts it back.
  await touch("touchStart", [[on.x, on.y]]);
  for (let i = 1; i <= 6; i++) await touch("touchMove", [[on.x - i * 10, on.y]]);
  await expect(bar(page)).toHaveCount(0);
  await touch("touchStart", [[on.x - 60, on.y], [on.x + 100, on.y]]);
  await touch("touchEnd", []);
  expect(await placeOf(desk(page, 1))).toEqual(start);
  await touch("touchStart", [[on.x, on.y]]);
  for (let i = 1; i <= 6; i++) await touch("touchMove", [[on.x - i * 10, on.y]]);
  await touch("touchEnd", []);
  expect((await placeOf(desk(page, 1))).x).toBeLessThan(start.x - 40);
  await page.keyboard.press("Control+0");
  await page.keyboard.press("Escape");

  const cx = box.x + box.width / 2;
  const cy = box.y + box.height / 2;
  await touch("touchStart", [[cx - 50, cy]]);
  await touch("touchStart", [[cx - 50, cy], [cx + 50, cy]]);
  for (let i = 1; i <= 10; i++) await touch("touchMove", [[cx - 50 - i * 5, cy], [cx + 50 + i * 5, cy]]);
  await touch("touchEnd", []);
  // The fingers moved twice as far apart: twice the zoom.
  await expect.poll(() => zoomOf(page)).toBeGreaterThanOrEqual(fit * 2 - 2);

  // One finger on the floor (the room's empty top-left corner) drags the room along.
  await view(page).evaluate((e) => {
    e.scrollLeft = 0;
    e.scrollTop = 0;
  });
  const before = await scrollOf(page);
  const svg = (await svgOf(page).boundingBox())!;
  const corner = [svg.x + 20, svg.y + 40];
  await touch("touchStart", [corner]);
  for (let i = 1; i <= 6; i++) await touch("touchMove", [[corner[0] - i * 10, corner[1] - i * 8]]);
  await touch("touchEnd", []);
  const after = await scrollOf(page);
  expect(after.x).toBeGreaterThan(before.x);
  expect(after.y).toBeGreaterThan(before.y);
});

test("picking a desk leaves it, and the room, exactly where they were", async ({ page }) => {
  await openRoom(page);
  const room = await svgOf(page).boundingBox();
  for (const n of [1, 5, 12]) {
    const from = await placeOf(desk(page, n));
    const at = await onDesk(desk(page, n));
    await page.mouse.click(at.x, at.y);
    await expect(picked(page)).toHaveCount(1);
    await expect(bar(page)).toContainText(`Desk ${n}`);
    expect(await placeOf(desk(page, n))).toEqual(from);
    expect(await svgOf(page).boundingBox()).toEqual(room);
  }
  // Nothing was changed, so there's nothing to undo; a tap on the floor lets go.
  await expect(page.getByRole("button", { name: "Undo" })).toBeDisabled();
  const floor = (await svgOf(page).boundingBox())!;
  await page.mouse.click(floor.x + 30, floor.y + floor.height / 2);
  await expect(picked(page)).toHaveCount(0);
  await expect(bar(page)).toHaveCount(0);
});

test("an empty room starts from a ready arrangement, with a seat for everyone, and Undo brings the old room back", async ({ page }) => {
  await openRoom(page);
  await page.getByRole("button", { name: "Room options" }).click();
  await page.getByRole("button", { name: "Start again" }).click();
  await page.locator(".modal").getByRole("button", { name: "Start again" }).click();
  await expect(page.locator(".room-ways")).toBeVisible();
  for (const [way, count] of [["Rows", 12], ["Groups", 6], ["Horseshoe", 12], ["Test: one each", 24]] as const) {
    await page.locator(".room-ways button", { hasText: way }).click();
    await expect(page.locator(".room-start .room-count")).toContainText("24 seats for 24 students");
    // Shown in the room before anything goes in: the desks, and the teacher's.
    await expect(page.locator(".layout-viewport g.desk.preview")).toHaveCount(count + 1);
  }
  await page.locator(".room-ways button", { hasText: "Groups" }).click();
  // Tables for six: four of them will do. One less in each row is too few, and it says so.
  await page.getByRole("button", { name: "More seats" }).click();
  await expect(page.locator(".room-start .room-count")).toContainText("24 seats for 24 students");
  await page.getByRole("button", { name: "Fewer tables in a row" }).click();
  await expect(page.locator(".room-start .room-count")).toContainText("12 seats for 24 students, 12 too few");
  await page.getByRole("button", { name: "More tables in a row" }).click();
  await page.getByRole("button", { name: "Put these desks in" }).click();
  await expect(desks(page)).toHaveCount(5);
  expect(await overlapping(page)).toBe(0);
  await expect(page.locator(".room-toolbar .room-count")).toContainText("24 seats");

  // One step for the desks, one for starting again.
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(page.locator(".room-ways")).toBeVisible();
  await page.keyboard.press("Control+z");
  await expect(desks(page)).toHaveCount(14);
  await page.keyboard.press("Control+y");
  await page.keyboard.press("Control+Shift+z");
  await expect(desks(page)).toHaveCount(5);
});

test("a lesson without a room leads to the room page, and Done leads back to the lesson", async ({ page }) => {
  await addClass(page, "8C-Science", ["Zane Zulu", "Yusuf Young", "Xola Xaba"]);
  await nav(page, "Lesson");
  await page.getByRole("button", { name: "Draw the room" }).click();
  await page.getByRole("button", { name: "Put these desks in" }).click();
  await expect(page.locator(".room-count")).toContainText("seats for 3 students");
  await page.getByRole("button", { name: "Done", exact: true }).click();
  await expect(page.getByRole("button", { name: "Create a seating plan" })).toBeVisible();
});

test("rows of desks go in together, in line with the ones there", async ({ page }) => {
  await openRoom(page);
  const columns = await Promise.all([1, 2, 3].map(async (n) => (await placeOf(desk(page, n))).x));
  await add(page, "Rows of desks").click();
  await expect(page.locator(".room-side .room-count")).toContainText("30 seats for 24 students");
  await expect(page.locator(".layout-viewport g.desk.preview")).toHaveCount(3);
  await page.getByRole("button", { name: "Put these in" }).click();
  await expect(desks(page)).toHaveCount(17);
  await expect(picked(page)).toHaveCount(3);
  await expect(bar(page)).toContainText("3 desks");
  expect(await Promise.all([13, 14, 15].map(async (n) => (await placeOf(desk(page, n))).x))).toEqual(columns);
  expect(await overlapping(page)).toBe(0);
});

test("whatever is added goes in a free place, and the desks keep their numbers", async ({ page }) => {
  await openRoom(page);
  for (const label of ["Double", "Single", "Group of 4", "Teacher", "Door", "Window", "Window", "Label"]) await add(page, label).click();
  await expect(desks(page)).toHaveCount(22);
  expect(await overlapping(page)).toBe(0);
  // A new label is named straight away.
  await page.keyboard.type("Fume cupboard");
  await page.keyboard.press("Enter");
  await expect(svgOf(page)).toContainText("Fume cupboard");
  await expect(desks(page).last()).toHaveAccessibleName("Fume cupboard");

  // Copies too, until there's no room, which is said.
  await page.keyboard.press("Escape");
  const at = await onDesk(desk(page, 1));
  await page.mouse.click(at.x, at.y);
  for (let i = 0; i < 3; i++) await page.keyboard.press("Control+d");
  expect(await overlapping(page)).toBe(0);

  // A desk's number is its own, also when one before it goes.
  await expect(bar(page)).toContainText("Desk 18");
  const thirteen = await onDesk(desk(page, 13));
  await page.mouse.click(thirteen.x, thirteen.y);
  await expect(bar(page)).toContainText("Desk 13");
  await page.keyboard.press("Delete");
  const last = await onDesk(desks(page).last());
  await page.mouse.click(last.x, last.y);
  await expect(bar(page)).toContainText("Desk 18");
});

test("an item can be dragged in from the Add column, and Escape takes it back", async ({ page }) => {
  await openRoom(page);
  const tile = (await add(page, "Double").boundingBox())!;
  const from = { x: tile.x + tile.width / 2, y: tile.y + tile.height / 2 };
  const svg = (await svgOf(page).boundingBox())!;
  const to = { x: svg.x + svg.width * 0.88, y: svg.y + svg.height * 0.6 };

  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(from.x + 40, from.y, { steps: 3 });
  await expect(page.locator(".room-ghost")).toBeVisible();
  await page.mouse.move(to.x, to.y, { steps: 5 });
  await expect(page.locator(".room-ghost")).toHaveCount(0);
  await expect(desks(page)).toHaveCount(15);
  await page.keyboard.press("Escape");
  await expect(desks(page)).toHaveCount(14);
  await page.mouse.up();
  await expect(desks(page)).toHaveCount(14);

  await drag(page, from, to);
  await expect(desks(page)).toHaveCount(15);
  await expect(bar(page)).toContainText("Desk 13");
  const b = (await desk(page, 13).locator("rect.desk-body").boundingBox())!;
  expect(Math.abs(b.x + b.width / 2 - to.x)).toBeLessThan(15);
  expect(Math.abs(b.y + b.height / 2 - to.y)).toBeLessThan(15);
  // Let go of beside the room, it doesn't go in.
  await drag(page, from, { x: tile.x + 20, y: tile.y + 200 });
  await expect(desks(page)).toHaveCount(15);
});

test.describe("with a finger", () => {
  test.use({ hasTouch: true });

  test("an item goes from the Add column into the room whichever way it's dragged; in a low window up and down scrolls the column", async ({ page }) => {
    await openRoom(page);
    const cdp = await page.context().newCDPSession(page);
    const touch = (type: "touchStart" | "touchMove" | "touchEnd", points: number[][]) =>
      cdp.send("Input.dispatchTouchEvent", { type, touchPoints: points.map(([x, y], id) => ({ x, y, id })) });
    /** From an item in the column to a place just inside the room, steeply up. */
    const steeplyUp = async (label: string) => {
      const tile = (await add(page, label).boundingBox())!;
      const room = (await svgOf(page).boundingBox())!;
      const [x, y] = [tile.x + tile.width - 20, tile.y + tile.height / 2];
      const [dx, dy] = [room.x + 40 - x, room.y + 40 - y];
      expect(-dy).toBeGreaterThan(dx);
      await touch("touchStart", [[x, y]]);
      for (let i = 1; i <= 10; i++) await touch("touchMove", [[x + (dx * i) / 10, y + (dy * i) / 10]]);
      await touch("touchEnd", []);
    };
    await steeplyUp("Label");
    await expect(desks(page)).toHaveCount(15);

    await page.setViewportSize({ width: 1000, height: 560 });
    const column = page.locator(".room-side");
    await expect.poll(() => column.evaluate((e) => e.scrollHeight - e.clientHeight)).toBeGreaterThan(20);
    await steeplyUp("Teacher");
    await expect.poll(() => column.evaluate((e) => e.scrollTop)).toBeGreaterThan(20);
    await expect(desks(page)).toHaveCount(15);
  });
});

test("several desks are picked with a box, then moved, lined up, copied and undone together", async ({ page }) => {
  await openRoom(page);
  await page.getByRole("button", { name: "Select several" }).click();
  await expect(page.locator(".room-toolbar")).toContainText("Tap desks, or drag a box round them");
  const [first, last] = [desk(page, 10), desk(page, 12)];
  const a = (await first.locator("rect.desk-body").boundingBox())!;
  const b = (await last.locator("rect.desk-body").boundingBox())!;
  await drag(page, { x: a.x - 20, y: a.y - 15 }, { x: b.x + b.width + 15, y: b.y + b.height + 15 });
  await expect(picked(page)).toHaveCount(3);
  // A tap takes one out, and puts it back.
  const middle = await onDesk(desk(page, 11));
  await page.mouse.click(middle.x, middle.y);
  await expect(picked(page)).toHaveCount(2);
  await page.mouse.click(middle.x, middle.y);
  await expect(picked(page)).toHaveCount(3);

  // The arrow keys move all three; the presses are one step for Undo.
  const before = await Promise.all([10, 11, 12].map((n) => placeOf(desk(page, n))));
  for (let i = 0; i < 4; i++) await page.keyboard.press("ArrowDown");
  expect(await Promise.all([10, 11, 12].map((n) => placeOf(desk(page, n))))).toEqual(before.map(({ x, y }) => ({ x, y: y + 40 })));
  await page.keyboard.press("Control+z");
  expect(await Promise.all([10, 11, 12].map((n) => placeOf(desk(page, n))))).toEqual(before);

  // One knocked out of line is put back in it.
  await page.keyboard.press("Escape");
  await drag(page, middle, { x: middle.x + 12, y: middle.y + 34 });
  expect((await placeOf(desk(page, 11))).y).toBeGreaterThan(before[1].y);
  const [left, right] = [await onDesk(desk(page, 10)), await onDesk(desk(page, 12))];
  await page.keyboard.down("Shift");
  await page.mouse.click(left.x, left.y);
  await page.mouse.click(right.x, right.y);
  await page.keyboard.up("Shift");
  await expect(bar(page)).toContainText("3 desks");
  await bar(page).getByRole("button", { name: "Line up" }).click();
  await page.getByRole("button", { name: "One row" }).click();
  const ys = await Promise.all([10, 11, 12].map(async (n) => (await placeOf(desk(page, n))).y));
  expect(new Set(ys).size).toBe(1);

  await page.getByRole("button", { name: "Undo" }).click();
  await page.getByRole("button", { name: "Undo" }).click();
  expect(await Promise.all([10, 11, 12].map((n) => placeOf(desk(page, n))))).toEqual(before);
  await expect(page.getByRole("button", { name: "Undo" })).toBeDisabled();
});

test("deleting a desk says who sits there, Seats lists them, and Undo gives them their seats back", async ({ page }) => {
  await openRoom(page);
  const at = await onDesk(desk(page, 12));
  await page.mouse.click(at.x, at.y);
  await page.keyboard.press("Delete");
  const dialog = page.locator(".modal");
  await expect(dialog).toContainText("Will and Xena sit there");
  await dialog.getByRole("button", { name: "Cancel" }).click();
  await expect(desks(page)).toHaveCount(14);

  await bar(page).getByRole("button", { name: "Delete" }).click();
  await dialog.getByRole("button", { name: "Delete desk" }).click();
  await expect(desks(page)).toHaveCount(13);
  await expect(page.locator(".room-toolbar .room-count")).toContainText("22 seats for 24 students");
  // (Opened by its tab, the page has no Done: the other tabs are right above it.)
  await expect(page.getByRole("button", { name: "Done" })).toHaveCount(0);

  await nav(page, "Seats");
  const unseated = page.locator(".panel", { hasText: "Unseated" });
  await expect(unseated).toContainText("Unseated (2)");
  await expect(unseated).toContainText("Xena");
  await page.getByRole("button", { name: "Edit room" }).click();
  await page.keyboard.press("Control+z");
  await expect(desks(page)).toHaveCount(14);
  await expect(desk(page, 12)).toContainText("Xena");
  await page.getByRole("button", { name: "Done" }).click();
  await expect(unseated).toContainText("everyone is seated");
});

test("the room can be arranged with the keyboard alone", async ({ page }) => {
  await openRoom(page);
  await view(page).focus();
  // The teacher's desk, the label, then desk 1.
  for (let i = 0; i < 3; i++) await page.keyboard.press("Tab");
  await expect(desk(page, 1)).toBeFocused();
  await expect(desk(page, 1)).toHaveAccessibleName("Desk 1: Amelia, Ben");
  await page.keyboard.press("Enter");
  await expect(desk(page, 1)).toHaveAttribute("aria-pressed", "true");
  const from = await placeOf(desk(page, 1));
  await page.keyboard.press("ArrowLeft");
  await page.keyboard.press("ArrowUp");
  expect(await placeOf(desk(page, 1))).toEqual({ x: from.x - 10, y: from.y - 10 });
  await page.keyboard.press("r");
  await expect(desk(page, 1).locator("rect.desk-body")).toHaveAttribute("transform", /rotate\(90/);

  // Tab goes on to what can be done with it; its name is typed, or left with Escape.
  await page.keyboard.press("Tab");
  await expect(bar(page).getByRole("button", { name: "Desk 1" })).toBeFocused();
  await page.keyboard.press("Enter");
  await page.keyboard.type("Window bench");
  await page.keyboard.press("Escape");
  await expect(svgOf(page)).not.toContainText("Window bench");
  await page.keyboard.press("Enter");
  await page.keyboard.type("Front bench");
  await page.keyboard.press("Enter");
  await expect(svgOf(page)).toContainText("Front bench");
  await expect(bar(page).getByRole("button", { name: "Front bench" })).toBeFocused();
  // Shift+Tab goes back to the desk, and Escape lets go of it.
  await page.keyboard.press("Shift+Tab");
  await expect(desk(page, 1)).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(bar(page)).toHaveCount(0);
  await expect(desk(page, 1)).toBeFocused();
});

test("Seats and Lesson can show part of the room", async ({ page }) => {
  await openRoom(page);
  await page.getByRole("button", { name: "Room options" }).click();
  await page.getByRole("button", { name: "Part of the room" }).click();
  // Its frame is dragged by a corner, and the desks under it stay where they are.
  const corner = page.getByRole("button", { name: /^Bottom right corner/ });
  const c = (await corner.locator(".part-grip").boundingBox())!;
  const at = { x: c.x + c.width / 2, y: c.y + c.height / 2 };
  const places = await Promise.all([1, 5, 9].map((n) => placeOf(desk(page, n))));
  const third = (await desk(page, 6).locator("rect.desk-body").boundingBox())!;
  await drag(page, at, { x: at.x, y: third.y + third.height + 20 });
  expect(await Promise.all([1, 5, 9].map((n) => placeOf(desk(page, n))))).toEqual(places);
  await page.getByRole("button", { name: "Show this part" }).click();
  await expect(page.locator(".part-outline")).toContainText("Seats and Lesson show this part");

  const rowsSeen = async () => {
    const plan = (await page.locator(".canvas-wrap svg.room-canvas").boundingBox())!;
    const boxes = await page.locator(".canvas-wrap g.desk rect.desk-body").evaluateAll((all) => all.map((e) => e.getBoundingClientRect().bottom));
    return boxes.filter((bottom) => bottom <= plan.y + plan.height + 1).length;
  };
  await nav(page, "Lesson");
  // The teacher's desk, the label, and the first two rows of three.
  await expect.poll(rowsSeen).toBe(8);

  await page.locator(".nav-rail .nav-item", { hasText: "Seats" }).click();
  await page.getByRole("button", { name: "Edit room" }).click();
  await page.getByRole("button", { name: "Room options" }).click();
  await page.getByRole("button", { name: "All the desks" }).click();
  await page.keyboard.press("Escape");
  await expect(page.locator(".part-outline")).toHaveCount(0);
  await nav(page, "Lesson");
  await expect.poll(rowsSeen).toBe(14);
});

test("classes can share one room: a change in it is for them all, and each class keeps its own seats", async ({ page }) => {
  await addClass(page, "8C-Science", ["Zane Zulu", "Yusuf Young", "Xola Xaba"]);
  await openClass(page, "7B-Science");
  await openRoom(page);
  await page.getByRole("button", { name: "Room options" }).click();
  await expect(page.locator(".room-classes")).toContainText("Only 7B-Science has this room.");
  await page.getByRole("button", { name: "Share with other classes…" }).click();

  // Nothing is ticked before the teacher does it, and there's nothing to save until then.
  const dialog = page.locator(".modal");
  await expect(dialog.getByRole("button", { name: "Share this room" })).toBeDisabled();
  await dialog.getByRole("checkbox").check();
  await expect(dialog.locator(".room-class").last()).toContainText("3 students");
  await dialog.getByRole("textbox").fill("Lab 2 upstairs");
  await page.keyboard.press("Enter");
  // Once: the key doesn't go on to press the button that gets the focus back.
  await expect(page.locator(".toast")).toContainText("Lab 2 upstairs is one room for 7B-Science and 8C-Science now");
  await expect(dialog).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Room options" })).toBeFocused();
  await page.waitForTimeout(300);
  await expect(page.locator(".modal, .room-options-panel")).toHaveCount(0);
  await expect(page.locator(".top-bar-title")).toHaveText("Class·7B-Science Lab 2 upstairs: one room for 7B-Science and 8C-Science");
  await expect(desk(page, 1)).toHaveAccessibleName("Desk 1: Amelia, Ben");

  // A desk that's moved for the one class has moved for the other, whose own students aren't in it yet.
  const from = await onDesk(desk(page, 1));
  await drag(page, from, { x: from.x - 60, y: from.y });
  const moved = await placeOf(desk(page, 1));
  await openClass(page, "8C-Science");
  await openRoom(page);
  expect(await placeOf(desk(page, 1))).toEqual(moved);
  await expect(desk(page, 1)).toHaveAccessibleName("Desk 1");

  // One that's taken out is gone for both, so it says who sits there in the other.
  const at = await onDesk(desk(page, 12));
  await page.mouse.click(at.x, at.y);
  await page.keyboard.press("Delete");
  await expect(dialog).toContainText("2 students of 7B-Science sit there");
  await dialog.getByRole("button", { name: "Delete desk" }).click();
  await expect(desks(page)).toHaveCount(13);
  await expect(page.locator(".room-toolbar .room-count")).toContainText("22 seats for 3 students · 2 too few for 7B-Science");

  // With a copy of its own, what changes in it is for this class only.
  await page.getByRole("button", { name: "Room options" }).click();
  await page.getByRole("button", { name: "Give 8C-Science its own copy" }).click();
  await expect(page.locator(".top-bar-title")).toHaveText("Class·8C-Science");
  await add(page, "Single").click();
  await expect(desks(page)).toHaveCount(14);
  await openClass(page, "7B-Science");
  await classTab(page, "Room");
  await expect(desks(page)).toHaveCount(13);
  await expect(desk(page, 1)).toHaveAccessibleName("Desk 1: Amelia, Ben");
});

test("a class without desks can start with a room that's drawn already, and Ctrl+Z takes that back", async ({ page }) => {
  await addClass(page, "8C-Science", ["Zane Zulu", "Yusuf Young", "Xola Xaba"]);
  await classTab(page, "Room");
  await page.locator(".room-drawn button", { hasText: "Lab 2" }).click();
  await expect(page.locator(".toast")).toContainText("8C-Science shares Lab 2 with 7B-Science now");
  await expect(desks(page)).toHaveCount(14);
  await expect(page.locator(".top-bar-title")).toContainText("Lab 2: one room for 7B-Science and 8C-Science");

  await page.keyboard.press("Control+z");
  await expect(page.locator(".room-ways")).toBeVisible();
  await expect(page.locator(".toast")).toHaveCount(0);
  await openClass(page, "7B-Science");
  await openRoom(page);
  await page.getByRole("button", { name: "Room options" }).click();
  await expect(page.locator(".room-classes")).toContainText("Only 7B-Science has this room.");
});
