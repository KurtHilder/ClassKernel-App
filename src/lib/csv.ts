import Papa from "papaparse";

// Thin wrappers around PapaParse so every CSV in the data folder is written
// the same way: header row always present, \r\n line endings (Excel-friendly),
// standard quoting. What a data file's columns hold, and how one that Excel
// saved is read, is in dataRows.ts.

export type CsvRecord = Record<string, string>;

/**
 * What stands between a file's columns, going by its first row. Excel with
 * South African settings saves a semicolon there, and then the decimal commas
 * in the rows below mustn't pass for the end of a column.
 */
export function delimiterOf(text: string): string {
  const names = text.replace(/^\s+/, "").split(/\r?\n|\r/, 1)[0];
  const count = (d: string) => names.split(d).length;
  return [",", ";", "\t"].reduce((most, d) => (count(d) > count(most) ? d : most));
}

export function parseCsv(text: string): CsvRecord[] {
  if (!text.trim()) return [];
  const result = Papa.parse<CsvRecord>(text, {
    header: true,
    delimiter: delimiterOf(text),
    skipEmptyLines: "greedy",
    transformHeader: (h) => h.trim(),
  });
  return result.data;
}

export function stringifyCsv(rows: Array<Record<string, string | number | null>>, columns: string[]): string {
  if (rows.length === 0) {
    // PapaParse emits nothing for zero rows; always keep the header so the
    // file stays self-describing when opened in Excel.
    return Papa.unparse([columns]) + "\r\n";
  }
  return (
    Papa.unparse(
      rows.map((r) => {
        const out: Record<string, string | number> = {};
        for (const c of columns) out[c] = r[c] ?? "";
        return out;
      }),
      { columns, newline: "\r\n" },
    ) + "\r\n"
  );
}

/** A number as the app saves it (12.5) or as Excel may (12,5, or 1 250,5). Null if it's neither, or blank. */
function toNumber(value: string): number | null {
  const text = value.trim();
  if (text === "") return null;
  const isLocal = /\d/.test(text) && /^[+-]?(\d+|\d{1,3}(\s\d{3})+)?(,\d*)?$/.test(text);
  const n = Number(isLocal ? text.replace(/\s/g, "").replace(",", ".") : text);
  return Number.isFinite(n) ? n : null;
}

export function num(value: string | undefined, fallback = 0): number {
  return numOrNull(value) ?? fallback;
}

export function numOrNull(value: string | undefined): number | null {
  return value === undefined ? null : toNumber(value);
}
