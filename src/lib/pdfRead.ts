// The texts of a PDF, each with its place on the page, and the lines drawn
// between them (pdfTable.ts makes rows and columns of them). Mozilla's pdf.js
// reads the file, here on this computer; it's only loaded once somebody picks
// a PDF.
//
// pdf.js can give the text of a page itself, but then joins cells that stand
// close together ("20451 Adams"). So the places are worked out here from what
// the page draws, letter by letter.

import type { PDFPageProxy } from "pdfjs-dist";

/** Text that was written in one go: a cell, or a part of one. */
export interface Piece {
  text: string;
  /** Where it starts and ends, from the left of the page. */
  x: number;
  end: number;
  /** The line that it stands on, from the top of the page. */
  y: number;
  /** The height of its letters. */
  size: number;
}

/** A line drawn on the page: across it at `at` from the top, or down it at `at` from the left. */
export interface Rule {
  at: number;
  from: number;
  to: number;
}

export interface PdfPage {
  pieces: Piece[];
  across: Rule[];
  down: Rule[];
}

/** Letters nearer than this, as a part of their height, belong together. */
export const CLOSE = 0.12;
/** A line shorter than this isn't one of a table's. */
const SHORT = 5;

type Matrix = number[];

const IDENTITY: Matrix = [1, 0, 0, 1, 0, 0];

/** What `m` does, followed by what `by` does. */
const times = (m: Matrix, by: Matrix): Matrix => [
  m[0] * by[0] + m[1] * by[2],
  m[0] * by[1] + m[1] * by[3],
  m[2] * by[0] + m[3] * by[2],
  m[2] * by[1] + m[3] * by[3],
  m[4] * by[0] + m[5] * by[2] + by[4],
  m[4] * by[1] + m[5] * by[3] + by[5],
];

interface Glyph {
  unicode: string;
  width: number;
}

async function loadPdfJs() {
  const [lib, worker] = await Promise.all([import("pdfjs-dist/legacy/build/pdf.mjs"), import("pdfjs-dist/legacy/build/pdf.worker.min.mjs?url")]);
  // (Without workers, as in the tests, it reads in the same thread.)
  if (typeof Worker !== "undefined") lib.GlobalWorkerOptions.workerSrc = worker.default;
  return lib;
}

/** What stands on every page of a PDF. */
export async function readPdfPages(bytes: Uint8Array): Promise<PdfPage[]> {
  const lib = await loadPdfJs();
  // (It takes the bytes over: a copy, so that the caller still has them.)
  const loading = lib.getDocument({ data: bytes.slice(), verbosity: 0, useWasm: false, stopAtErrors: false });
  try {
    const doc = await loading.promise;
    const pages: PdfPage[] = [];
    for (let n = 1; n <= doc.numPages; n++) {
      const page = await doc.getPage(n);
      pages.push(await readPage(page, lib.OPS));
      page.cleanup();
    }
    return pages;
  } catch (e) {
    if (e instanceof Error && e.name === "PasswordException") throw new Error("it's locked with a password");
    if (e instanceof Error && e.name === "InvalidPDFException") throw new Error("it's damaged, or not a PDF");
    throw e;
  } finally {
    void loading.destroy();
  }
}

async function readPage(page: PDFPageProxy, OPS: Record<string, number>): Promise<PdfPage> {
  const list = await page.getOperatorList({ annotationMode: 0 });
  const pieces: Piece[] = [];
  const across: Rule[] = [];
  const down: Rule[] = [];
  /** What the next letter may belong to. */
  let piece: Piece | null = null;
  /** Where the text stopped, and what came since the last letter: a space, a gap, or the page saying where to go on. */
  let stop = { x: NaN, y: NaN };
  let [hasSpace, hasGap, isPlaced] = [false, false, false];

  // (The page's own way round is in the viewport: y goes down from its top.)
  let page2: Matrix = [...page.getViewport({ scale: 1 }).transform];
  let state = { font: null as { fontMatrix?: number[]; vertical?: boolean } | null, size: 0, chars: 0, words: 0, scale: 1, leading: 0, rise: 0 };
  const saved: Array<{ page2: Matrix; state: typeof state }> = [];
  let text: Matrix = IDENTITY;
  let [x, y, lineX, lineY] = [0, 0, 0, 0];

  const setFont = (name: string, size: number) => {
    state.font = page.commonObjs.has(name) ? (page.commonObjs.get(name) as typeof state.font) : null;
    state.size = size;
  };
  const move = (dx: number, dy: number) => {
    x = lineX += dx;
    y = lineY += dy;
    isPlaced = true;
  };
  const start = (matrix: Matrix) => {
    text = matrix;
    x = y = lineX = lineY = 0;
    isPlaced = true;
  };
  const save = () => saved.push({ page2, state: { ...state } });
  const restore = () => {
    const last = saved.pop();
    if (last) ({ page2, state } = last);
  };

  const show = (glyphs: Array<Glyph | number | null>) => {
    const toPage = times(text, page2);
    // Text that's turned (a heading up the side of a column) isn't part of a row.
    const isLevel = Math.abs(toPage[1]) < Math.abs(toPage[0]) / 10 && toPage[0] * state.size > 0 && !state.font?.vertical;
    const unit = state.size * (state.font?.fontMatrix?.[0] ?? 0.001);
    const at = (dx: number) => toPage[0] * (x + dx) + toPage[2] * (y + state.rise) + toPage[4];
    const size = Math.abs(state.size * toPage[3]);
    for (const g of glyphs) {
      if (typeof g === "number") {
        x -= (g / 1000) * state.size * state.scale;
        continue;
      }
      if (!g) continue;
      const width = g.width * unit * state.scale;
      const spacing = (state.chars + (g.unicode === " " ? state.words : 0)) * state.scale;
      if (isLevel && size > 0) {
        const line = toPage[1] * x + toPage[3] * (y + state.rise) + toPage[5];
        // (NaN, at the start, is a gap too.)
        hasGap ||= !(Math.abs(line - stop.y) < size * 0.3 && Math.abs(at(0) - stop.x) < size * CLOSE);
        if (/^\s+$/.test(g.unicode)) hasSpace = true;
        // (Several spaces in a row set columns apart. And what's placed right behind other text can be the next cell.)
        else if (piece && !hasGap && (hasSpace ? at(0) - piece.end < size : !isPlaced)) {
          piece.text += (hasSpace ? " " : "") + g.unicode;
          piece.end = Math.max(piece.end, at(width));
          hasSpace = false;
        } else {
          piece = { text: g.unicode, x: at(0), end: at(width), y: line, size };
          pieces.push(piece);
          hasSpace = hasGap = false;
        }
        stop = { x: at(width + spacing), y: line };
        isPlaced = false;
      }
      x += width + spacing;
    }
  };

  /** Straight lines, and the sides of boxes: a table's lines are often drawn as very thin ones. */
  const draw = (path: ArrayLike<number>) => {
    const place = (i: number) => [page2[0] * path[i] + page2[2] * path[i + 1] + page2[4], page2[1] * path[i] + page2[3] * path[i + 1] + page2[5]];
    let [first, at] = [
      [0, 0],
      [0, 0],
    ];
    const to = (next: number[]) => {
      const [dx, dy] = [Math.abs(next[0] - at[0]), Math.abs(next[1] - at[1])];
      if (dy < 1 && dx > SHORT) across.push({ at: (at[1] + next[1]) / 2, from: Math.min(at[0], next[0]), to: Math.max(at[0], next[0]) });
      if (dx < 1 && dy > SHORT) down.push({ at: (at[0] + next[0]) / 2, from: Math.min(at[1], next[1]), to: Math.max(at[1], next[1]) });
      at = next;
    };
    for (let i = 0; i < path.length; ) {
      const kind = path[i];
      if (kind === 0) first = at = place(i + 1);
      else if (kind === 1) to(place(i + 1));
      else if (kind === 4) to(first);
      else at = place(i + (kind === 2 ? 5 : 3));
      i += [3, 3, 7, 5, 1][kind] ?? path.length;
    }
  };

  list.fnArray.forEach((op, i) => {
    const args = list.argsArray[i] as never[];
    const numbers = () => (typeof args[0] === "number" ? args : [...(args[0] as number[])]) as number[];
    if (op === OPS.save) save();
    else if (op === OPS.restore || op === OPS.paintFormXObjectEnd || op === OPS.endGroup) restore();
    else if (op === OPS.transform) page2 = times(numbers(), page2);
    else if (op === OPS.beginGroup) save();
    else if (op === OPS.paintFormXObjectBegin) {
      save();
      if (args[0]) page2 = times(numbers(), page2);
    } else if (op === OPS.setGState) {
      for (const [key, value] of args[0] as Array<[string, [string, number]]>) if (key === "Font") setFont(...value);
    } else if (op === OPS.beginText) start(IDENTITY);
    else if (op === OPS.setTextMatrix) start(numbers());
    else if (op === OPS.moveText) move(args[0], args[1]);
    else if (op === OPS.setLeadingMoveText) {
      state.leading = args[1];
      move(args[0], args[1]);
    } else if (op === OPS.nextLine) move(0, state.leading);
    else if (op === OPS.setLeading) state.leading = -args[0];
    else if (op === OPS.setCharSpacing) state.chars = args[0];
    else if (op === OPS.setWordSpacing) state.words = args[0];
    else if (op === OPS.setHScale) state.scale = args[0] / 100;
    else if (op === OPS.setTextRise) state.rise = args[0];
    else if (op === OPS.setFont) setFont(args[0], args[1]);
    else if (op === OPS.showText) show(args[0]);
    // (Not one that's only there to cut off what's drawn next.)
    else if (op === OPS.constructPath && args[0] !== OPS.endPath && args[1]?.[0]) draw(args[1][0]);
  });
  // (Joined letters, such as ﬁ, as the letters that they are.)
  return { pieces: pieces.map((p) => ({ ...p, text: p.text.normalize("NFKC").replace(/\u00ad/g, "-").trim() })).filter((p) => p.text), across, down };
}
