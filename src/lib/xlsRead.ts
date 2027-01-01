// Reader for the older Excel files (.xls, Excel 95 to 2003), which many school
// systems still make: enough to read the text and the numbers of each sheet,
// as xlsxRead.ts does for .xlsx.
//
// Such a file is a small file system (OLE2) with one stream that holds the
// workbook as a row of records (BIFF).

import { ReadSheet } from "./xlsxRead";

const NOT_XLS = "not a spreadsheet";

// ---------- the file system ----------

const END = 0xfffffffe;

/** The stream with one of these names in an OLE2 file, or null. */
function stream(bytes: Uint8Array, names: string[]): Uint8Array | null {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const size = 1 << view.getUint16(30, true);
  const miniSize = 1 << view.getUint16(32, true);
  if (size < 512 || size > 65536) throw new Error(NOT_XLS);
  const sector = (n: number) => bytes.subarray((n + 1) * size, (n + 2) * size);
  const numbers = (part: Uint8Array) => {
    const v = new DataView(part.buffer, part.byteOffset, part.byteLength);
    return Array.from({ length: part.byteLength >> 2 }, (_, i) => v.getUint32(i * 4, true));
  };

  // Which sectors hold the table of what follows what (FAT): the first 109 are in the header.
  const fatAt = numbers(bytes.subarray(76, 512));
  for (let next = view.getUint32(68, true), left = view.getUint32(72, true); next < END && left > 0; left--) {
    const more = numbers(sector(next));
    next = more.pop() ?? END;
    fatAt.push(...more);
  }
  const fat = fatAt.filter((n) => n < END - 1).flatMap((n) => numbers(sector(n)));
  const chain = (start: number, table: number[]) => {
    const out: number[] = [];
    for (let n = start; n < END - 1 && out.length <= table.length; n = table[n] ?? END) out.push(n);
    return out;
  };
  const joined = (parts: Uint8Array[]) => {
    const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
    let at = 0;
    for (const p of parts) {
      out.set(p, at);
      at += p.length;
    }
    return out;
  };
  const read = (start: number) => joined(chain(start, fat).map(sector));

  const directory = read(view.getUint32(48, true));
  const dir = new DataView(directory.buffer);
  const entries = Array.from({ length: directory.length >> 7 }, (_, i) => {
    const at = i << 7;
    const name = new TextDecoder("utf-16le").decode(directory.subarray(at, at + Math.max(0, dir.getUint16(at + 64, true) - 2)));
    return { name, start: dir.getUint32(at + 116, true), size: dir.getUint32(at + 120, true) };
  });
  const found = names.map((name) => entries.find((e) => e.name.toLowerCase() === name.toLowerCase())).find(Boolean);
  if (!found) return null;
  if (found.size >= view.getUint32(56, true)) return read(found.start).subarray(0, found.size);
  // A small stream is kept in pieces inside the first entry's.
  const mini = read(entries[0].start);
  const miniFat = chain(view.getUint32(60, true), fat).flatMap((n) => numbers(sector(n)));
  return joined(chain(found.start, miniFat).map((n) => mini.subarray(n * miniSize, (n + 1) * miniSize))).subarray(0, found.size);
}

// ---------- the workbook's records ----------

interface Record {
  type: number;
  at: number;
  data: Uint8Array;
}

const BOF = 0x0809;
const CONTINUE = 0x003c;

function records(book: Uint8Array): Record[] {
  const view = new DataView(book.buffer, book.byteOffset, book.byteLength);
  const out: Record[] = [];
  for (let at = 0; at + 4 <= book.length; ) {
    const length = view.getUint16(at + 2, true);
    out.push({ type: view.getUint16(at, true), at, data: book.subarray(at + 4, at + 4 + length) });
    at += 4 + length;
  }
  return out;
}

/** Reads through a record, and on into those that continue it. */
class Reader {
  private at = 0;
  constructor(private parts: Uint8Array[]) {}
  get isDone(): boolean {
    this.toNext();
    return this.parts.length === 0;
  }
  private toNext(): void {
    while (this.parts.length > 0 && this.at >= this.parts[0].length) {
      this.parts.shift();
      this.at = 0;
    }
  }
  byte(): number {
    this.toNext();
    return this.parts[0]?.[this.at++] ?? 0;
  }
  u16(): number {
    return this.byte() | (this.byte() << 8);
  }
  u32(): number {
    return this.u16() + this.u16() * 0x10000;
  }
  skip(n: number): void {
    for (; n > 0; n--) this.byte();
  }
  /** So many characters, of one byte or two. Where the text goes on in the next record, that starts with which it is there. */
  text(count: number, isWide: boolean): string {
    let out = "";
    for (; count > 0; count--) {
      if (this.at >= (this.parts[0]?.length ?? 0) && this.parts.length > 1) isWide = (this.byte() & 1) === 1;
      out += String.fromCharCode(isWide ? this.u16() : this.byte());
    }
    return out;
  }
}

/** A number as Excel packs it into four bytes. */
function unpacked(rk: number): number {
  let n: number;
  if (rk & 2) n = rk >> 2;
  else {
    const v = new DataView(new ArrayBuffer(8));
    v.setUint32(4, rk & 0xfffffffc, true);
    n = v.getFloat64(0, true);
  }
  return rk & 1 ? n / 100 : n;
}

/** Every sheet of an .xls file that isn't hidden, in tab order. */
export function readXls(bytes: Uint8Array): ReadSheet[] {
  const book = stream(bytes, ["Workbook", "Book"]);
  if (!book) throw new Error(stream(bytes, ["EncryptedPackage"]) ? "it's locked with a password" : NOT_XLS);
  const all = records(book);
  const isNew = all[0]?.type === BOF && new Reader([all[0].data]).u16() === 0x0600;
  if (all.some((r) => r.type === 0x002f)) throw new Error("it's locked with a password");
  // Excel 95 has its text in the code page of the computer that it was made on: Windows' for western Europe, as here.
  const old = new TextDecoder("windows-1252");
  const label = (data: Uint8Array, at: number, countBytes: 1 | 2) => {
    const r = new Reader([data.subarray(at)]);
    const count = countBytes === 1 ? r.byte() : r.u16();
    return isNew ? r.text(count, (r.byte() & 1) === 1) : old.decode(data.subarray(at + countBytes, at + countBytes + count));
  };

  const shared: string[] = [];
  const sst = all.findIndex((r) => r.type === 0x00fc);
  if (sst >= 0) {
    let end = sst + 1;
    while (all[end]?.type === CONTINUE) end++;
    const r = new Reader(all.slice(sst, end).map((x) => x.data));
    r.skip(4);
    for (let left = r.u32(); left > 0 && !r.isDone; left--) {
      const count = r.u16();
      const flags = r.byte();
      const runs = flags & 8 ? r.u16() : 0;
      const more = flags & 4 ? r.u32() : 0;
      shared.push(r.text(count, (flags & 1) === 1));
      r.skip(runs * 4 + more);
    }
  }

  const sheets = all.filter((r) => r.type === 0x0085);
  return sheets.flatMap(({ data }) => {
    const v = new DataView(data.buffer, data.byteOffset, data.byteLength);
    // Hidden, or a chart.
    if ((data[4] & 3) !== 0 || data[5] !== 0) return [];
    const start = all.findIndex((r) => r.at === v.getUint32(0, true));
    return start < 0 ? [] : [{ name: label(data, 6, 1), rows: sheetRows(all, start, shared, label) }];
  });
}

function sheetRows(all: Record[], start: number, shared: string[], label: (data: Uint8Array, at: number, countBytes: 1 | 2) => string): string[][] {
  const rows: string[][] = [];
  const put = (row: number, col: number, value: string) => {
    while (rows.length <= row) rows.push([]);
    while (rows[row].length < col) rows[row].push("");
    rows[row][col] = value;
  };
  /** The cell whose formula gives a text, which the next record has. */
  let awaiting: [number, number] | null = null;
  let depth = 0;
  for (let i = start; i < all.length; i++) {
    const { type, data } = all[i];
    if (type === BOF) depth++;
    // A chart in the sheet has its own records, with a start and an end.
    if (type === 0x000a && --depth === 0) break;
    if (depth !== 1 || data.length < 4) continue;
    const v = new DataView(data.buffer, data.byteOffset, data.byteLength);
    const row = v.getUint16(0, true);
    const col = v.getUint16(2, true);
    if (type === 0x00fd) put(row, col, shared[v.getUint32(6, true)] ?? "");
    else if (type === 0x0204 || type === 0x00d6) put(row, col, label(data, 6, 2));
    else if (type === 0x0203) put(row, col, String(v.getFloat64(6, true)));
    else if (type === 0x027e) put(row, col, String(unpacked(v.getInt32(6, true))));
    else if (type === 0x00bd) for (let c = col, at = 6; at + 4 <= data.length - 2; c++, at += 6) put(row, c, String(unpacked(v.getInt32(at, true))));
    else if (type === 0x0006) {
      const isNumber = v.getUint16(12, true) !== 0xffff;
      if (isNumber) put(row, col, String(v.getFloat64(6, true)));
      awaiting = !isNumber && data[6] === 0 ? [row, col] : null;
    } else if (type === 0x0207 && awaiting) {
      put(...awaiting, label(data, 0, 2));
      awaiting = null;
    }
  }
  return rows;
}
