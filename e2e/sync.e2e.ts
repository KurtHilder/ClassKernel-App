import { Locator, Page } from "@playwright/test";
import { classTab, cutToOneQuestion, expect, nav, openTool, reveal, setting, settingPage, settings, test } from "./fixtures";

// Changes are saved on this computer and sent to the data folder (Google
// Drive) in batches: every few minutes and at natural pauses, not after every
// tap. The browser demo stands in for a synced folder with ?simulate=drive;
// &minute=<seconds> shortens a "minute" of the send interval.

const CLASS = "7B-Science";
const ATTENDANCE = `classes/${CLASS}/attendance.csv`;
const MARKS = `classes/${CLASS}/marks.csv`;
const QUESTIONS = `classes/${CLASS}/assessment_questions.csv`;
const QUESTION_MARKS = `classes/${CLASS}/question_marks.csv`;
const TESTS = `classes/${CLASS}/assessments.csv`;

async function launch(page: Page, minuteSeconds: number) {
  await page.goto(`/?simulate=drive&minute=${minuteSeconds}`);
  await expect(chip(page)).toBeVisible();
}

const chip = (page: Page) => page.locator(".send-status");
const onDrive = (page: Page, rel: string) => page.evaluate((r) => window.__ckDemo!.readOnDrive(r), rel);
/** A file in the data folder, cell by cell. */
const cellsOnDrive = async (page: Page, rel: string) => (await onDrive(page, rel))!.split("\r\n").map((line) => line.split(","));

/** Another computer changes a value in the first row that fits. */
async function changeOnDrive(page: Page, rel: string, column: number, value: number | string, fits: (cells: string[]) => boolean) {
  const rows = await cellsOnDrive(page, rel);
  rows.find(fits)![column] = String(value);
  await writeOnDrive(page, rel, rows);
}

const writeOnDrive = (page: Page, rel: string, rows: string[][]) =>
  page.evaluate(([r, text]) => window.__ckDemo!.editOnDrive(r, text), [rel, rows.map((c) => c.join(",")).join("\r\n")]);

/** Another computer takes a question out of a test: its marks go with it, and the questions after it move up. */
async function takeOutOnDrive(page: Page, test: string, question: number) {
  const [questions, given, totals, tests] = await Promise.all([QUESTIONS, QUESTION_MARKS, MARKS, TESTS].map((rel) => cellsOnDrive(page, rel)));
  const outOf = Number(questions.find((c) => c[0] === test && c[1] === String(question))![3]);
  const lost = new Map(given.filter((c) => c[0] === test && c[2] === String(question)).map((c) => [c[1], Number(c[3])]));
  /** Take `by` off a number in the rows of this test that it holds for. */
  const less = (rows: string[][], column: number, by: (cells: string[]) => number) =>
    rows.map((cells) => (cells[0] === test && by(cells) ? cells.map((c, i) => (i === column ? String(Number(c) - by(cells)) : c)) : cells));
  const without = (rows: string[][], numbers: number) =>
    less(rows.filter((c) => c[0] !== test || c[numbers] !== String(question)), numbers, (c) => (Number(c[numbers]) > question ? 1 : 0));
  await writeOnDrive(page, QUESTIONS, without(questions, 1));
  await writeOnDrive(page, QUESTION_MARKS, without(given, 2));
  await writeOnDrive(page, MARKS, less(totals, 2, (c) => lost.get(c[1]) ?? 0));
  await writeOnDrive(page, TESTS, less(less(tests, 3, () => outOf), 5, () => 1));
}

/** The student in a row of the marks table: their name, and their id in the files. */
async function studentIn(page: Page, row: Locator) {
  const [lastName, firstName] = await row.locator("td.col-name").allInnerTexts();
  const students = await cellsOnDrive(page, `classes/${CLASS}/students.csv`);
  return { id: students.find((c) => c[1] === firstName && c[2] === lastName)![0], name: `${firstName} ${lastName}` };
}

/** Mark the first student on the register absent, today. */
async function markFirstAbsent(page: Page) {
  await nav(page, "Attendance");
  const first = page.locator(".att-seg").first();
  await first.locator(".att-btn.A").click();
  await expect(first.locator(".att-btn.A")).toHaveClass(/\bon\b/);
}

/** Open the marks of the demo's test marked per question. */
async function enterMarks(page: Page) {
  await nav(page, "Marks");
  await page.locator("tr", { hasText: "Forces & energy test" }).getByRole("button", { name: "Enter marks" }).click();
  await reveal(page);
}

test("a change waits on this computer, then goes to the data folder with the next batch", async ({ page }) => {
  await launch(page, 1); // "every 2 minutes" = every 2 s
  const before = await onDrive(page, ATTENDANCE);
  await markFirstAbsent(page);
  await expect(chip(page)).toContainText("Changes waiting");
  expect(await onDrive(page, ATTENDANCE)).toBe(before);
  await expect.poll(() => onDrive(page, ATTENDANCE), { timeout: 8_000 }).not.toBe(before);
  await expect(chip(page)).toContainText("Sent");
});

test("Send now sends straight away, and takes in a change made on another computer", async ({ page }) => {
  await launch(page, 60); // a real two minutes: only Send now sends
  const before = await onDrive(page, ATTENDANCE);
  await markFirstAbsent(page);
  await page.waitForTimeout(500);
  expect(await onDrive(page, ATTENDANCE)).toBe(before);

  // Meanwhile another computer moves the class to another room.
  const classMd = (await onDrive(page, `classes/${CLASS}/class.md`))!;
  await page.evaluate(
    ([rel, text]) => window.__ckDemo!.editOnDrive(rel, text),
    [`classes/${CLASS}/class.md`, classMd.replace(/room: .*/, "room: Lab 9")],
  );

  await chip(page).click();
  await expect.poll(() => onDrive(page, ATTENDANCE)).not.toBe(before);
  await expect(page.locator(".top-bar .class-picker-room")).toHaveText("Lab 9");
});

test("Undo takes back its own change only, not one that came in from another computer", async ({ page }) => {
  await launch(page, 60);
  await nav(page, "Attendance");
  const summary = page.locator(".att-summary");
  const before = (await summary.textContent())!;
  await page.getByRole("button", { name: "All present" }).click();
  await expect(summary).toContainText("0 absent");

  // Meanwhile another computer marks an absence.
  const theirs = "2001-01-01,elsewhere,A,";
  await page.evaluate(
    ([rel, text]) => window.__ckDemo!.editOnDrive(rel, text),
    [ATTENDANCE, `${(await onDrive(page, ATTENDANCE))!.trimEnd()}\r\n${theirs}\r\n`],
  );
  await chip(page).click();
  await expect(chip(page)).toContainText("Sent");

  await page.locator(".toast").getByRole("button", { name: "Undo" }).click();
  await expect(summary).toHaveText(before);
  await expect(chip(page)).toContainText("Changes waiting");
  await chip(page).click();
  await expect(chip(page)).toContainText("Sent");
  expect(await onDrive(page, ATTENDANCE)).toContain(theirs);
});

test("All present keeps the mark of a student who has been removed from the class", async ({ page }) => {
  await launch(page, 60);
  await markFirstAbsent(page);
  const name = (await page.locator("table.data tbody td").first().innerText()).trim();
  const today = await page.locator('.view-header input[type="date"]').inputValue();
  await classTab(page, "Students");
  await reveal(page);
  const theirRow = page.locator("table.data tbody tr").filter({ has: page.getByLabel(`Adam number for ${name}`) });
  await theirRow.getByTitle("Remove student").click();
  await page.locator(".modal").getByRole("button", { name: "Remove" }).click();

  await nav(page, "Attendance");
  await page.getByRole("button", { name: "All present" }).click();
  await expect(page.locator(".att-summary")).toContainText("0 absent");
  await expect(page.locator(".att-summary")).toContainText("0 unmarked");
  await chip(page).click();
  await expect(chip(page)).toContainText("Sent");
  // Their absence is still in the file, as the rest of their history is.
  const marks = (await onDrive(page, ATTENDANCE))!.split(/\r?\n/).filter((line) => line.startsWith(`${today},`));
  expect(marks.filter((line) => line.split(",")[2] === "A")).toHaveLength(1);
});

test("a test cut down to one question keeps the mark typed for it when another computer's marks are joined in", async ({ page }) => {
  await launch(page, 60);
  await enterMarks(page);
  await cutToOneQuestion(page);
  // The first student with a mark for that question gets another one.
  const inputs = page.locator(".mark-input");
  const mark = inputs.nth(await inputs.evaluateAll((els) => els.findIndex((e) => (e as HTMLInputElement).value !== "")));
  const typed = (await mark.inputValue()) === "6" ? "5" : "6";
  await mark.fill(typed);

  // Not sent yet. Meanwhile another computer changes a mark for another test.
  const test = (await onDrive(page, QUESTIONS))!.split(/\r?\n/)[1].split(",")[0];
  const theirs = (await onDrive(page, MARKS))!.split(/\r?\n/);
  const row = theirs.findIndex((line, i) => i > 0 && !line.startsWith(`${test},`));
  theirs[row] = theirs[row].split(",").map((cell, i) => (i === 2 ? "1" : cell)).join(",");
  await page.evaluate(([rel, text]) => window.__ckDemo!.editOnDrive(rel, text), [MARKS, theirs.join("\r\n")]);
  await chip(page).click();
  await expect(chip(page)).toContainText("Sent");
  expect(await onDrive(page, MARKS)).toContain(theirs[row]);
  // The question's own marks are the same as the overall ones: the topic results use them.
  const byStudent = async (rel: string, markColumn: number) => {
    const cells = (await onDrive(page, rel))!.split(/\r?\n/).map((line) => line.split(","));
    return Object.fromEntries(cells.filter((c) => c[0] === test).map((c) => [c[1], c[markColumn]]));
  };
  expect(await byStudent(QUESTION_MARKS, 3)).toEqual(await byStudent(MARKS, 2));

  await nav(page, "Home");
  await enterMarks(page);
  await expect(mark).toHaveValue(typed);
});

test("marks an older version typed for a test cut down to one question are that question's when it gets more", async ({ page }) => {
  await launch(page, 60);
  await enterMarks(page);
  await cutToOneQuestion(page);
  const typed = await page.locator(".mark-input").evaluateAll((els) => els.map((e) => (e as HTMLInputElement).value));
  await chip(page).click();
  await expect(chip(page)).toContainText("Sent");
  // As an older version leaves it: only the overall marks, none for the question.
  const heading = (await onDrive(page, QUESTION_MARKS))!.split("\r\n")[0];
  await page.evaluate(([rel, text]) => window.__ckDemo!.editOnDrive(rel, text), [QUESTION_MARKS, `${heading}\r\n`]);
  await chip(page).click();
  await expect(chip(page)).toContainText("Sent");

  await page.getByRole("button", { name: "Edit questions" }).click();
  const questions = page.locator("table.data tbody tr");
  await page.getByRole("button", { name: "Add question" }).click();
  await questions.last().locator('input[type="number"]').fill("5");
  // Taking out the question would take those marks with it, so the app asks.
  await questions.first().getByTitle("Remove question").click();
  const dialog = page.locator(".modal");
  await expect(dialog).toContainText(`(${typed.filter((mark) => mark !== "").length} students)`);
  await dialog.getByRole("button", { name: "Cancel" }).click();
  await page.getByRole("button", { name: "Start marking" }).click();
  const cells = page.getByRole("textbox", { name: "Q1 for " });
  await expect(cells).toHaveCount(typed.length);
  expect(await cells.evaluateAll((els) => els.map((e) => (e as HTMLInputElement).value))).toEqual(typed);
});

test("a question taken out here doesn't lose or move a mark changed on another computer", async ({ page }) => {
  await launch(page, 60);
  await enterMarks(page);
  // A student with a mark for every question.
  const row = page.locator(".mark-grid tbody tr.done").first();
  const marks = () => row.locator("input.grid-input").evaluateAll((els) => els.map((e) => Number((e as HTMLInputElement).value)));
  const { id: student } = await studentIn(page, row);
  const before = await marks();

  // Question 2 is taken out here, and not sent yet.
  await page.getByRole("button", { name: "Edit questions" }).click();
  await page.locator("table.data tbody tr").nth(1).getByTitle("Remove question").click();
  await page.locator(".modal").getByRole("button", { name: "Remove" }).click();
  await page.getByRole("button", { name: "Start marking" }).click();
  await expect(row).toBeVisible();

  // Meanwhile another computer, where it is still there, changes the student's mark for question 5.
  const changed = before[4] === 3 ? 2 : 3;
  const test = (await cellsOnDrive(page, QUESTIONS))[1][0];
  const sum = (list: number[]) => list.reduce((a, b) => a + b, 0);
  await changeOnDrive(page, QUESTION_MARKS, 3, changed, (c) => c[0] === test && c[1] === student && c[2] === "5");
  await changeOnDrive(page, MARKS, 2, sum(before) - before[4] + changed, (c) => c[0] === test && c[1] === student);
  await chip(page).click();
  await expect(chip(page)).toContainText("Sent");

  // Question 2 is gone, and the changed mark is still for the same question, now the fourth.
  const after = [before[0], before[2], before[3], changed, before[5]];
  await nav(page, "Home");
  await enterMarks(page);
  await expect(row).toBeVisible();
  expect(await marks()).toEqual(after);
  await expect(row.locator("td.col-total").first()).toHaveText(String(sum(after)));
  const saved = (await cellsOnDrive(page, QUESTION_MARKS)).filter((c) => c[0] === test && c[1] === student);
  expect(saved.map((c) => [Number(c[2]), Number(c[3])]).sort((a, b) => a[0] - b[0])).toEqual(after.map((mark, i) => [i + 1, mark]));
  expect((await cellsOnDrive(page, MARKS)).find((c) => c[0] === test && c[1] === student)![2]).toBe(String(sum(after)));
});

test("a test's questions changed on both computers are joined, and what it is out of goes with them", async ({ page }) => {
  await launch(page, 60);
  await enterMarks(page);
  const test = (await cellsOnDrive(page, QUESTIONS))[1][0];
  // A student with a mark for every question.
  const { name } = await studentIn(page, page.locator(".mark-grid tbody tr.done").first());
  const row = page.locator(".mark-grid tbody tr", { hasText: name.split(" ")[1] });
  const marks = (await row.locator("input.grid-input").evaluateAll((els) => els.map((e) => Number((e as HTMLInputElement).value)))).filter((_, i) => i !== 1);
  const total = marks.reduce((a, b) => a + b, 0);

  // Question 5 gets another topic here. Meanwhile another computer takes out question 2, which was out of 10 of the 50.
  const topics = page.locator("table.data tbody tr input[list]");
  await page.getByRole("button", { name: "Edit questions" }).click();
  await topics.nth(4).fill("Circuits");
  await page.getByRole("button", { name: "Start marking" }).click();
  await takeOutOnDrive(page, test, 2);
  await chip(page).click();
  await expect(chip(page)).toContainText("Sent");

  // Both changes are there, and the list, the marks and the questions agree.
  const listed = page.locator("tr", { hasText: "Forces & energy test" });
  await expect(async () => {
    await nav(page, "Home");
    await nav(page, "Marks");
    await expect(listed.getByTitle("Set up the questions")).toHaveText(/^5/, { timeout: 500 });
  }).toPass();
  await expect(listed.locator("td").nth(3)).toHaveText("40");
  await listed.getByRole("button", { name: "View" }).click();
  await reveal(page);
  await expect(page.locator(".top-bar")).toContainText("out of 40");
  await expect(row.locator("td.col-q")).toHaveText(marks.map(String));
  await expect(row.locator("td.col-total").nth(0)).toHaveText(String(total));
  await expect(row.locator("td.col-total").nth(1)).toHaveText(String(Math.round((total / 40) * 100)));
  await page.locator(".top-bar").getByRole("button", { name: "Back" }).click();
  await listed.getByTitle("Set up the questions").click();
  await expect(topics).toHaveCount(5);
  await expect(topics.nth(3)).toHaveValue("Circuits");
  await expect(page.locator(".view-header")).toContainText("Total: 40 marks");
  const saved = (await cellsOnDrive(page, TESTS)).find((c) => c[0] === test)!;
  expect([saved[3], saved[5]]).toEqual(["40", "5"]);
  await expect(page.locator(".folder-banner")).toHaveCount(0);
});

test("a question changed on both computers is listed by its number", async ({ page }) => {
  await launch(page, 60);
  await enterMarks(page);
  const test = (await cellsOnDrive(page, QUESTIONS))[1][0];
  await page.getByRole("button", { name: "Edit questions" }).click();
  const rows = page.locator("table.data tbody tr");
  await rows.nth(0).locator('input[type="number"]').fill("7");
  await rows.nth(1).locator("input[list]").fill("Circuits");
  await page.getByRole("button", { name: "Start marking" }).click();
  await changeOnDrive(page, QUESTIONS, 3, 8, (c) => c[0] === test && c[1] === "1");
  const level = (await cellsOnDrive(page, QUESTIONS)).find((c) => c[0] === test && c[1] === "2")![4];
  await takeOutOnDrive(page, test, 2);
  await chip(page).click();
  await expect(page.locator(".folder-banner li")).toHaveText([
    `Changed in both places — Forces & energy test, question 1 (marks) in ${QUESTIONS}: kept this computer's “7”, not “8”.`,
    `Changed in both places — Forces & energy test, question 2 (taken out) in ${QUESTIONS}: kept the other computer's “(removed)”, not “Circuits, 10, ${level}”.`,
  ]);
});

test("a question taken out on another computer goes from the marking and questions pages while they are open", async ({ page }) => {
  await launch(page, 60);
  await enterMarks(page);
  const test = (await cellsOnDrive(page, QUESTIONS))[1][0];
  // A student with a mark for every question.
  const { name } = await studentIn(page, page.locator(".mark-grid tbody tr.done").first());
  const row = page.locator(".mark-grid tbody tr", { hasText: name.split(" ")[1] });
  const boxes = row.locator("input.grid-input");
  const marks = () => boxes.evaluateAll((els) => els.map((e) => (e as HTMLInputElement).value));
  const total = row.locator("td.col-total").first();
  const sum = (list: string[]) => String(list.reduce((a, b) => a + Number(b), 0));

  // Question 2 goes, while a mark for question 5 is being typed: that stays in its box.
  const before = await marks();
  const typing = before[4] === "3" ? "2" : "3";
  await boxes.nth(4).fill(typing);
  const without2 = [before[0], before[2], before[3], typing, before[5]];
  await takeOutOnDrive(page, test, 2);
  await chip(page).click();
  await expect(boxes).toHaveCount(5);
  expect(await marks()).toEqual(without2);
  await expect(total).toHaveText(sum(without2));

  // Then question 1 as well, with a topic changed here and the last question about to be taken out:
  // saving the page keeps both, and doesn't bring question 1 back.
  await page.getByRole("button", { name: "Edit questions" }).click();
  const topics = page.locator("table.data tbody tr input[list]");
  await topics.nth(3).fill("Circuits");
  await page.getByTitle("Remove question").last().click();
  await takeOutOnDrive(page, test, 1);
  await chip(page).dispatchEvent("click"); // it's behind the dialog, as a send that was already on its way
  await expect(topics).toHaveCount(4);
  await page.locator(".modal").getByRole("button", { name: "Remove" }).click();
  await expect(topics).toHaveCount(3);
  await expect(topics.last()).toHaveValue("Circuits");
  await page.getByRole("button", { name: "Start marking" }).click();
  await expect(boxes).toHaveCount(3);
  expect(await marks()).toEqual(without2.slice(1, 4));
  await expect(total).toHaveText(sum(without2.slice(1, 4)));
  await chip(page).click();
  const questions = async () => (await cellsOnDrive(page, QUESTIONS)).filter((c) => c[0] === test);
  await expect.poll(async () => (await questions()).map((c) => `${c[1]} ${c[2]}`)).toContain("3 Circuits");
  expect(await questions()).toHaveLength(3);
  await expect(page.locator(".folder-banner")).toHaveCount(0);
});

test("marks and comments from another computer show in the boxes of an open marking page", async ({ page }) => {
  await launch(page, 60);
  await nav(page, "Marks");
  await page.locator("tr", { hasText: "Cells test" }).getByRole("button", { name: "Enter marks" }).click();
  await reveal(page);
  const test = (await cellsOnDrive(page, TESTS)).find((c) => c[1] === "Cells test")![0];
  const students = await cellsOnDrive(page, `classes/${CLASS}/students.csv`);
  const [first, second] = [0, 1].map((i) => {
    const row = page.locator(".quick-mark-row").nth(i);
    return { row, mark: row.locator("input.mark-input"), comment: row.getByPlaceholder("comment (optional)") };
  });
  const change = async ({ row }: { row: Locator }, column: number, value: string) => {
    const name = (await row.locator(".name").innerText()).replace(/^\d+\.\s*/, "");
    const [id] = students.find((c) => `${c[1]} ${c[2]}` === name)!;
    await changeOnDrive(page, MARKS, column, value, (c) => c[0] === test && c[1] === id);
  };
  await second.comment.fill("Good");
  await chip(page).click();
  await expect.poll(() => onDrive(page, MARKS)).toContain(",Good");

  await first.mark.focus();
  await change(first, 2, "31.5");
  await change(second, 2, "24");
  await change(second, 3, "Handed in late");
  await chip(page).dispatchEvent("click"); // the focus stays in the box, as when a send already on its way finishes
  await expect(first.mark).toHaveValue("31,5");
  await expect(second.mark).toHaveValue("24");
  await expect(second.row).toContainText("60%");
  await expect(second.comment).toHaveValue("Handed in late");

  // Typing replaces the mark that came in, as in any box you go to; a comment goes on from the one that came in.
  await page.keyboard.type("19");
  await expect(first.mark).toHaveValue("19");
  await second.comment.press("End");
  await page.keyboard.type(" but good");
  await chip(page).click();
  await expect.poll(() => onDrive(page, MARKS)).toContain(",24,Handed in late but good");
  await expect(page.locator(".folder-banner")).toHaveCount(0);
});

test("a mark being typed is left alone when others come in, until you leave its box", async ({ page }) => {
  await launch(page, 60);
  await enterMarks(page);
  const test = (await cellsOnDrive(page, QUESTIONS))[1][0];
  // A student with a mark for every question.
  const { id, name } = await studentIn(page, page.locator(".mark-grid tbody tr.done").first());
  const row = page.locator(".mark-grid tbody tr", { hasText: name.split(" ")[1] });
  const boxes = row.locator("input.grid-input");
  const marks = () => boxes.evaluateAll((els) => els.map((e) => (e as HTMLInputElement).value));
  const saved = async (list: string[]) => {
    const sum = list.reduce((a, b) => a + Number(b.replace(",", ".")), 0);
    await expect(row.locator("td.col-total").first()).toHaveText(String(sum).replace(".", ","));
  };
  const of = (question: number) => (c: string[]) => c[0] === test && c[1] === id && c[2] === String(question);
  const another = (mark: string) => (mark === "1" ? "2" : "1");
  const now = await marks();

  // A comma, on the way to 0,5, isn't a mark yet. Meanwhile questions 1 and 2 change on another computer, and 3 becomes blank.
  await boxes.nth(0).focus();
  await page.keyboard.type(",");
  await changeOnDrive(page, QUESTION_MARKS, 3, another(now[0]), of(1));
  await changeOnDrive(page, QUESTION_MARKS, 3, another(now[1]), of(2));
  await writeOnDrive(page, QUESTION_MARKS, (await cellsOnDrive(page, QUESTION_MARKS)).filter((c) => !of(3)(c)));
  await chip(page).dispatchEvent("click");
  now.splice(0, 3, another(now[0]), another(now[1]), "");
  await saved(now);
  expect(await marks()).toEqual([",", ...now.slice(1)]);
  await page.keyboard.type("5");
  await page.keyboard.press("Enter");
  now[0] = "0,5";
  await saved(now);
  expect(await marks()).toEqual(now);

  // Left without a mark in it, a box shows the one that came in.
  await boxes.nth(3).focus();
  await page.keyboard.type(",");
  await changeOnDrive(page, QUESTION_MARKS, 3, another(now[3]), of(4));
  await chip(page).dispatchEvent("click");
  now[3] = another(now[3]);
  await saved(now);
  await expect(boxes.nth(3)).toHaveValue(",");
  await page.keyboard.press("Enter");
  expect(await marks()).toEqual(now);
});

test("a weight from another computer shows in its box in the list of tests, and leaves one being typed alone", async ({ page }) => {
  await launch(page, 60);
  await nav(page, "Marks");
  const weight = (title: string) => page.locator("main table.data tbody tr", { hasText: title }).getByLabel("Weight");
  const [cells, forces] = [weight("Cells test"), weight("Forces & energy test")];
  const change = (title: string, value: string) => changeOnDrive(page, TESTS, 8, value, (c) => c[1] === title);
  await expect(cells).toHaveValue("1");
  await change("Cells test", "2.5");
  await chip(page).click();
  await expect(cells).toHaveValue("2,5");

  // On the way to 1,5.
  await cells.fill("1,");
  await change("Forces & energy test", "3");
  await chip(page).dispatchEvent("click"); // the focus stays in the box, as when a send already on its way finishes
  await expect(forces).toHaveValue("3");
  await expect(cells).toHaveValue("1,");
  await page.keyboard.type("5");
  await chip(page).click();
  await expect.poll(async () => (await cellsOnDrive(page, TESTS)).find((c) => c[1] === "Cells test")![8]).toBe("1.5");
  await expect(cells).toHaveValue("1,5");
  await expect(page.locator(".folder-banner")).toHaveCount(0);
});

test("a total that comes from another computer before its marks isn't put back to the old one", async ({ page }) => {
  await launch(page, 60);
  await enterMarks(page);
  const test = (await cellsOnDrive(page, QUESTIONS))[1][0];
  const marked = page.locator(".mark-grid tbody tr.done");
  const [theirs, ours] = [marked.nth(0), marked.nth(1)];
  const total = (row: Locator) => row.locator("td.col-total").first();
  const { id: student } = await studentIn(page, theirs);
  const isTheirs = (c: string[]) => c[0] === test && c[1] === student;
  const onFile = async () => (await cellsOnDrive(page, MARKS)).find(isTheirs)![2];

  // A mark is typed here for another student. Meanwhile another computer changed this one's mark for
  // question 5, and its totals are in the data folder already; its question marks are still on their way.
  const first = ours.locator("input.grid-input").first();
  await first.fill((await first.inputValue()) === "1" ? "2" : "1");
  const old = Number(await theirs.locator("input.grid-input").nth(4).inputValue());
  const changed = old === 3 ? 2 : 3;
  const right = String(Number(await total(theirs).innerText()) - old + changed);
  await changeOnDrive(page, MARKS, 2, Number(right), isTheirs);
  const typed = await total(ours).innerText();
  await chip(page).click();
  await expect.poll(async () => (await cellsOnDrive(page, MARKS)).filter((c) => c[0] === test).map((c) => c[2])).toContain(typed);
  expect(await onFile()).toBe(right);

  // They arrive, and nothing needs a look.
  await changeOnDrive(page, QUESTION_MARKS, 3, changed, (c) => isTheirs(c) && c[2] === "5");
  await chip(page).click();
  await expect(total(theirs)).toHaveText(right);
  await expect(total(ours)).toHaveText(typed);
  expect(await onFile()).toBe(right);
  await expect(page.locator(".folder-banner")).toHaveCount(0);
});

test("an old total isn't taken for the mark of the one question left in a test", async ({ page }) => {
  await launch(page, 60);
  await enterMarks(page);
  const test = (await cellsOnDrive(page, QUESTIONS))[1][0];
  const row = page.locator(".mark-grid tbody tr.done").first();
  const mark = await row.locator("input.grid-input").first().inputValue();
  const { id: student, name } = await studentIn(page, row);
  const isTheirs = (c: string[]) => c[0] === test && c[1] === student;
  await cutToOneQuestion(page);
  await chip(page).click();
  await expect.poll(async () => (await cellsOnDrive(page, MARKS)).find(isTheirs)![2]).toBe(mark);

  // Google Drive kept another computer's marks.csv, from before the others were taken out, and this one's other files.
  await changeOnDrive(page, MARKS, 2, 25, isTheirs);
  await chip(page).click();
  const input = page.getByRole("textbox", { name: `Mark for ${name}` });
  await expect(async () => {
    await nav(page, "Home");
    await enterMarks(page);
    await expect(input).toHaveValue("25", { timeout: 500 });
  }).toPass();
  await page.getByRole("button", { name: "Edit questions" }).click();
  await page.getByRole("button", { name: "Add question" }).click();
  await page.locator("table.data tbody tr").last().locator('input[type="number"]').fill("5");
  await page.getByRole("button", { name: "Start marking" }).click();
  await expect(page.getByRole("textbox", { name: `Q1 for ${name}` })).toHaveValue(mark);
  await chip(page).click();
  await expect.poll(async () => (await cellsOnDrive(page, MARKS)).find(isTheirs)![2]).toBe(mark);
});

test("a mark changed on both computers is listed by name, covered while the class may see the screen", async ({ page }) => {
  await launch(page, 60);
  await enterMarks(page);
  const test = (await cellsOnDrive(page, QUESTIONS))[1][0];
  const row = page.locator(".mark-grid tbody tr.done").first();
  const { id: student, name } = await studentIn(page, row);
  await row.locator("input.grid-input").nth(1).fill("1,5");
  await changeOnDrive(page, QUESTION_MARKS, 3, 2.5, (c) => c[0] === test && c[1] === student && c[2] === "2");
  await nav(page, "Home");
  await chip(page).click();

  const banner = page.locator(".folder-banner");
  const show = banner.getByRole("button", { name: "Show student details" });
  await expect(banner).toContainText("Changed in both places — 1 record: kept this computer's version.");
  await expect(banner).not.toContainText(name);
  await show.click();
  const line = `Changed in both places — ${name}, Forces & energy test, question 2 in ${QUESTION_MARKS}: kept this computer's “1,5”, not “2,5”.`;
  await expect(banner.locator("li")).toHaveText([line]);

  // Covered again on the next page, as the pages are, and never with privacy mode off.
  await settings(page, "Screen");
  await expect(show).toBeVisible();
  await expect(banner).not.toContainText(name);
  await page.getByRole("checkbox", { name: "Privacy mode" }).uncheck();
  await expect(banner.locator("li")).toHaveText([line]);
  await banner.getByRole("button", { name: "Dismiss" }).click();
  await expect(banner).toHaveCount(0);
});

test("settings changed on both computers are listed at once: they aren't about a student", async ({ page }) => {
  await launch(page, 60);
  const change = async (popup: string) => {
    await settings(page, "Lesson");
    await page.getByLabel("Student pop-up", { exact: true }).selectOption(popup);
    await settingPage(page, "Marks", "Cognitive levels");
    await page.getByRole("button", { name: "Level", exact: true }).click();
  };
  await change("Grid");
  await chip(page).click();
  await expect.poll(() => onDrive(page, "settings.csv")).toContain("seat_popup_style,grid");
  const [prefs, levels] = await Promise.all(["settings.csv", "cognitive_levels.csv"].map((rel) => onDrive(page, rel)));

  await change("Round");
  await page.evaluate(
    ([popup, more]) => Promise.all([window.__ckDemo!.editOnDrive("settings.csv", popup), window.__ckDemo!.editOnDrive("cognitive_levels.csv", more)]),
    [prefs!.replace("seat_popup_style,grid", "seat_popup_style,list"), `${levels}X,Theirs\r\n`],
  );
  await chip(page).click();
  await expect(page.locator(".folder-banner li")).toHaveText([
    "Changed in both places — cognitive_levels.csv: kept this computer's version.",
    "Changed in both places — seat_popup_style in settings.csv: kept this computer's “round”, not “list”.",
  ]);
});

test("End lesson is a natural pause: what it saved is sent at once", async ({ page }) => {
  await launch(page, 60);
  const lessonsBefore = await onDrive(page, `classes/${CLASS}/lessons.csv`);
  await nav(page, "Lesson");
  await page.getByRole("button", { name: "Start lesson" }).click();
  await page.getByRole("button", { name: "End lesson" }).click();
  await page.locator(".modal button.primary").click();
  await expect.poll(() => onDrive(page, `classes/${CLASS}/lessons.csv`)).not.toBe(lessonsBefore);
  await expect(chip(page)).toContainText("Sent");
});

test("class notes that come in show at once, and leaving their box saves only what was typed", async ({ page }) => {
  const file = `classes/${CLASS}/class.md`;
  await launch(page, 60);
  await classTab(page, "Details");
  const notes = page.locator("main textarea");
  await expect(notes).not.toHaveValue(/Lab on Friday/);

  // Another computer adds a line, and it comes in while the page is open here.
  const theirs = `${await onDrive(page, file)}\nLab on Friday`;
  await page.evaluate(([rel, text]) => window.__ckDemo!.editOnDrive(rel, text), [file, theirs]);
  await chip(page).click();
  await expect(notes).toHaveValue(/Lab on Friday/);

  // In and out of the box, as closing the app does: nothing typed, nothing saved.
  await notes.focus();
  await notes.blur();
  await expect(page.locator(".toast", { hasText: "Saved" })).toHaveCount(0);
  await expect(chip(page)).toHaveText("Up to date");

  // What is typed goes with what came in.
  await notes.focus();
  await page.keyboard.press("Control+End");
  await page.keyboard.type(", room 4");
  await notes.blur();
  await expect(page.locator(".toast")).toHaveText("Saved");
  await chip(page).click();
  await expect.poll(() => onDrive(page, file)).toContain("Lab on Friday, room 4");
});

test("a name or a short name that comes in while Settings is open isn't undone by leaving its box", async ({ page }) => {
  await launch(page, 60);
  const comesInAndStays = async (box: Locator, value: string) => {
    await chip(page).click();
    await expect(box).toHaveValue(value);
    await box.focus();
    await box.blur();
    await chip(page).click();
    await expect(chip(page)).toHaveText("Sent just now");
    await expect(box).toHaveValue(value);
  };

  await settings(page, "Marks");
  const school = page.getByLabel("School on reports", { exact: true });
  await school.fill("Hilltop High");
  await school.blur();
  await chip(page).click();
  const typed = "report_school,Hilltop High";
  await expect.poll(() => onDrive(page, "settings.csv")).toContain(typed);
  const theirs = (await onDrive(page, "settings.csv"))!.replace(typed, "report_school,Hillside High");
  await page.evaluate((text) => window.__ckDemo!.editOnDrive("settings.csv", text), theirs);
  await comesInAndStays(school, "Hillside High");
  expect(await onDrive(page, "settings.csv")).toContain("report_school,Hillside High");

  await settingPage(page, "Marks", "Topics");
  const short = page.locator(".topic-table tr", { has: page.locator('input[value="Forces"]') }).locator("input").nth(1);
  await expect(short).toHaveValue("For");
  await changeOnDrive(page, "topics.csv", 3, "Frc", (c) => c[2] === "Forces");
  await comesInAndStays(short, "Frc");
  expect(await onDrive(page, "topics.csv")).toContain("Forces,Frc");
});

test("a report comment that comes in isn't undone by leaving its box", async ({ page }) => {
  const file = `classes/${CLASS}/report_comments.csv`;
  await launch(page, 1);
  await openTool(page, "Parent reports");
  await reveal(page);
  const comment = page.locator(".report-edit").first();
  await comment.fill("Works well.");
  await comment.blur();
  await expect.poll(() => onDrive(page, file), { timeout: 8_000 }).toContain("Works well.");

  // Changed on another computer: shown here, and still there after the box is left.
  await changeOnDrive(page, file, 1, "Works harder.", (c) => c[1] === "Works well.");
  await chip(page).dispatchEvent("click"); // the preview covers it
  await expect(comment).toHaveValue("Works harder.");
  await comment.focus();
  await comment.blur();
  await expect(comment).toHaveValue("Works harder.");
});

test("With every save, each change goes to the data folder by itself a moment later", async ({ page }) => {
  await launch(page, 60);
  await settings(page, "Data");
  await page.getByLabel("Sending changes", { exact: true }).selectOption("With every save");
  const before = await onDrive(page, ATTENDANCE);
  await markFirstAbsent(page);
  await expect(chip(page)).toHaveText("Sending…");
  await expect.poll(() => onDrive(page, ATTENDANCE), { timeout: 4_000 }).not.toBe(before);
  await expect(chip(page)).toHaveText("Sent just now");
});

test("a copy that isn't to be kept goes as soon as its changes are in the data folder", async ({ page }) => {
  await launch(page, 1);
  await page.evaluate(() => window.__ckDemo!.driveAway!());
  await markFirstAbsent(page);
  await settings(page, "Data");
  await page.getByRole("checkbox", { name: "Copy on this computer" }).click();
  await page.locator(".modal").getByRole("button", { name: "Remove" }).click();
  const toast = page.locator(".toast");
  await expect(toast).toContainText("its copy and backups are removed as soon as they have");
  await expect(chip(page)).toBeVisible();

  await page.evaluate(() => window.__ckDemo!.driveBack!());
  await expect(toast).toHaveText("This computer's copy and backups removed", { timeout: 8_000 });
  await expect(chip(page)).toHaveCount(0);
  expect(await onDrive(page, ATTENDANCE)).toContain(",A,");
});

test("changes left unsent last time are sent at launch, without working from this computer's copy", async ({ page }) => {
  await page.goto("/?simulate=drive&minute=60&leftover=1");
  await expect.poll(() => onDrive(page, ATTENDANCE), { timeout: 10_000 }).toContain("2001-01-01,leftover,A");
  await expect(chip(page)).toContainText(/Sent|Up to date/);
  await expect(page.locator(".folder-banner")).toHaveCount(0);
  await expect(chip(page)).not.toContainText("This computer's copy");
});

test("when the folder can't be reached it says so once, stays quiet, and says when it's back", async ({ page }) => {
  await launch(page, 1); // "every 2 minutes" = every 2 s
  await page.evaluate(() => window.__ckDemo!.driveAway!());
  await markFirstAbsent(page);
  const toast = page.locator(".toast");
  await expect(toast).toContainText("Can't reach your data folder just now", { timeout: 8_000 });
  // Then just a small grey icon in the top bar, with the details in its tooltip.
  await expect(chip(page)).toHaveClass(/\bquiet\b/);
  await expect(chip(page)).toHaveText("");
  await expect(chip(page)).toHaveAttribute("title", /can't be reached/);
  await page.locator(".toast-action").click();
  // Further tries (every 2 s here) don't say it again.
  await page.waitForTimeout(5_000);
  await expect(toast).toHaveCount(0);
  await settings(page, "Data");
  await expect(page.locator(".send-problem")).toContainText("Last problem");

  await page.evaluate(() => window.__ckDemo!.driveBack!());
  await expect(toast).toContainText("Your data folder is back", { timeout: 8_000 });
  await expect(chip(page)).toContainText("Sent");
  await expect(page.locator(".send-problem")).toHaveCount(0);
  expect(await onDrive(page, ATTENDANCE)).toContain(",A,");
});

test("renaming a class is done in the data folder itself, and sending in batches carries on", async ({ page }) => {
  await launch(page, 60);
  await classTab(page, "Details");
  await page.getByRole("button", { name: "Rename…" }).click();
  await page.locator(".modal input").fill("7B Science");
  await page.locator(".modal button.primary").click();
  await expect(page.locator(".top-bar .class-picker-name")).toHaveText("7B Science");
  expect(await onDrive(page, "classes/7B Science/class.md")).not.toBeNull();
  expect(await onDrive(page, `classes/${CLASS}/class.md`)).toBeNull();
  await expect(chip(page)).toBeVisible();

  // And a change made afterwards still goes to the renamed class's folder.
  await markFirstAbsent(page);
  await chip(page).click();
  await expect.poll(() => onDrive(page, "classes/7B Science/attendance.csv")).toContain(",A,");
});

test("the launch backup is kept on this computer, not in the data folder, and restores from Settings", async ({ page }) => {
  await launch(page, 60);
  const before = await onDrive(page, ATTENDANCE);
  await markFirstAbsent(page);
  await settings(page, "Data");
  const choose = setting(page, "Restore a backup").getByRole("button", { name: "Choose…" });
  const backup = page.locator(".backup-list li").first();
  await choose.click();
  await expect(backup).toBeVisible();
  await expect(backup).not.toContainText("in the data folder");
  await backup.getByRole("button", { name: "Restore…" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(1);
  await page.getByRole("button", { name: "Cancel" }).click();
  await expect(choose).toBeFocused();

  await choose.click();
  await backup.getByRole("button", { name: "Restore…" }).click();
  await page.getByRole("button", { name: "Restore backup" }).click();
  await expect(page.locator(".toast")).toHaveText("Backup restored");
  // The register is back as it was when the app opened, in the data folder too.
  expect(await onDrive(page, ATTENDANCE)).toBe(before);
  await nav(page, "Attendance");
  await expect(page.locator(".att-seg").first().locator(".att-btn.A")).not.toHaveClass(/\bon\b/);
});

test("a file that's empty in the data folder is named, and Put back fills it again", async ({ page }) => {
  await launch(page, 60);
  const before = await onDrive(page, MARKS);
  await writeOnDrive(page, MARKS, [[""]]);
  await chip(page).click();
  const notice = page.locator(".folder-banner", { hasText: "Empty in your data folder" });
  await expect(notice).toContainText(MARKS);
  await enterMarks(page); // the marks are all still here
  await expect(page.locator(".mark-grid tbody tr.done td.col-total").first()).toHaveText(/\d/);
  await notice.getByRole("button", { name: "Put back" }).click();
  await expect(notice).toHaveCount(0);
  expect(await onDrive(page, MARKS)).toBe(before);
});

test("a register that Excel saved is read as it was meant, and what can't be read is named", async ({ page }) => {
  await launch(page, 60);
  await markFirstAbsent(page);
  await chip(page).click();
  await expect(chip(page)).toHaveText("Sent just now");
  const rows = await cellsOnDrive(page, ATTENDANCE);
  const [names, first, second, ...rest] = rows.filter((c) => c.length > 1);
  const excel = ([date, ...cells]: string[]) => [date.replace(/-/g, "/"), ...cells];
  const status = names.indexOf("status");
  const typed = (cells: string[], value: string) => excel(cells).map((c, i) => (i === status ? value : c));
  await page.evaluate(
    ([rel, text]) => window.__ckDemo!.editOnDrive(rel, text),
    [ATTENDANCE, [names, typed(first, "absent"), typed(second, "sick"), ...rest.map(excel)].map((c) => c.join(";")).join("\r\n")],
  );
  await chip(page).click();
  const notice = page.locator(".folder-banner", { hasText: "can't be read" });
  await expect(notice.locator("li")).toHaveText([`${ATTENDANCE}, row 3: status “sick” isn't P, A, L or E, so the student isn't marked for that day.`]);
  await expect(page.locator(".att-seg").first().locator(".att-btn.A")).toHaveClass(/\bon\b/);
  await notice.getByRole("button", { name: "Dismiss" }).click();
  await expect(notice).toHaveCount(0);
});
