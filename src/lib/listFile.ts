// Opens a class list, whatever it comes as: an Excel workbook (new or old), a
// PDF, a .csv, a web page that calls itself a workbook, or pasted text. What's
// in a file says what it is: its name can be wrong.

import Papa from "papaparse";
import { ListSheet } from "./classList";
import { isHeadingRow } from "./listColumns";
import { tidyName } from "./names";
import { readPdfPages } from "./pdfRead";
import { pdfRows } from "./pdfTable";
import { readXls } from "./xlsRead";
import { readXlsx, zipEntries } from "./xlsxRead";

/** What an <input type="file"> offers first. */
export const LIST_FILES = ".xlsx,.xls,.xlsm,.pdf,.csv,.txt,.tsv,.htm,.html";

/** Why a file can't be used, in words for the teacher. */
export class ListFileError extends Error {}

const WORD = "It's a Word document. Open it, copy the list and paste it here.";
const LOCKED = "It's locked with a password. Open it, save it without one, and try again.";

const startsWith = (bytes: Uint8Array, ...start: number[]): boolean => start.every((b, i) => bytes[i] === b);
const contains = (bytes: Uint8Array, text: string): boolean => new TextDecoder("latin1").decode(bytes).includes(text);

/** The sheets or pages of a file. */
export async function readListFile(file: File): Promise<ListSheet[]> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (bytes.length === 0) throw new ListFileError("There's nothing in it.");
  try {
    const sheets = await sheetsIn(bytes);
    if (!sheets.some((s) => s.rows.some((r) => r.some((c) => c.trim())))) throw new ListFileError("There's nothing in it.");
    return sheets;
  } catch (e) {
    if (e instanceof ListFileError) throw e;
    if (e instanceof Error && /password/.test(e.message)) throw new ListFileError(LOCKED);
    console.warn("Couldn't read the list", e);
    throw new ListFileError("It can't be opened: it may be damaged. Try saving it again, or copy the list and paste it here.");
  }
}

async function sheetsIn(bytes: Uint8Array): Promise<ListSheet[]> {
  // A .zip: Office's newer files are, and others.
  if (startsWith(bytes, 0x50, 0x4b, 3, 4)) {
    const names = [...zipEntries(bytes).keys()];
    if (names.includes("xl/workbook.xml")) return (await readXlsx(bytes)).filter((s) => !s.isHidden);
    if (names.some((n) => n.startsWith("word/"))) throw new ListFileError(WORD);
    throw new ListFileError("ClassKernel can't open this kind of file. Save it as an Excel workbook (.xlsx) or a PDF, or copy the list and paste it here.");
  }
  // Office's older files.
  if (startsWith(bytes, 0xd0, 0xcf, 0x11, 0xe0)) {
    if (contains(bytes.subarray(0, 1 << 20), "W\0o\0r\0d\0D\0o\0c\0u\0m\0e\0n\0t")) throw new ListFileError(WORD);
    return readXls(bytes);
  }
  if (contains(bytes.subarray(0, 1024), "%PDF-")) {
    const pages = await readPdfPages(bytes);
    if (pages.every((p) => p.pieces.length === 0)) throw new ListFileError("It's a scan: a picture of a list, without any text in it. Ask for the list as an Excel file, or type the names.");
    return pdfRows(pages).map((rows, i) => ({ name: `page ${i + 1}`, rows, isPage: true }));
  }
  if (startsWith(bytes, 0x89, 0x50, 0x4e, 0x47) || startsWith(bytes, 0xff, 0xd8, 0xff) || startsWith(bytes, 0x47, 0x49, 0x46) || contains(bytes.subarray(4, 12), "ftyp")) {
    throw new ListFileError("It's a picture. ClassKernel can't read names from one: ask for the list as an Excel file or a PDF, or type the names.");
  }
  const text = decoded(bytes);
  if (/^\{\\rtf/.test(text)) throw new ListFileError(WORD);
  if (/\0/.test(text.slice(0, 4096))) throw new ListFileError("ClassKernel can't open this kind of file. It reads lists from Excel, a PDF or a .csv.");
  // Some systems call a web page, or a page of XML, an Excel workbook.
  if (/^\s*</.test(text)) return /urn:schemas-microsoft-com:office:spreadsheet/.test(text) ? xmlSheets(text) : pageSheets(text);
  return [{ name: "", rows: rowsOfText(text, true) }];
}

/** Text as it was meant: Excel's older .csv files aren't in UTF-8, and lose their accents if they're read as that. */
export function decoded(bytes: Uint8Array): string {
  if (startsWith(bytes, 0xff, 0xfe)) return new TextDecoder("utf-16le").decode(bytes);
  if (startsWith(bytes, 0xfe, 0xff)) return new TextDecoder("utf-16be").decode(bytes);
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder("windows-1252").decode(bytes);
  }
}

/** A web page: its tables, and the lines of text above them. */
function pageSheets(text: string): ListSheet[] {
  const page = new DOMParser().parseFromString(text, "text/html");
  const said = (e: Element) => (e.textContent ?? "").replace(/\s+/g, " ").trim();
  const rows = [...page.body.querySelectorAll("h1, h2, h3, h4, h5, h6, p, caption, tr")].flatMap((e) => {
    if (!(e instanceof HTMLTableRowElement)) return e.closest("td, th") ? [] : [[said(e)]];
    // (A table that only arranges other tables says nothing itself.)
    if (e.querySelector("table")) return [];
    return [[...e.cells].flatMap((c) => [said(c), ...Array.from({ length: Math.min(c.colSpan, 50) - 1 }, () => "")])];
  });
  return [{ name: "", rows }];
}

/** A workbook in Excel's XML of 2003. */
function xmlSheets(text: string): ListSheet[] {
  const book = new DOMParser().parseFromString(text, "text/xml");
  const SS = "urn:schemas-microsoft-com:office:spreadsheet";
  const all = (e: Document | Element, tag: string) => [...e.getElementsByTagNameNS(SS, tag)];
  /** Things that are empty are left out, and the next one says its place. */
  const placed = <T>(items: Element[], read: (e: Element) => T, empty: () => T): T[] => {
    const out: T[] = [];
    for (const e of items) {
      const index = Number(e.getAttributeNS(SS, "Index"));
      while (index && out.length < index - 1) out.push(empty());
      out.push(read(e));
    }
    return out;
  };
  return all(book, "Worksheet").map((sheet) => ({
    name: sheet.getAttributeNS(SS, "Name") ?? "",
    rows: placed(
      all(sheet, "Row"),
      (row) => placed(all(row, "Cell"), (cell) => all(cell, "Data")[0]?.textContent ?? "", () => ""),
      (): string[] => [],
    ),
  }));
}

// ---------- text ----------

/** Pasted text, or a .csv: its lines, each with its cells. */
export function rowsOfText(text: string, isFile = false): string[][] {
  const all = text.replace(/^\ufeff/, "").replace(/\r\n?/g, "\n").replace(/\u00a0/g, " ");
  // (Excel's own way to say what's between the columns.)
  const says = /^sep=(.)\n/i.exec(all);
  const body = says ? all.slice(says[0].length) : all;
  const lines = body.split("\n").filter((l) => l.trim());
  if (lines.length === 0) return [];
  // Several names on one line, as an e-mail's "To" has them.
  if (lines.length === 1 && !lines[0].includes("\t")) {
    const names = lines[0].split(lines[0].includes(";") ? ";" : ",").map(tidyName).filter(Boolean);
    if (names.length > 1 && names.every((n) => n.includes(" ") && !/\d/.test(n))) return names.map((n) => [n]);
  }
  const between = says?.[1] ?? betweenColumns(lines, isFile);
  if (between) {
    // A quote sign that isn't closed ("Ben" as a nickname, say) would swallow the lines after it.
    const isQuoted = (body.match(/"/g)?.length ?? 0) % 2 === 0;
    return isQuoted ? Papa.parse<string[]>(body, { delimiter: between, skipEmptyLines: "greedy" }).data : lines.map((l) => l.split(between));
  }
  // Columns that are set out with spaces.
  const isSpaced = (l: string) => /\S {2,}\S/.test(l);
  if (lines.length > 1 && lines.filter(isSpaced).length > lines.length * 0.6) return lines.map((l) => l.trim().split(/ {2,}/));
  return lines.map((l) => [l.trim()]);
}

/** What stands between the columns of some text, if it has any. "Baker, Ben" isn't two columns: it's how a list writes a name. */
function betweenColumns(lines: string[], isFile: boolean): string | null {
  const counts = (d: string) => lines.map((l) => l.split(d).length - 1);
  const mostly = (d: string, least: number) => counts(d).filter((n) => n >= least).length >= lines.length * 0.6;
  if (counts("\t").some((n) => n > 0)) return "\t";
  for (const d of [";", ",", "|"]) {
    const isHeaded = lines.slice(0, 10).some((l) => l.includes(d) && isHeadingRow(l.split(d).map((c) => c.replace(/^\s*"|"\s*$/g, "").trim())));
    if (isHeaded || mostly(d, d === "," && !isFile ? 2 : 1)) return d;
  }
  return null;
}
