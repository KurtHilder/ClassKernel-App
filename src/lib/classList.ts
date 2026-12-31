// Finds the classes and their students in a list from somewhere else: a
// spreadsheet with a tab for each class, the pages of a PDF, or some pasted
// lines. Nothing is taken for granted: the headings can have many names or be
// missing, there can be titles, totals and empty columns, and the same class
// can go on over several pages.
//
// `readTables` finds the tables and guesses what their columns hold, once.
// `studentsIn` then reads them. The teacher can put the guess right in between
// (`Layout`), and single students afterwards.

import { aboutClass, classIn, classKey, gradeIn, isNoTitle, plain } from "./classTitles";
import { Columns, Field, areNames, genderOf, guessColumns, isClassHeadings, isDate, isHalfHeading, isHeadingRow, isLabel, isName, isNameAlone, isPrivate, isSchoolNumber, isYear, kindOf, nameColumns, share } from "./listColumns";
import { calledName, nameKey, splitName, tidyName, withCapitals } from "./names";
import { adamKey } from "./types";
import { ReadSheet } from "./xlsxRead";

/** A tab, a page of a PDF, or pasted text. */
export interface ListSheet extends ReadSheet {
  /** One page of several: a class can go on from the page before. */
  isPage?: boolean;
}

export interface ListTable {
  headings: string[];
  rows: Array<{ cells: string[]; /** Its place in the file, for messages: "10A PHSC, row 7". */ where: string }>;
  /** The class that a title above it, or its tab, names; "" if none does. */
  title: string;
  /** Its place on the list. */
  at: number;
}

/** Tables with the same columns: what the teacher puts right for one holds for all of them. */
export interface Layout extends Columns {
  headings: string[];
  tables: ListTable[];
}

/** A line of the list that isn't taken, and why not. */
export interface LeftOut {
  text: string;
  where: string;
  why: string;
}

/** What a list says about a class besides its students. */
export interface ClassDetails {
  name: string;
  grade: string;
  subject: string;
  room: string;
}

export interface ReadTables {
  layouts: Layout[];
  /** From a list of classes: ClassKernel's own workbook has one. */
  details: ClassDetails[];
  leftOut: LeftOut[];
}

interface Row {
  cells: string[];
  at: number;
}

const filledIn = (r: Row): string[] => r.cells.filter(Boolean);
const median = (values: number[]): number => [...values].sort((a, b) => a - b)[values.length >> 1] ?? 0;

// ---------- lines ----------

/** Where lists stand next to each other: the column that each of them starts at. */
function sideBySide(rows: Row[]): number[] | null {
  const top = rows.slice(0, 12);
  const headed = top.find((r) => isHeadingRow(r.cells));
  if (headed) {
    const labels = headed.cells.map((c) => (kindOf(c) ? plain(c) : ""));
    const first = labels.find((l) => l && labels.indexOf(l) !== labels.lastIndexOf(l));
    const starts = labels.flatMap((l, i) => (l && l === first ? [i] : []));
    const parts = starts.map((s, i) => headed.cells.slice(i === 0 ? 0 : s, starts[i + 1]));
    return parts.length > 1 && parts.every((p) => isHeadingRow(p) || isHalfHeading(p)) ? [0, ...starts.slice(1)] : null;
  }
  // Classes as headings, each with its names below.
  const classes = top.find((r) => filledIn(r).length > 1 && filledIn(r).every((c) => classIn(c) && c.length < 25 && !isName(c)));
  if (!classes) return null;
  const starts = classes.cells.flatMap((c, i) => (c ? [i] : []));
  const below = rows.slice(rows.indexOf(classes) + 1);
  return below.length > 0 && starts.every((s) => share(below.map((r) => r.cells[s] ?? ""), isName) > 0.7) ? [0, ...starts.slice(1)] : null;
}

/** "1 20451 Baker Ben Male 10C", all in one cell: copied from a PDF, say. */
function partsOfLine(line: string): { name: string; adam: string; gender: string; group: string } | null {
  let t = line.replace(/^\s*\d{1,3}\s*[.):-]?\s+(?=\S)/, "").trim();
  const out = { name: "", adam: "", gender: "", group: "" };
  const front = /^([A-Za-z]{0,3}\d{4,9})[\s,;:-]+(?=\p{L})/u.exec(t);
  if (front && !isYear(front[1])) {
    out.adam = front[1];
    t = t.slice(front[0].length);
  }
  for (;;) {
    const last = /[\s,;]+\(?([^\s()]+)\)?$/.exec(t);
    if (!last) break;
    const end = last[1];
    if (!out.group && !out.gender && /^(?:g|gr)?\d{1,2}[-.]?[A-Za-z]{0,3}\d?$/i.test(end) && gradeIn(end)) out.group = end;
    else if (!out.gender && /^(?:m|f|male|female|boy|girl)$/i.test(end) && t.split(/\s+/).length > 2) out.gender = end;
    else if (!out.adam && isSchoolNumber(end)) out.adam = end;
    else if (!isPrivate(end) && !isDate(end)) break;
    t = t.slice(0, last.index);
  }
  out.name = tidyName(t);
  return isNameAlone(t) ? out : null;
}

const hasNameInLine = (line: string): boolean => /\d/.test(line) && partsOfLine(line) !== null;

/** Lines that hold a whole row in one cell, with their parts in cells of their own. */
function inColumns(rows: Row[]): Pick<Found, "headings" | "rows"> {
  const parts = rows.map((r) => (filledIn(r).length === 1 ? partsOfLine(filledIn(r)[0]) : null));
  const has = (key: "adam" | "gender" | "group") => parts.filter((p) => p?.[key]).length > rows.length / 2;
  const columns = ([["adam", "Adam number"], ["gender", "Gender"], ["group", "Class"]] as const).filter(([key]) => has(key));
  if (columns.length === 0 || rows.some((r) => filledIn(r).length !== 1)) return { headings: [], rows };
  return {
    headings: ["Name", ...columns.map(([, heading]) => heading)],
    rows: rows.map((r, i) => ({ at: r.at, cells: [parts[i]?.name ?? filledIn(r)[0], ...columns.map(([key]) => parts[i]?.[key] ?? "")] })),
  };
}

/** Whether a line isn't about a student, among rows that mostly have `typical` cells filled in. */
function isText(row: Row, typical: number): boolean {
  const filled = filledIn(row);
  if (typical >= 3 && filled.length <= typical / 2) return !(filled.length >= 2 && filled.some(isName) && filled.some(isSchoolNumber));
  if (filled.length > 1) return !filled.some(isNameAlone);
  return !isNameAlone(filled[0]) && !hasNameInLine(filled[0]);
}

/** How a letter ends: with its writer's name, who isn't on the list. */
const isGoodbye = (row: Row): boolean => /^(?:(?:kind|warm|best|many)\s+)*(?:regards|wishes|thanks?(?: you)?|groete|groetnis)\b[^\p{L}]*$/iu.test(filledIn(row).join(" "));

/** What a line can name a class with: each of its cells, and all of it. Not one with totals. */
const titlesOf = (row: Row): string[] => {
  const cells = filledIn(row);
  return /^(?:total|totals|totaal|average|averages|gemiddeld|mean|median|count|aantal|max|min|maximum|minimum|highest|lowest)\b/i.test(cells[0]) ? [] : [...cells, cells.join(" ")];
};
const namesClass = (row: Row): boolean => titlesOf(row).some((t) => classIn(t));

// ---------- the tables of a sheet ----------

interface Found {
  /** The lines above it that aren't students, and the cells that they're made of. */
  titles: string[];
  headings: string[];
  rows: Row[];
}

interface SheetRead {
  found: Found[];
  text: Row[];
  details: ClassDetails[];
  /** What stands below the last table. */
  below: string[];
}

/** The tables of a sheet, and the lines that belong to none. `typical`: how many cells a student had filled in on the page before. */
function tablesIn(all: Row[], typical: number): SheetRead {
  const out: SheetRead = { found: [], text: [], details: [], below: [] };
  let titles: string[] = [];
  let headings: string[] = [];

  /** The rows under some headings. Above the first headings there are no students, unless they go on from the page before. */
  const readRows = (rows: Row[], isAbove: boolean) => {
    const mostly = Math.max(isAbove ? typical : 0, median(rows.filter((r) => filledIn(r).length > 1 || isNameAlone(filledIn(r)[0])).map((r) => filledIn(r).length)));
    const end = mostly > 1 ? -1 : rows.findIndex(isGoodbye);
    const at = nameColumns(headings);
    const isStudent = rows.map((r, k) => {
      if (isAbove && (typical === 0 || filledIn(r).length <= typical / 2)) return false;
      if (end >= 0 && k >= end) return false;
      // A surname and a first name are enough, whatever else is left open.
      if (at.first.some((first) => areNames(r.cells[at.last] ?? "", r.cells[first] ?? ""))) return true;
      if (isLabel(r.cells[at.last] ?? "")) return false;
      const [only, ...more] = filledIn(r);
      return !isText(r, mostly) && !(more.length === 0 && classIn(only) && !isName(only) && !hasNameInLine(only));
    });
    let body: Row[] = [];
    const close = () => {
      if (body.length > 0) {
        out.found.push({ titles, headings, rows: body });
        titles = [];
      }
      body = [];
    };
    rows.forEach((row, k) => {
      if (isStudent[k]) {
        body.push(row);
        return;
      }
      out.text.push(row);
      // A class's name starts a list of its own, and what's below a list stands above the next.
      if (k > isStudent.lastIndexOf(true) || namesClass(row)) close();
      if (body.length === 0) titles.push(...titlesOf(row));
    });
    close();
  };

  const isHead = (r: Row, above: string[] = []) => isClassHeadings(r.cells) || isHeadingRow(r.cells, above);
  // (With one heading that's known and one that isn't, there may only be titles above.)
  const first = all.findIndex((r, k) => isHead(r) || (isHalfHeading(r.cells) && all.slice(0, k).every((t) => filledIn(t).length === 1)));
  if (first !== 0) readRows(first < 0 ? all : all.slice(0, first), first > 0);
  for (let i = first; i >= 0 && i < all.length; ) {
    let next = i + 1;
    const isClasses = isClassHeadings(all[i].cells);
    headings = all[i].cells;
    // Headings on two lines: the lower ones say more.
    while (!isClasses && next < all.length && isHead(all[next], headings)) {
      const [upper, lower] = [headings, all[next++].cells];
      headings = Array.from({ length: Math.max(upper.length, lower.length) }, (_, k) => lower[k] || upper[k] || "");
    }
    const from = next;
    while (next < all.length && !isHead(all[next], headings)) next++;
    const rows = all.slice(from, next);
    if (isClasses) {
      const kinds = headings.map(kindOf);
      const cell = (r: Row, kind: "class" | "grade" | "subject" | "room") => r.cells[kinds.indexOf(kind)] ?? "";
      out.details.push(...rows.filter((r) => cell(r, "class")).map((r) => ({ name: cell(r, "class"), grade: cell(r, "grade"), subject: cell(r, "subject"), room: cell(r, "room") })));
    } else readRows(rows, false);
    i = next;
  }
  out.below = titles;
  return out;
}

/** The class that some lines name: the one nearest to the list, as short as it's written, and a whole grade only if there's nothing else. */
function classAmong(titles: string[]): string {
  const all = titles.map(classIn).filter(Boolean);
  const nearest = [...all].reverse().find((t) => !aboutClass(t).isGrade) ?? all[all.length - 1] ?? "";
  return all.filter((t) => nearest.includes(t) && aboutClass(t).isGrade === aboutClass(nearest).isGrade).reduce((a, b) => (b.length < a.length ? b : a), nearest);
}

// ---------- the whole list ----------

/** A class is no bigger than this: more students than that are several classes. */
const ONE_CLASS = 50;

/**
 * Finds the tables of a list. `known` has the names (`fullKey`) and `ids` the
 * ids of the students who are in ClassKernel already: they help to tell a
 * first name from a surname.
 */
export function readTables(sheets: ListSheet[], fileName = "", known: Set<string> = new Set(), ids: Set<string> = new Set()): ReadTables {
  const leftOut: LeftOut[] = [];
  const details: ClassDetails[] = [];
  /** Also as wide as they were, with the columns that nothing is in. */
  const tables: Array<ListTable & { wide: string[]; width: number }> = [];
  const parts = sheets.flatMap((sheet) => {
    const rows = sheet.rows.map((r, at) => ({ cells: Array.from(r, (c) => (c ?? "").replace(/\s+/g, " ").trim()), at })).filter((r) => r.cells.some(Boolean));
    const starts = sideBySide(rows) ?? [0];
    return starts.map((from, i) => ({ sheet, isPart: starts.length > 1, rows: rows.map((r) => ({ ...r, cells: r.cells.slice(from, starts[i + 1]) })).filter((r) => r.cells.some(Boolean)) }));
  });
  const isHeaded = parts.some((p) => p.rows.some((r) => isHeadingRow(r.cells)));
  const isOneSheet = new Set(parts.filter((p) => p.rows.length > 0).map((p) => p.sheet)).size < 2;
  let typical = 0;
  for (const { sheet, isPart, rows } of parts) {
    const place = isOneSheet && !sheet.isPage && isNoTitle(sheet.name) ? "" : sheet.name;
    const where = (r: Row) => [place, `row ${r.at + 1}`].filter(Boolean).join(", ");
    const say = (r: Row) => leftOut.push({ text: filledIn(r).join(" "), where: where(r), why: "isn't a student" });
    // Among sheets that have headings, one with just text explains them.
    if (isHeaded && !sheet.isPage && !rows.some((r) => isHeadingRow(r.cells) || isClassHeadings(r.cells)) && share(rows.map((r) => filledIn(r)[0]), isNameAlone) < 0.6) {
      if (rows.length > 0) leftOut.push({ text: filledIn(rows[0]).join(" "), where: place, why: "isn't a class list" });
      continue;
    }
    const read = tablesIn(rows, sheet.isPage ? typical : 0);
    details.push(...read.details);
    // (Not the lines that name the classes: those were used.)
    read.text.filter((r) => !namesClass(r)).forEach(say);
    read.found.forEach(({ titles, headings: own, rows: lines }, i) => {
      const isOnly = read.found.length === 1 && !isPart;
      const tab = sheet.isPage || isNoTitle(sheet.name) ? "" : classIn(sheet.name) || sheet.name.trim();
      const above = classAmong(titles);
      const title = (isOnly && classIn(tab)) || above || tab || (isOnly ? classAmong(read.below) : "");
      // A page without a title goes on with the class of the one before, and one without headings with its columns.
      const before = tables[tables.length - 1];
      const goesOn = !title && !!before && (i > 0 || !!sheet.isPage);
      const { headings: named, rows: body } = own.length === 0 ? inColumns(lines) : { headings: own, rows: lines };
      const width = body[0].cells.length;
      const wide = goesOn && own.length === 0 && before.width === width ? before.wide : named;
      const used = Array.from({ length: Math.max(wide.length, ...body.map((r) => r.cells.length)) }, (_, k) => k).filter((k) => wide[k] || body.some((r) => r.cells[k]));
      const headings = goesOn && wide.length === 0 && used.length === before.headings.length ? before.headings : used.map((k) => wide[k] ?? "");
      tables.push({ headings, rows: body.map((r) => ({ cells: used.map((k) => r.cells[k] ?? ""), where: where(r) })), title: goesOn ? before.title : title, at: tables.length, wide, width });
      typical = median(body.map((r) => filledIn(r).length));
    });
  }
  // One name above the first class is the teacher's.
  if (tables.length > 1 && !tables[0].title && tables[0].rows.length === 1 && !tables[0].headings.some(Boolean) && tables.slice(1).every((t) => t.title)) {
    const [{ rows }] = tables.splice(0, 1);
    leftOut.unshift({ text: rows[0].cells.join(" "), where: rows[0].where, why: "isn't a student" });
  }

  // Tables with the same columns are read the same way.
  const groups = new Map<string, ListTable[]>();
  for (const t of tables) {
    const key = t.headings.some(Boolean) ? t.headings.map(plain).join("|") : `${t.headings.length}`;
    groups.set(key, [...(groups.get(key) ?? []), t]);
  }
  const size = (title: string) => tables.filter((t) => t.title === title).reduce((n, t) => n + t.rows.length, 0);
  const layouts = [...groups.values()].map((all): Layout => {
    const columns = guessColumns(all[0].headings, all.flatMap((t) => t.rows.map((r) => r.cells)), known, ids);
    const at = columns.fields.indexOf("class");
    // Where every title names a class, a column says something else: the class that they're registered in.
    const isNamed = all.every((t) => gradeIn(t.title) && !aboutClass(t.title).isGrade && size(t.title) <= ONE_CLASS);
    if (at >= 0 && isNamed && !columns.fields.includes("id")) columns.fields[at] = "";
    if (at < 0 && columns.register >= 0 && all.every((t) => !t.title || (aboutClass(t.title).isGrade && size(t.title) > ONE_CLASS))) columns.fields[columns.register] = "class";
    return { ...columns, headings: all[0].headings, tables: all };
  });
  // The file's name, where nothing on the list says more.
  const file = fileName.replace(/\.\w{2,5}$/, "").replace(/_/g, " ");
  const named = isNoTitle(file) ? "" : classIn(file);
  if (tables.length > 0 && tables.every((t) => !t.title)) for (const t of tables) t.title = named;
  return { layouts, details, leftOut };
}

/** Several files as one list. Tables with the same columns stay together, for the teacher to put right in one go. */
export function joined(files: Array<{ name: string; read: ReadTables }>): ReadTables {
  const out: ReadTables = { layouts: [], details: [], leftOut: [] };
  let at = 0;
  for (const { name, read } of files) {
    const gist = (l: Layout) => JSON.stringify([l.headings, l.fields, l.order]);
    for (const l of read.layouts) {
      const tables = l.tables.map((t) => ({ ...t, at: t.at + at }));
      const same = out.layouts.find((o) => gist(o) === gist(l));
      if (same) Object.assign(same, { tables: [...same.tables, ...tables], isSure: same.isSure || l.isSure });
      else out.layouts.push({ ...l, tables });
    }
    at += read.layouts.reduce((n, l) => n + l.tables.length, 0);
    out.details.push(...read.details);
    out.leftOut.push(...read.leftOut.map((l) => (files.length > 1 ? { ...l, where: [name, l.where].filter(Boolean).join(", ") } : l)));
  }
  return out;
}

// ---------- the students ----------

/** A student as the list has them. */
export interface Listed {
  /** Which line of the list it is. */
  key: string;
  last: string;
  first: string;
  adamNo: string;
  gender: string;
  flags: string;
  notes: string;
  /** ClassKernel's own id, in a list that came from it. */
  id: string;
}

export interface FoundClass {
  /** Tells it from the others on the list. */
  key: string;
  /** As the list calls it; "" if it doesn't say. */
  title: string;
  grade: string;
  subject: string;
  room: string;
  students: Listed[];
}

/** Flags written as "SEN, Medical" or "SEN; Medical", as ClassKernel keeps them. */
export const flagsOf = (text: string): string =>
  text
    .split(/[;,]/)
    .map((f) => f.trim())
    .filter(Boolean)
    .join(";");

/** What a class column says, as the name of a class: "Class: 10A" is 10A, and so is "A" in grade 10. */
function classFrom(text: string, grade: string): string {
  const name = classIn(text) || text;
  return name && grade && !gradeIn(name) && /^[A-Za-z]\d?$/.test(name) ? `${gradeIn(grade) || grade}${name}` : name;
}

const isSame = (a: Listed, b: Listed): boolean => {
  if (a.id && b.id) return a.id === b.id;
  if (a.adamNo && b.adamNo) return adamKey(a.adamNo) === adamKey(b.adamNo);
  return nameKey(a.last) === nameKey(b.last) && nameKey(a.first) === nameKey(b.first) && nameKey(a.last + a.first) !== "";
};

/** The classes on a list with their students, in the order that they're on it. */
export function studentsIn({ layouts, details }: Pick<ReadTables, "layouts" | "details">): { classes: FoundClass[]; leftOut: LeftOut[]; isOwn: boolean } {
  const classes = new Map<string, FoundClass>();
  const leftOut: LeftOut[] = [];
  const classFor = (title: string, isExact: boolean): FoundClass => {
    const key = isExact ? title.toLowerCase() : `${classKey(title)}|${plain(aboutClass(title).subject)}|${aboutClass(title).forYear}`;
    const known = classes.get(key) ?? { key, title, grade: "", subject: "", room: "", students: [] };
    classes.set(key, known);
    return known;
  };
  // ClassKernel's own workbook: it has the names that the classes have.
  const isOwn = details.length > 0 || layouts.some((l) => l.fields.includes("id"));
  const tables = layouts.flatMap((layout) => layout.tables.map((table) => ({ table, layout }))).sort((a, b) => a.table.at - b.table.at);
  for (const { table, layout } of tables) {
    const { fields } = layout;
    const cell = (cells: string[], field: Field) => cells[fields.indexOf(field)] ?? "";
    // A class that's only written at its first student holds for those below it.
    const goesDown = fields.includes("class") && !!cell(table.rows[0].cells, "class") && table.rows.filter((r) => !cell(r.cells, "class")).length > table.rows.length / 2;
    const here = new Set<Listed>();
    let above = "";
    table.rows.forEach(({ cells, where }, i) => {
      const text = cells.filter(Boolean).join(" ");
      const whole = cell(cells, "name");
      const spare = fields.includes("first") ? layout.spare.filter((k) => !fields[k]).map((k) => cells[k] ?? "") : [];
      // (ClassKernel's own workbook has the names as they are to be.)
      const name = whole
        ? splitName(whole, layout.order)
        : isOwn
          ? { last: cell(cells, "last"), first: cell(cells, "first") }
          : { last: withCapitals(tidyName(cell(cells, "last"))), first: withCapitals(calledName([cell(cells, "first"), ...spare].map(tidyName).find(Boolean) ?? "")) };
      const id = cell(cells, "id");
      above = cell(cells, "class") || (goesDown ? above : "");
      if (!name.last && !name.first && !id) {
        // (Rows that only have a number are left open for new students.)
        if (/\p{L}{2}|\d{4}/u.test(text)) leftOut.push({ text, where, why: "has no name" });
        return;
      }
      const adamNo = cell(cells, "adam");
      const student: Listed = {
        key: `${table.at}.${i}`,
        last: whole ? withCapitals(name.last) : name.last,
        first: whole ? withCapitals(name.first) : name.first,
        adamNo: isPrivate(adamNo) || !/\d/.test(adamNo) ? "" : adamNo,
        gender: genderOf(cell(cells, "gender")),
        flags: flagsOf(cell(cells, "flags")),
        notes: cell(cells, "notes"),
        id,
      };
      const grade = cells[layout.grade] ?? "";
      const c = classFor(classFrom(above, grade) || table.title, isOwn);
      c.grade ||= gradeIn(grade);
      c.subject ||= cells[layout.subject] ?? "";
      const same = c.students.find((s) => isSame(s, student));
      if (same) {
        // Listed twice: what the one leaves out, the other may have. (On another tab too, it's a list of all the classes.)
        for (const k of ["adamNo", "gender", "flags", "notes", "id"] as const) same[k] ||= student[k];
        if (here.has(same)) leftOut.push({ text, where, why: "is on the list twice" });
      } else {
        c.students.push(student);
        here.add(student);
      }
    });
  }
  for (const d of details) {
    const c = classFor(d.name, isOwn);
    [c.grade, c.subject, c.room] = [d.grade || c.grade, d.subject || c.subject, d.room || c.room];
  }
  return { classes: [...classes.values()], leftOut, isOwn };
}
