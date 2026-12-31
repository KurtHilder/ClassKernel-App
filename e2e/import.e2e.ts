import { readFileSync } from "node:fs";
import { Page } from "@playwright/test";
import { expect, nav, openClass, reveal, settingsTab, test } from "./fixtures";
import { ReadSheet, readXlsx } from "../src/lib/xlsxRead";
import { buildXlsx } from "../src/lib/xlsx";

// Import students: the school's lists as they come, read and shown before
// anything is saved. How each kind of list is read, and who is taken for whom,
// is tested in src/lib (listFile, classList, importPlan) and src/store
// (importStudents); here it's the page, and reading files in a browser.

const DEMO = "7B-Science";

const start = (page: Page) => page.locator(".import-start");
const toast = (page: Page) => page.locator(".toast");
/** The students in Settings → Students, one row each. */
const students = (page: Page) => page.locator("main table.data tbody tr");
/** A row of the list that's being imported, by what it says. */
const line = (page: Page, text: string) => page.locator(".import-students tbody tr").filter({ hasText: text });
/** A heading in that list: "New in 10A", with how many there are. */
const group = (page: Page, title: string) => page.locator(".import-group").filter({ hasText: title });
/** The classes on the list, each with what happens to it. */
const classes = (page: Page) => page.locator(".import-classes li");

async function openFromHome(page: Page) {
  await nav(page, "Home");
  await page.getByRole("button", { name: "Import class lists" }).click();
  await expect(start(page)).toBeVisible();
}

async function openFromClass(page: Page) {
  await settingsTab(page, "Students");
  await reveal(page);
  await page.getByRole("button", { name: "Import students…" }).click();
  await expect(start(page)).toBeVisible();
}

async function readPasted(page: Page, text: string) {
  await page.locator("#import-text").fill(text);
  await page.getByRole("button", { name: "Read the list" }).click();
  await expect(page.locator(".import-review")).toBeVisible();
}

const choose = (page: Page, name: string, content: string | Uint8Array) => page.getByTestId("import-files").setInputFiles({ name, mimeType: "", buffer: Buffer.from(content) });
/** One of the lists in e2e/lists (made-up names, made by the programs that school systems use). */
const saved = (name: string) => readFileSync(new URL(`lists/${name}`, import.meta.url));
const doImport = (page: Page) => page.locator(".import-foot").getByRole("button", { name: "Import", exact: true }).click();

/** The page on a day in the school year, or before the next one: new classes get the year in their names from November to February. */
const onDay = (page: Page, day: string) => page.clock.setFixedTime(new Date(`${day}T08:00:00`));

/** Everyone in the class that's open, as "Surname, First name". Ends on its Students page. */
async function namesInClass(page: Page): Promise<string[]> {
  await settingsTab(page, "Students");
  await reveal(page);
  await expect(students(page).first()).toBeVisible();
  return students(page).evaluateAll((rows) =>
    rows.map((row) => {
      const [first, last] = [...row.querySelectorAll("input")].map((i) => i.value);
      return `${last}, ${first}`;
    }),
  );
}

// ---------- files ----------

test("an Excel file with a tab for each class makes the classes, and Undo takes them away again", async ({ page }) => {
  await onDay(page, "2027-01-14");
  await openFromHome(page);
  await choose(page, "class-lists.xls", saved("class-lists.xls"));
  await expect(page.locator(".top-bar-title")).toContainText("class-lists.xls");
  await expect(classes(page)).toHaveText([/10A 2027\s*New class, 7 students/, /11B 2027\s*New class, 4 students/]);
  await expect(page.locator(".import-field.grade input")).toHaveValue("10");
  await expect(line(page, "Janse van Rensburg")).toContainText("Jan Pieter");
  await expect(line(page, "O'Reilly")).toContainText("20491");
  await classes(page).nth(1).getByRole("button").click();
  await expect(line(page, "Zulu")).toBeVisible();
  await expect(line(page, "Janse van Rensburg")).toHaveCount(0);

  await expect(page.locator(".import-foot")).toContainText("2 new classes, 11 new students");
  await doImport(page);
  await expect(toast(page)).toContainText("2 new classes, 11 new students");
  await expect(page.locator(".top-bar-title")).toHaveText("ClassKernel");
  await expect(page.getByText("11B 2027", { exact: true })).toBeVisible();
  await toast(page).getByRole("button", { name: "Undo" }).click();
  await expect(toast(page)).toContainText("The import is taken back");
  await expect(page.getByText("11B 2027", { exact: true })).toHaveCount(0);
});

test("PDFs are read where they're dropped, and a file dropped elsewhere doesn't take the app's place", async ({ page }) => {
  await onDay(page, "2027-05-14");
  const drop = async (on: string, ...names: string[]) => {
    const files = names.map((name) => ({ name, bytes: [...saved(name)] }));
    return page.locator(on).evaluate((at, files) => {
      const dataTransfer = new DataTransfer();
      for (const { name, bytes } of files) dataTransfer.items.add(new File([new Uint8Array(bytes)], name));
      const events = ["dragover", "drop"].map((type) => new DragEvent(type, { bubbles: true, cancelable: true, dataTransfer }));
      return events.map((e) => (at.dispatchEvent(e), e.defaultPrevented));
    }, files);
  };
  expect(await drop("main", "class-lists-grid.pdf")).toEqual([true, true]);
  await expect(page.locator(".top-bar-title")).toHaveText("ClassKernel");

  await openFromHome(page);
  expect(await drop(".import-start", "class-lists-grid.pdf", "class-lists-plain.pdf")).toEqual([true, true]);
  // 10A stands in both: its students come in once.
  await expect(page.locator(".top-bar-title")).toContainText("2 files");
  await expect(classes(page)).toHaveCount(5);
  await expect(classes(page).filter({ hasText: "10B" })).toContainText("New class, 3 students");
  await expect(classes(page).filter({ hasText: "11C" })).toContainText("New class, 3 students");
});

test("a web page that calls itself .xls is read, and a picture is refused with what to do instead", async ({ page }) => {
  await onDay(page, "2027-05-14");
  await openFromHome(page);
  const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 16, 74, 70, 73, 70]);
  await choose(page, "list.jpg", jpeg);
  await expect(page.locator(".import-note.warn")).toContainText("list.jpg");
  await expect(start(page)).toBeVisible();

  const rows = [["No", "Surname", "Preferred Name", "Adm. No"], ["1", "Adams", "Liam", "20451"], ["2", "Müller", "Zo&euml;", "20484"]];
  const html = `<html><head><meta charset="utf-8"></head><body><h3>10D PHSC</h3><table>${rows.map((r) => `<tr>${r.map((c) => `<td>${c}</td>`).join("")}</tr>`).join("")}</table></body></html>`;
  await choose(page, "scratch-list.xls", html);
  await expect(page.locator(".import-field.name input")).toHaveValue("10D");
  await expect(line(page, "Müller")).toContainText(/Zoë\s*20484/);
  await expect(page.locator(".import-foot")).toContainText("1 new class, 2 new students");
});

test("opened from a class, a file with other classes too puts nobody in the wrong one", async ({ page }) => {
  await onDay(page, "2027-05-14");
  const names = await namesInClass(page);
  await openFromClass(page);
  await expect(page.locator(".import-for")).toContainText(DEMO);
  const sheet = (name: string, list: string[]) => ({ name, columns: ["Surname", "First name"], rows: list.map((n) => n.split(", ")) });
  await choose(page, "lists.xlsx", buildXlsx([sheet("6A Science", ["Zulu, Themba", "Dube, Sipho"]), sheet("7B Science", [...names, "Naidoo, Kavish"])]));
  await expect(classes(page)).toHaveText([/6A Science\s*New class, 2 students/, /7B-Science\s*1 new/]);
  await classes(page).nth(1).getByRole("button").click();
  await expect(group(page, `New in ${DEMO}`)).toContainText("1");
  await expect(line(page, "Naidoo")).toBeVisible();
  await expect(group(page, `In ${DEMO} already, nothing new`)).toContainText("24");
});

// ---------- pasted and typed ----------

test("names copied from Excel or typed are read as they come, and asked about where it isn't plain", async ({ page }) => {
  await onDay(page, "2027-05-14");
  await openFromHome(page);
  // Ctrl+V anywhere on the page.
  await start(page).evaluate((at, text) => {
    const clipboardData = new DataTransfer();
    clipboardData.setData("text/plain", text);
    at.dispatchEvent(new ClipboardEvent("paste", { bubbles: true, cancelable: true, clipboardData }));
  }, "No\tLearner Surname\tPreferred Name\tAdmin No\r\n1\tvan der Merwe\tPieter\t20451\r\n2\tdu Toit\tJean Pierre\t20458\r\n");
  await expect(page.locator("#import-heard")).toHaveText("2 students. Last one: first name Jean Pierre, surname du Toit.");
  await page.locator("#import-text").press("Control+Enter");
  await expect(line(page, "van der Merwe")).toContainText(/Pieter\s*20451/);
  // Nothing says which class it is.
  await expect(page.locator(".import-foot")).toContainText("First put right what's marked.");
  await page.locator(".import-field.name input").fill("10C");
  await expect(page.locator(".import-foot")).toContainText("1 new class, 2 new students");
  await page.locator(".import-foot").getByRole("button", { name: "Cancel" }).click();

  // First names that are surnames as well: that's asked once, for the whole list.
  await openFromHome(page);
  await readPasted(page, "10C\n1. Jordan Tyler\n2. Morgan Blake");
  const which = page.getByRole("group", { name: "First name and surname" });
  const [asked] = await which.locator("b").allInnerTexts();
  await expect(page.locator(".import-foot .primary")).toBeDisabled();
  await which.getByRole("button", { name: "No, the other way round" }).click();
  await expect(which).toHaveCount(0);
  await expect(page.locator(".import-students td.last").filter({ hasText: asked })).toHaveCount(1);
  await expect(page.locator(".import-foot .primary")).toBeEnabled();
});

test("a new class gets its students in one go", async ({ page }) => {
  await nav(page, "Home");
  await page.locator("main").getByRole("button", { name: "New class" }).click();
  await page.locator(".modal input").first().fill("8C Maths");
  await page.getByRole("button", { name: "Create and import students…" }).click();
  await expect(page.locator(".import-for")).toContainText("For 8C Maths.");
  await readPasted(page, "Zulu, Zane\nYoung, Yusuf\nXaba, Xola");
  await expect(page.locator(".import-field.into select")).toHaveValue("8C Maths");
  await doImport(page);
  await expect(toast(page)).toContainText("8C Maths: 3 new students");
  expect(await namesInClass(page)).toEqual(["Zulu, Zane", "Young, Yusuf", "Xaba, Xola"]);
});

// ---------- students who are here already ----------

test("a newer list of a class: who's new comes in, who left is ticked, and somebody known by another name is asked about", async ({ page }) => {
  const names = await namesInClass(page);
  expect(names).toContain("Hughes, Ben");
  const list = names.filter((n) => n !== "Smith, Grace").map((n) => (n === "Hughes, Ben" ? "Hughes, Benjamin" : n));
  await openFromClass(page);
  await readPasted(page, [...list, "Zuma, Thandi"].join("\n"));

  await expect(page.locator(".import-about")).toContainText("24 students on the list. 7B-Science has 24 now, 1 of them not on the list.");
  await expect(page.locator(".import-foot")).toContainText("1 question to answer first.");
  await expect(page.locator(".import-foot .primary")).toBeDisabled();
  await line(page, "Benjamin").getByRole("button", { name: "Same person" }).click();
  // Nobody leaves by themselves, and nobody's name changes.
  await expect(page.locator(".import-foot")).toContainText("1 new student.");
  await line(page, "Smith").getByRole("checkbox").check();
  await expect(page.locator(".import-foot")).toContainText("1 new student, 1 taken out.");
  await doImport(page);
  await expect(toast(page)).toContainText("7B-Science: 1 new student, 1 taken out");

  // Back on the class's page.
  await reveal(page);
  const after = await namesInClass(page);
  expect(after).toHaveLength(24);
  expect(after).toContain("Zuma, Thandi");
  expect(after).toContain("Hughes, Ben");
  expect(after).not.toContain("Smith, Grace");

  // Long after the message has gone, it can still be taken back.
  await openFromClass(page);
  await page.getByRole("button", { name: "Take it back" }).click();
  await expect(toast(page)).toContainText("The import is taken back");
  await expect(page.getByRole("button", { name: "Take it back" })).toHaveCount(0);
  expect((await namesInClass(page)).sort()).toEqual([...names].sort());
});

test("a corrected surname is recognised by the Adam number, and used once it's ticked", async ({ page }) => {
  await openFromClass(page);
  await choose(page, "adam.csv", "Surname;Name;Adam number\r\nAdams-Ngcobo;Amelia;21403\r\n");
  const amelia = line(page, "Amelia");
  await expect(amelia).toContainText("Adams");
  await expect(page.locator(".import-foot")).toContainText("Nothing to import");
  await amelia.getByLabel("Call them Amelia Adams-Ngcobo, as on the list").check();
  await doImport(page);
  await expect(toast(page)).toContainText("7B-Science: 1 student changed");
  const names = await namesInClass(page);
  expect(names).toHaveLength(24);
  expect(names).toContain("Adams-Ngcobo, Amelia");
});

test("a class with the names the wrong way round is put right by giving its list again", async ({ page }) => {
  await onDay(page, "2027-05-14");
  const names = ["Adams\tLwandile", "Botha\tTshiamo", "Khumalo\tMvelo", "van der Merwe\tPieter"];
  await openFromHome(page);
  await readPasted(page, `10A\n${names.join("\n")}`);
  // (As older versions did by themselves with columns from Excel.)
  await page.getByRole("button", { name: "Columns…" }).click();
  await page.locator(".import-columns select").first().selectOption("first");
  await page.locator(".modal").getByRole("button", { name: "Done" }).click();
  await expect(line(page, "Botha").locator("td").first()).toHaveText("Tshiamo");
  await doImport(page);

  await openFromHome(page);
  await readPasted(page, `10A PHSC\nSurname\tFirst name\tAdam No\n${names.map((n, i) => `${n}\t2045${i}`).join("\n")}`);
  await expect(page.locator(".import-into select")).toHaveValue("10A");
  await expect(group(page, "Is this the same person as in 10A?")).toContainText("4");
  await expect(line(page, "Tshiamo")).toContainText("First name Botha, surname Tshiamo");
  await page.getByRole("button", { name: "All the same person" }).click();
  await page.getByRole("button", { name: "Call all 4 as on the list" }).click();
  await expect(page.getByRole("button", { name: "Keep their names" })).toBeVisible();
  await expect(line(page, "van der Merwe")).toContainText("Surname: Pieter → van der Merwe");
  await expect(page.locator(".import-foot")).toContainText("4 students changed");
  await doImport(page);
  expect(await namesInClass(page)).toEqual(names.map((n) => n.replace("\t", ", ")));
});

test("somebody who changed classes comes out of the old one, and next year's class knows who they are", async ({ page }) => {
  await onDay(page, "2026-05-14");
  await openFromHome(page);
  const head = "Surname\tFirst name\tAdam No\tFlags\n";
  await readPasted(page, `10A\n${head}Adams\tLiam\t20451\tSEN\nBotha\tJan\t20458\t\nDube\tSipho\t20465\t\n\n10B\n${head}Carter\tTom\t20501\t\nMokoena\tLebo\t20502\t`);
  await doImport(page);
  await expect(toast(page)).toContainText("2 new classes, 5 new students");

  // 10B's new list has somebody from 10A on it.
  await openFromHome(page);
  await readPasted(page, "10B\nCarter, Tom\nMokoena, Lebo\nDube, Sipho");
  await expect(line(page, "Dube")).toContainText("In 10A now");
  await line(page, "Dube").getByLabel("Take out of 10A").check();
  await doImport(page);
  await expect(toast(page)).toContainText("10B: 1 new student, 1 taken out of 10A");

  // The next year, with names only: number and flags come along, and last year's class stays as it is.
  await onDay(page, "2026-11-20");
  await openFromHome(page);
  await readPasted(page, "11A\nAdams, Liam\nBotha, Jan\nDube, Sipho\nNaidoo, Kavish");
  await expect(page.locator(".import-field.name input")).toHaveValue("11A 2027");
  await expect(line(page, "Adams")).toContainText("Was in 10A: flags come along");
  await expect(line(page, "Dube")).toContainText(/20465\s*Was in 10B/);
  await doImport(page);
  await expect(toast(page)).toContainText("New class 11A 2027, with 4 students");
  await openClass(page, "10A");
  expect(await namesInClass(page)).toEqual(["Adams, Liam", "Botha, Jan"]);
  await openClass(page, "11A 2027");
  await reveal(page);
  await expect(students(page).first().locator('input[value="SEN"]')).toHaveCount(1);
  await expect(students(page).first().locator('input[value="20451"]')).toHaveCount(1);
});

test("an unfinished import waits, covered, until it's come back to", async ({ page }) => {
  await onDay(page, "2027-05-14");
  await openFromHome(page);
  await readPasted(page, "10C\nAdams, Ben\nBaker, Zoe\nClark, Jane");
  await page.getByRole("button", { name: "Put right Ben Adams" }).click();
  await page.getByLabel("Surname").fill("Adamson");
  await page.keyboard.press("Enter");
  await page.getByRole("button", { name: "Leave out Jane Clark" }).click();
  await expect(page.locator(".import-foot")).toContainText("1 new class, 2 new students");

  await nav(page, "Seats");
  await page.locator(".top-bar .nav-item, .nav-rail .nav-item", { hasText: "Home" }).click();
  await page.getByRole("button", { name: "Import class lists" }).click();
  await expect(page.locator(".privacy-gate-btn")).toBeVisible();
  await expect(line(page, "Adamson")).toHaveCount(0);
  await reveal(page);
  await expect(line(page, "Adamson")).toContainText("Ben");
  await expect(group(page, "Left out")).toContainText("1");
  await page.locator(".top-bar").getByRole("button", { name: "Import students" }).click();
  await expect(start(page)).toBeVisible();
});

// ---------- ClassKernel's own workbook ----------

async function downloadWorkbook(page: Page) {
  const [download] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Template" }).click()]);
  return { name: download.suggestedFilename(), sheets: await readXlsx(new Uint8Array(readFileSync(await download.path()))) };
}

/** Write the (edited) sheets back to an .xlsx, as a teacher saving in Excel would. */
const rebuild = (sheets: ReadSheet[]) => buildXlsx(sheets.map((s) => ({ name: s.name, columns: s.rows[0], rows: s.rows.slice(1) })));
const sheetOf = (sheets: ReadSheet[], name: string) => sheets.find((s) => s.name === name)!;

test("one class's workbook: what's filled in is imported, and nothing else changes", async ({ page }) => {
  await settingsTab(page, "Students");
  await reveal(page);
  const { name, sheets } = await downloadWorkbook(page);
  expect(name).toBe("Students - 7B-Science.xlsx");
  const list = sheetOf(sheets, "Students");
  expect(list.rows[0]).toEqual(["Class", "Surname", "Name", "Adam number", "Gender", "Flags", "Notes", "Student ID"]);
  expect(list.rows).toHaveLength(25);

  await openFromClass(page);
  await choose(page, name, rebuild(sheets));
  await expect(page.locator(".import-foot")).toContainText("Nothing to import: everyone on the list is in already.");
  await page.locator(".top-bar").getByRole("button", { name: "Import students" }).click();

  list.rows[1][6] = "Sits near the front";
  list.rows.push(["", "Ndlovu", "Sipho", "30561", "M", "SEN, Medical", "", ""]); // (its class left blank)
  await choose(page, name, rebuild(sheets));
  await expect(page.locator(".import-foot")).toContainText("1 new student, 1 changed.");
  await expect(line(page, "Ndlovu")).toContainText("Flags: SEN;Medical");
  await doImport(page);
  await reveal(page);
  await expect(students(page)).toHaveCount(25);
  await expect(page.locator('input[value="Sits near the front"]')).toHaveCount(1);
  const sipho = students(page).filter({ has: page.locator('input[value="Ndlovu"]') });
  await expect(sipho.locator('input[value="SEN;Medical"]')).toHaveCount(1);
});

test("every class's workbook makes a new class, under the name that's typed in it", async ({ page }) => {
  await onDay(page, "2027-01-14");
  await settingsTab(page, "General");
  const { name, sheets } = await downloadWorkbook(page);
  expect(name).toBe("Classes and students.xlsx");
  expect(sheetOf(sheets, "Classes").rows[0]).toEqual(["Class", "Grade", "Subject", "Room"]);
  sheetOf(sheets, "Classes").rows.push(["G12 - Key C", "12", "Physical Sciences", "M6"]);
  sheetOf(sheets, "Students").rows.push(["G12 - Key C", "Mokoena", "Lebo", "", "M", "", "", ""], ["G12 - Key C", "Pillay", "Anika", "", "F", "", "", ""]);

  await page.getByRole("button", { name: "Import class lists" }).click();
  await choose(page, name, rebuild(sheets));
  await expect(classes(page)).toHaveText([/7B-Science\s*Nothing new/, /G12 - Key C\s*New class, 2 students/]);
  await doImport(page);
  await expect(toast(page)).toContainText("New class G12 - Key C, with 2 students");
  await openClass(page, "G12 - Key C");
  expect(await namesInClass(page)).toEqual(["Mokoena, Lebo", "Pillay, Anika"]);
});
