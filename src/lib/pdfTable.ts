// Rows and columns from what stands on the pages of a PDF (pdfRead.ts). A PDF
// only says where each word is, and where lines are drawn. So two columns are
// where a line is drawn down between them, or where the rows leave a gap at
// the same place all the way down.

import { isPrefix } from "./names";
import { CLOSE, PdfPage, Piece, Rule } from "./pdfRead";

/** What keeps two columns apart: a stretch across the page that the rows leave empty, or that has a line drawn in it, or both. */
interface Divider {
  from: number;
  to: number;
  isGap: boolean;
  rules: Rule[];
}

/** One line of text. */
interface Line {
  y: number;
  size: number;
  pieces: Piece[];
}

interface Cell {
  text: string;
  x: number;
  end: number;
}

/** What stands on one line, by column. */
type Row = Array<string | undefined>;

const median = (values: number[]): number => [...values].sort((a, b) => a - b)[values.length >> 1] ?? 0;
const count = <T>(items: T[], is: (item: T) => boolean): number => items.filter(is).length;

function linesOf(pieces: Piece[]): Line[] {
  const out: Line[] = [];
  for (const p of [...pieces].sort((a, b) => a.y - b.y || a.x - b.x)) {
    const line = out[out.length - 1];
    if (line && p.y - line.y < Math.min(p.size, line.size) * 0.35) line.pieces.push(p);
    else out.push({ y: p.y, size: p.size, pieces: [p] });
  }
  for (const line of out) {
    line.pieces.sort((a, b) => a.x - b.x);
    line.size = Math.min(...line.pieces.map((p) => p.size));
    // (Some programs print bold letters twice, a hair apart.)
    line.pieces = line.pieces.filter((p, i, all) => !all.slice(0, i).some((q) => q.text === p.text && Math.abs(q.x - p.x) < p.size * 0.15));
  }
  return out;
}

/** Whether a line drawn down the page passes this line of text. */
const passes = (r: Rule, line: Line): boolean => r.from < line.y - line.size * 0.3 && r.to > line.y - line.size * 0.4;

/**
 * Where the lines leave a gap at the same place all the way down. Some may
 * reach across it: a name that's too long for its cell, or a line that isn't
 * part of the table. One as wide as a space can be there by chance.
 */
function gapsDown(lines: Line[], narrowest: number): Divider[] {
  const most = lines.length < 6 ? 0 : Math.max(1, Math.floor(lines.length * 0.08));
  const covered = ({ pieces }: Line) => {
    const spans: Array<{ x: number; end: number }> = [];
    for (const { x, end } of pieces) {
      const last = spans[spans.length - 1];
      if (last && x <= last.end) last.end = Math.max(last.end, end);
      else spans.push({ x, end });
    }
    return spans;
  };
  const edges = lines
    .flatMap((l) => covered(l).flatMap(({ x, end }) => [{ at: x, by: 1 }, { at: end, by: -1 }]))
    .sort((a, b) => a.at - b.at || b.by - a.by);
  const out: Divider[] = [];
  let depth = 0;
  edges.forEach(({ at, by }, i) => {
    depth += by;
    const next = edges[i + 1]?.at;
    if (next === undefined || depth > most || next <= at) return;
    const last = out[out.length - 1];
    if (last && last.to >= at) last.to = next;
    else out.push({ from: at, to: next, isGap: true, rules: [] });
  });
  return out.filter(({ from, to }) => to - from >= narrowest && count(lines, (l) => l.pieces[0].end <= from + 0.01) > most && count(lines, (l) => l.pieces[l.pieces.length - 1].x >= to - 0.01) > most);
}

/** What keeps the columns of these lines apart, from left to right. */
function dividers(lines: Line[], down: Rule[], writesSpaces: boolean): Divider[] {
  const table = lines.filter((l) => l.pieces.length > 1);
  const out = gapsDown(table, writesSpaces ? 0 : median(table.map((l) => l.size)) * 0.3);
  const drawn: Divider[] = [];
  for (const r of [...down].sort((a, b) => a.at - b.at)) {
    const last = drawn[drawn.length - 1];
    if (last && r.at - last.to < 2) {
      last.to = r.at;
      last.rules.push(r);
    } else drawn.push({ from: r.at, to: r.at, isGap: false, rules: [r] });
  }
  for (const d of drawn) {
    const passed = count(table, (l) => d.rules.some((r) => passes(r, l)));
    if (passed < Math.min(2, table.length) || passed < table.length / 4) continue;
    const gap = out.find((g) => g.from <= d.to + 1 && g.to >= d.from - 1);
    if (gap) gap.rules.push(...d.rules);
    else out.push(d);
  }
  return out.sort((a, b) => a.from - b.from);
}

/** The pieces of a line as cells. */
function cellsOf(line: Line, by: Divider[], writesSpaces: boolean): Cell[] {
  const out: Cell[] = [];
  line.pieces.forEach((p, i) => {
    const before = line.pieces[i - 1];
    const slack = line.size * 0.06;
    const isApart = () => {
      if (by.some((d) => d.rules.some((r) => passes(r, line) && r.at > before.x && r.at <= p.x + slack))) return true;
      if (p.x - before.end >= p.size * (writesSpaces ? CLOSE : 0.6)) return true;
      return by.some((d) => before.x < d.from && p.x >= d.to - slack);
    };
    if (i === 0 || isApart()) out.push({ text: p.text, x: p.x, end: p.end });
    else {
      const cell = out[out.length - 1];
      cell.text += (p.x - before.end >= p.size * CLOSE ? " " : "") + p.text;
      cell.end = Math.max(cell.end, p.end);
    }
  });
  return out;
}

/** The column of each cell: how many dividers stand to its left. */
function columnsOf(cells: Cell[], line: Line, by: Divider[]): number[] {
  // (A line that's drawn somewhere else on the page keeps other columns apart.)
  const here = by.filter((d) => d.isGap || d.rules.some((r) => passes(r, line)));
  const columns = [undefined, ...here].map((d, i) => ({ at: d ? by.indexOf(d) + 1 : 0, from: d ? d.to : -Infinity, to: here[i]?.from ?? Infinity }));
  const slack = line.size * 0.06;
  const out: number[] = [];
  for (const c of cells) {
    let column = columns.find((k) => c.x >= k.from - slack && c.x <= k.to + slack);
    if (!column) {
      // It starts between two: a heading that's wider than what's under it, say.
      const shared = columns.map((k) => Math.min(c.end, k.to) - Math.max(c.x, k.from));
      column = columns[shared.indexOf(Math.max(...shared))];
    }
    out.push(Math.max(column.at, (out[out.length - 1] ?? -1) + 1));
  }
  return out;
}

/** Whether a line isn't part of the table: its text runs on across what keeps the columns apart. */
function isTitle(cells: Cell[], line: Line, by: Divider[]): boolean {
  const within = by.filter((d) => d.from > line.pieces[0].x && d.to < line.pieces[line.pieces.length - 1].end);
  const crossed = count(within, (d) => cells.some((c) => c.x < d.from - 0.5 && c.end > d.to + 0.5));
  return crossed > within.length / 3;
}

/** Text that went on to a second line in its cell: at a space, after a hyphen, or in the middle of a name that's too long for it. */
function joined(a: string | undefined, b: string | undefined): string | undefined {
  if (!a || !b) return a ?? b;
  const isCut = /\S-$/.test(a) || (/\p{Ll}$/u.test(a) && /^\p{Ll}/u.test(b) && !isPrefix(b.split(" ")[0]));
  return a + (isCut ? "" : " ") + b;
}

/** Which lines go on with the one above: together they're one row. */
function goOn(lines: Line[], rows: Row[], titles: boolean[], across: Rule[]): boolean[] {
  const filled = rows.map((r) => count(r, (c) => c !== undefined));
  const full = Math.max(...filled);
  const main = lines.filter((_, i) => !titles[i] && filled[i] > 1 && filled[i] >= full - 1);
  const pitch = median(main.slice(1).map((l, i) => l.y - main[i].y));

  // Between the same two drawn lines is one row, if that's how the table is drawn: not if there's just a line round all of it.
  const band = lines.map((l, i) => {
    const [x, y] = [l.pieces[0].x, l.y - l.size * 0.35];
    const at = across.filter((r) => r.from <= x + 1 && r.to >= x - 1).map((r) => r.at);
    const [top, bottom] = [Math.max(...at.filter((a) => a <= y)), Math.min(...at.filter((a) => a > y))];
    return titles[i] || !Number.isFinite(top) || !Number.isFinite(bottom) ? null : `${top.toFixed(0)}|${bottom.toFixed(0)}`;
  });
  const banded = band.filter((b) => b !== null);
  const isBanded = new Set(banded).size > 1 && new Set(banded).size >= banded.length * 0.45;

  /** Whether what's on line `i` can be the rest of what's on line `of`: under it, or over it. */
  const isRest = (i: number, of: number) =>
    !!rows[of] && filled[i] < filled[of] && rows[i].every((c, k) => c === undefined || rows[of][k] !== undefined) && Math.abs(lines[of].y - lines[i].y) < Math.min(lines[i].size * 1.45, pitch * 0.85);
  return lines.map((l, i) => {
    if (i === 0 || titles[i] || titles[i - 1]) return false;
    if (isBanded && band[i] !== null && band[i - 1] !== null) return band[i] === band[i - 1];
    const up = l.y - lines[i - 1].y;
    if (up < l.size * 0.95) return true;
    if (isRest(i, i - 1)) return !(isRest(i, i + 1) && lines[i + 1].y - l.y < up);
    return isRest(i - 1, i) && !isRest(i - 1, i - 2);
  });
}

/** The rows of a page from its top, each with its cells by column; and what keeps the columns apart. */
function pageRows(lines: Line[], page: PdfPage, writesSpaces: boolean, last: Divider[]): { rows: string[][]; by: Divider[] } {
  const found = dividers(lines, page.down, writesSpaces);
  const lay = (by: Divider[]) => {
    const cells = lines.map((l) => cellsOf(l, by, writesSpaces));
    const titles = lines.map((l, i) => isTitle(cells[i], l, by));
    // (A title's text isn't cut where a column happens to end.)
    lines.forEach((l, i) => titles[i] && (cells[i] = cellsOf(l, [], writesSpaces)));
    const rows = lines.map((l, i): Row => {
      const at = columnsOf(cells[i], l, by);
      const row: Row = [];
      cells[i].forEach((c, k) => (row[at[k]] = c.text));
      return Array.from(row, (c) => c);
    });
    return { by, titles, rows };
  };
  let laid = lay(found);
  // A last page with a few rows says little about its columns: they're those of the page before, if that's how the rows are.
  if (last.length > found.length && lines.length < 8 && !found.some((d) => d.rules.length)) {
    const as = lay(last);
    if (count(as.titles, (t) => t) <= count(laid.titles, (t) => t)) laid = as;
  }
  const { by, titles, rows } = laid;
  const more = goOn(lines, rows, titles, page.across);
  const out: Row[] = [];
  rows.forEach((row, i) => {
    if (!more[i]) out.push(row);
    else {
      const to = out[out.length - 1];
      row.forEach((c, k) => (to[k] = joined(to[k], c)));
    }
  });
  // (Every row as wide as the page has columns, so that the next page can be seen to go on with them.)
  const width = Math.max(by.length + 1, ...out.map((r) => r.length));
  return { rows: out.map((r) => Array.from({ length: width }, (_, k) => r[k] ?? "")), by };
}

/** The rows of every page, each with its cells by column. */
export function pdfRows(pages: PdfPage[]): string[][][] {
  // Most PDFs write the spaces between words, but some only leave a gap.
  const writesSpaces = pages.some((page) => page.pieces.some((p) => p.text.includes(" ")));
  let last: Divider[] = [];
  return pages.map((page) => {
    if (page.pieces.length === 0) return [];
    const { rows, by } = pageRows(linesOf(page.pieces), page, writesSpaces, last);
    last = by;
    return rows;
  });
}
