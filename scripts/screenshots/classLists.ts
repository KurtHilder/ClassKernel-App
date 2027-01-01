import { Page } from "@playwright/test";
import { expect } from "../../e2e/fixtures";
import { buildXlsx } from "../../src/lib/xlsx";

// Class lists for the pictures of the import: each class on a tab of its own,
// as a school's system gives them. All names are made up.

interface Listed {
  last: string;
  first: string;
  adamNo: string;
}

const FIRST = "Aiden Bongani Caleb Daniel Ethan Farhan Gareth Hlumelo Imran Jabu Keegan Lwazi Matthew Neo Oliver Pieter Quinton Rohan Sizwe Thabo Umar Vusi William Xolani Yusuf Zane".split(" ");
const SURNAMES = [
  "Abrahams,Botha,Cele,Daniels,Dube,Erasmus,Fourie,Govender,Hendricks,Jacobs,Khumalo,Le Roux,Mabaso,Mokoena,Naidoo,Nkosi,Pillay,Reddy,Sithole,Smith,Steyn,van der Merwe,Williams,Zulu",
  "Adams,Bhengu,Coetzee,Davids,Ebrahim,Els,Ferreira,Gumede,Isaacs,Jansen,Kruger,Louw,Mahlangu,Moodley,Ndlovu,Olivier,Peters,Radebe,Singh,Swart,Tshabalala,van Wyk,Venter",
  "Arendse,Booysen,Dlamini,Essop,Fortuin,Gouws,Hlongwane,Khoza,Lombard,Maharaj,Marais,Mthembu,Nel,Phiri,Samuels,Solomons,Theron,van Zyl,Visser,Xaba,Zwane",
].map((names) => names.split(","));

/** 10A, 10B and 11C, as they are in January. */
const inJanuary: Listed[][] = SURNAMES.map((surnames, k) => surnames.map((last, i) => ({ last, first: FIRST[(i * 7 + k * 9 + 4) % FIRST.length], adamNo: String(20411 + k * 700 + i * 13) })));

const sheet = (name: string, students: Listed[], hasNumbers: boolean) => ({
  name,
  columns: hasNumbers ? ["No", "Adam number", "Surname", "Preferred name", "Gender"] : ["No", "Surname", "Preferred name"],
  rows: students.map((s, i) => (hasNumbers ? [i + 1, s.adamNo, s.last, s.first, "M"] : [i + 1, s.last, s.first])),
});

const NAMES = ["10A PHSC", "10B PHSC", "11C PHSC"];
export const firstLists = (): Uint8Array => buildXlsx(inJanuary.map((students, k) => sheet(NAMES[k], students, true)));

/** The lists of the first two in April, names only: somebody's name is written differently, one changed classes, two are new and two have left. */
export function newerLists(): Uint8Array {
  const [a, b] = inJanuary.map((students) => students.map((s) => ({ ...s })));
  const moving = b.splice(3, 1)[0];
  a.splice(17, 1);
  a.splice(9, 1);
  const known = a.find((s) => s.first === "Matthew")!;
  known.first = "Matt";
  const nextA = [...a, moving, { last: "Mthethwa", first: "Sandile", adamNo: "" }, { last: "Oosthuizen", first: "Ruan", adamNo: "" }];
  const byName = (x: Listed, y: Listed) => x.last.localeCompare(y.last);
  return buildXlsx([sheet(NAMES[0], nextA.sort(byName), false), sheet(NAMES[1], [...b, { last: "Mbatha", first: "Lindani", adamNo: "" }].sort(byName), false)]);
}

/** Give a file to the import page that's open, and wait for the list. */
export async function readFile(page: Page, name: string, bytes: Uint8Array) {
  await page.getByTestId("import-files").setInputFiles({ name, mimeType: "", buffer: Buffer.from(bytes) });
  await expect(page.locator(".import-review")).toBeVisible();
}

export async function pressImport(page: Page) {
  await page.locator(".import-foot").getByRole("button", { name: "Import", exact: true }).click();
  await expect(page.locator(".import-page")).toHaveCount(0);
}
