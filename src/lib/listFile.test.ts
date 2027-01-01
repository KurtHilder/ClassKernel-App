import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { readTables, studentsIn } from "./classList";
import { ListFileError, decoded, readListFile, rowsOfText } from "./listFile";
import { readXlsx } from "./xlsxRead";

// The files in e2e/lists were made by programs that school systems and
// teachers use: PhpSpreadsheet and PEAR (.xls), openpyxl (.xlsx), FPDF,
// ReportLab and Chromium (PDF). All names in them are made up. Web pages that call themselves .xls
// need a browser: see e2e/import.e2e.ts.

const file = (name: string, content: string | Uint8Array) => new File([content], name);
const bytesOf = (name: string) => new Uint8Array(readFileSync(new URL(`../../e2e/lists/${name}`, import.meta.url)));
const saved = (name: string) => file(name, bytesOf(name));
const classesIn = async (from: File) => {
  const { classes } = studentsIn(readTables(await readListFile(from), from.name));
  return classes.map((c) => [c.title, ...c.students.map((s) => [`${s.last}, ${s.first}`, s.adamNo, s.gender].filter(Boolean).join(" "))]);
};

const A = ["10A PHSC", "Adams, Liam 20451 M", "Botha, Jan 20458 M", "de Villiers, Aiden 20465 M", "El Amin, Ethan 20470 M", "Janse van Rensburg, Jan Pieter 20477 M", "Müller, Anja 20484 F", "O'Reilly, Zoë 20491 F"];
const B = ["11B PHSC", "Dlamini, Sipho 20301 M", "Naidoo, Priya 20308 F", "van der Merwe, Pieter 20315 M", "Zulu, Themba 20322 M"];

describe("Excel files", () => {
  it("reads older ones, with a tab for each class", async () => {
    expect(await classesIn(saved("class-lists.xls"))).toEqual([A, B]);
    expect(await classesIn(saved("class-lists-excel95.xls"))).toEqual([A, B]);
  });

  it("reads new ones, but not the tabs that Excel hides", async () => {
    expect((await readXlsx(bytesOf("class-lists.xlsx"))).map((s) => [s.name, !!s.isHidden])).toEqual([["10A PHSC", false], ["11B PHSC", false], ["Workings", true]]);
    expect(await classesIn(saved("class-lists.xlsx"))).toEqual([A, B]);
  });

  it("goes by what's in a file, not by its name", async () => {
    expect(await classesIn(file("list.csv", bytesOf("class-lists.xls")))).toEqual([A, B]);
    expect(await classesIn(file("list.xlsx", "Class,Surname,Name\r\n10A,Baker,Ben\r\n"))).toEqual([["10A", "Baker, Ben"]]);
  });
});

describe("PDFs", () => {
  it("reads a table with lines, which goes on over two pages", async () => {
    expect(await classesIn(saved("class-lists-grid.pdf"))).toEqual([A, B]);
  });

  it("reads lists without lines, next to each other or on a page that's turned", async () => {
    expect(await classesIn(saved("class-lists-plain.pdf"))).toEqual([
      ["10A", "Adams, Liam", "Botha, Jan", "de Villiers, Aiden", "Janse van Rensburg, Jan Pieter"],
      ["10B", "Clark, Jane", "Naidoo, Priya", "Zulu, Themba"],
      ["11C", "Dube, Sipho 20301", "Smith, Ann 20308", "van der Merwe, Pieter 20315"],
    ]);
  });

  it("reads a page that was printed from a browser", async () => {
    expect(await classesIn(saved("class-list-browser.pdf"))).toEqual([["10A PHSC", A[1], A[6], A[7]]]);
  });
});

describe("files that can't be read", () => {
  const bytes = (...b: number[]) => new Uint8Array(b);
  const why = async (f: File) => {
    const e = await readListFile(f).then(() => null, (e: unknown) => e);
    expect(e).toBeInstanceOf(ListFileError);
    return (e as Error).message;
  };
  it("says what they are, and what to do", async () => {
    expect(await why(file("list.xlsx", ""))).toBe("There's nothing in it.");
    expect(await why(file("list.csv", " \n\n"))).toBe("There's nothing in it.");
    expect(await why(file("list.docx", "{\\rtf1 Baker, Ben}"))).toMatch(/^It's a Word document/);
    expect(await why(file("list.png", bytes(0x89, 0x50, 0x4e, 0x47, 13, 10, 26, 10)))).toMatch(/^It's a picture/);
    expect(await why(file("list.pdf", bytes(0xff, 0xd8, 0xff, 0xe0)))).toMatch(/^It's a picture/);
    expect(await why(file("list.pdf", "%PDF-1.4\nnothing else"))).toMatch(/^It can't be opened: it may be damaged/);
    expect(await why(file("list.xls", bytes(0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1)))).toMatch(/^It can't be opened: it may be damaged/);
    expect(await why(file("list.mdb", bytes(0, 1, 0, 0, 0x53, 0x74, 0, 0)))).toMatch(/^ClassKernel can't open this kind of file/);
  });
});

describe("text", () => {
  it("reads accents as they were meant", () => {
    expect(decoded(new Uint8Array([0x5a, 0x6f, 0xeb]))).toBe("Zoë"); // Excel's older .csv
    expect(decoded(new TextEncoder().encode("Zoë"))).toBe("Zoë");
    expect(decoded(new Uint8Array([0xff, 0xfe, 0x5a, 0, 0x6f, 0, 0xeb, 0]))).toBe("Zoë"); // Excel's "Unicode text"
  });

  it("tells columns from a surname with a comma behind it", () => {
    expect(rowsOfText("Baker, Ben\nClark, Jane")).toEqual([["Baker, Ben"], ["Clark, Jane"]]);
    expect(rowsOfText("Baker, Ben\nClark, Jane", true)).toEqual([["Baker", " Ben"], ["Clark", " Jane"]]); // a .csv
    expect(rowsOfText("Surname,Name\nBaker,Ben")).toEqual([["Surname", "Name"], ["Baker", "Ben"]]);
    expect(rowsOfText("sep=;\r\nBaker;Ben\r\n")).toEqual([["Baker", "Ben"]]);
    expect(rowsOfText('Surname,Name,Notes\nBaker,Ben,"In front, please"')[1]).toEqual(["Baker", "Ben", "In front, please"]);
    expect(rowsOfText('Baker\tBenjamin "Ben\nClark\tJane')).toEqual([["Baker", 'Benjamin "Ben'], ["Clark", "Jane"]]);
  });
});
