// Joining two versions of a data file: the one in this computer's copy
// ("ours", changed while Google Drive was away) and the one in the data folder
// ("theirs", possibly changed on another computer meanwhile), against the
// version both started from ("base"). A 3-way merge: whatever only one side
// changed is kept; where both changed the same thing, this computer wins (the
// teacher's choice) and the clash is reported. Running it again on its own
// output changes nothing, so a join that was interrupted can simply re-run.

import Papa from "papaparse";
import { delimiterOf, stringifyCsv } from "./csv";
import { asSaved } from "./dataRows";
import { fmtDecimal } from "./format";
import { MergeRule, NumberedColumns, mergeRuleFor, parseClassMd, serializeClassMd } from "./repo";
import { dateTimeInZone } from "./time";
import type { ClassInfo } from "./types";

/** Something both sides changed differently; this computer's version was kept. */
export interface Clash {
  /** The row's key, e.g. "2026-03-10, s-abc", which clashes.ts puts in words; "" for a whole file. */
  what: string;
  /** What each side has; both "" when there's no more to say than that they differ. */
  ours: string;
  theirs: string;
  /** In a file with rows: the row, and the columns that differ if it has more than one value. */
  row?: Row;
  columns?: string[];
  /** The other computer's version stands, for once. */
  keptTheirs?: boolean;
  /** It's about one student (clashes.ts). */
  student?: boolean;
}

export type MergeResult =
  | { status: "merged"; text: string; clashes: Clash[] }
  /** Not joined automatically: both versions are kept for the teacher to check. */
  | { status: "refused"; reason: string };

type Row = Record<string, string>;

interface Table {
  columns: string[];
  rows: Row[];
}

/** `rel`: which file it is, as one that Excel saved is read by its columns. */
function parseTable(rel: string, text: string): Table | string {
  if (!text.trim()) return { columns: [], rows: [] };
  const result = Papa.parse<Row>(text, { header: true, delimiter: delimiterOf(text), skipEmptyLines: "greedy", transformHeader: (h) => h.trim() });
  if (result.errors.length > 0) return result.errors[0].message;
  return { columns: result.meta.fields ?? [], rows: asSaved(rel, result.data) };
}

/** Values compare the way the app reads them: trimmed, and 1.50 the same as 1.5. */
function norm(v: string | undefined): string {
  const t = (v ?? "").trim();
  return /^-?\d+(\.\d+)?$/.test(t) ? String(Number(t)) : t;
}

const sameRow = (a: Row | undefined, b: Row | undefined, columns: string[]) =>
  a === undefined || b === undefined ? a === b : columns.every((c) => norm(a[c]) === norm(b[c]));

const keyOf = (row: Row, key: string[]) => key.map((k) => norm(row[k])).join("\u0000");

function index(rows: Row[], key: (row: Row) => string): Map<string, Row> {
  const m = new Map<string, Row>();
  // The first row for a key wins, as the app's own lookups do.
  for (const r of rows) if (!m.has(key(r))) m.set(key(r), r);
  return m;
}

/** Where a mark's question stands: its test and its number there. */
const placeOf = ({ test, number }: NumberedColumns) => (r: Row) => `${norm(r[test])}|${norm(r[number])}`;

/**
 * Whether a row's question is matched by its id rather than its number. A mark
 * then stays with its question when the other computer took out one before it.
 * It goes by number throughout a test where an older version, which drops the
 * ids, saved one of the versions: some number has an id in one, but not in another.
 */
function matchedById(columns: NumberedColumns, versions: Table[]): (row: Row) => boolean {
  const { test, number, id } = columns;
  const place = placeOf(columns);
  const rows = versions.flatMap((v) => v.rows);
  const withId = new Set(rows.filter((r) => norm(r[id])).map(place));
  const byNumber = new Set(rows.filter((r) => !norm(r[id]) && withId.has(place(r))).map((r) => norm(r[test])));
  // A row with no number (its question isn't in the test) only has its id to go by.
  return (row) => norm(row[id]) !== "" && (!byNumber.has(norm(row[test])) || !norm(row[number]));
}

/**
 * The base's rows, with an id for those without: saved before questions had
 * ids, or by an older version since. If a test's questions are all where they
 * were, both versions have the same id at each number, and that is the row's.
 * If not, the ids were given since, and a question's first id is its number
 * (withQuestionIds).
 */
function withBaseIds(columns: NumberedColumns, [base, ...versions]: Table[]): Row[] {
  const { test, number, id } = columns;
  const place = placeOf(columns);
  const [ours, theirs] = versions.map((v) => new Map(v.rows.map((r) => [place(r), norm(r[id])])));
  const moved = new Set<string>();
  for (const r of base.rows) {
    if (!ours.has(place(r)) || ours.get(place(r)) !== theirs.get(place(r))) moved.add(norm(r[test]));
  }
  return base.rows.map((r) => {
    const [o, t] = [ours, theirs].map((ids) => ids.get(place(r)));
    // No id at its number in a version either: it goes by that number (matchedById).
    if (norm(r[id]) || o === "" || t === "") return r;
    return { ...r, [id]: moved.has(norm(r[test])) ? norm(r[number]) : (o ?? "") };
  });
}

/** The base table, or none (a file new on both sides starts from nothing). */
function tables(rel: string, base: string | null, ours: string, theirs: string): [Table, Table, Table] | string {
  const parsed = [base ?? "", ours, theirs].map((text) => parseTable(rel, text));
  for (const [i, t] of parsed.entries()) {
    if (typeof t === "string") return `${["the starting", "this computer's", "the data folder's"][i]} version can't be read (${t})`;
  }
  const [b, o, t] = parsed as Table[];
  // An emptied file on Drive while rows existed looks like a half-synced or
  // damaged file, not a deliberate edit: leave it for the teacher.
  if (b.rows.length > 0 && t.rows.length === 0) return "the data folder's version is empty";
  return [b, o, t];
}

/** Columns to write: the rule's, then any extra ones either side has (a newer app's), theirs first. */
function outputColumns(ruleColumns: string[], o: Table, t: Table): string[] {
  const out = [...ruleColumns];
  for (const c of [...t.columns, ...o.columns]) if (!out.includes(c)) out.push(c);
  return out;
}

/** A value as the app shows it: a mark with a decimal comma, a time in the teacher's zone. */
export function inWords(value: string): string {
  if (/^-?\d+\.\d+$/.test(value)) return fmtDecimal(Number(value));
  return /^\d{4}-\d\d-\d\dT[\d:.]+Z$/.test(value) ? dateTimeInZone(value) : value;
}

function describe(row: Row | undefined, columns: string[]): string {
  if (row === undefined) return "(removed)";
  return columns.map((c) => inWords(row[c] ?? "")).filter(Boolean).join(", ") || "(none)";
}

/** A row joined value by value. Where both changed one, it's this computer's, and a clash. */
function joinValues([base, ours, theirs]: Array<Row | undefined>, columns: string[], clash: (columns: string[]) => void): Row {
  const row: Row = { ...(theirs ?? ours) };
  for (const c of columns) {
    const [b, o, t] = [base, ours, theirs].map((r) => norm(r?.[c]));
    row[c] = (o === b ? theirs : ours)?.[c] ?? "";
    if (o !== b && t !== b && o !== t) clash([c]);
  }
  return row;
}

function mergeKeyed(rule: Extract<MergeRule, { kind: "keyed" }>, rel: string, base: string | null, ours: string, theirs: string): MergeResult {
  const parsed = tables(rel, base, ours, theirs);
  if (typeof parsed === "string") return { status: "refused", reason: parsed };
  const [, o, t] = parsed;
  const numbered = rule.numbered;
  const b = numbered ? { ...parsed[0], rows: withBaseIds(numbered, parsed) } : parsed[0];
  const byId = numbered ? matchedById(numbered, [b, o, t]) : () => false;
  const key = (row: Row) =>
    keyOf(numbered && byId(row) ? { ...row, [numbered.number]: `id ${norm(row[numbered.id])}` } : row, rule.key);
  // The row's values. A question that moved up, or was given its id, hasn't changed its mark.
  const values = rule.columns.filter((c) => !rule.key.includes(c) && !rule.ignore?.includes(c) && c !== numbered?.id);
  const [bi, oi, ti] = [b, o, t].map((x) => index(x.rows, key));
  const clashes: Clash[] = [];
  const out: Row[] = [];
  const decide = (k: string): Row | undefined => {
    const [br, or, tr] = [bi.get(k), oi.get(k), ti.get(k)];
    if (sameRow(or, br, values)) return tr;
    if (sameRow(tr, br, values)) return or;
    if (sameRow(or, tr, values)) return or;
    const either = (tr ?? or)!;
    const clash = (columns: string[]) =>
      clashes.push({
        what: rule.key.map((c) => either[c] ?? "").join(", "),
        ours: describe(or, columns),
        theirs: describe(tr, columns),
        row: either,
        columns: values.length > 1 ? columns : undefined,
      });
    // Taken out on one side, a row goes or stays as a whole, unless that only means its values were cleared.
    if (!rule.separate || (!rule.noBlankRows && !(or && tr))) {
      clash(values.filter((c) => norm(or?.[c]) !== norm(tr?.[c])));
      return or;
    }
    const row = joinValues([br, or, tr], values, clash);
    return values.some((c) => norm(row[c])) ? row : undefined;
  };
  // The data folder's order first, then rows only this computer has.
  const keys = [...ti.keys(), ...[...oi.keys()].filter((k) => !ti.has(k))];
  for (const k of keys) {
    const row = decide(k);
    // Matched by its number, it is that question's now, whichever id it had.
    if (row) out.push(numbered && !byId(row) ? { ...row, [numbered.id]: "" } : row);
  }
  return { status: "merged", text: stringifyCsv(out, outputColumns(rule.columns, o, t)), clashes };
}

/**
 * A test's questions, changed on both computers, joined one by one. They are
 * matched by their ids. One taken out on either computer stays out: its marks
 * went with it, so it would come back blank for the whole class. Null when the
 * versions can't be compared like this: the test was set up on both, or an
 * older version, which drops the ids, saved one of them. Also when no question
 * would be left.
 */
function joinQuestions(columns: string[], { test, number, id }: NumberedColumns, versions: Array<Row[] | undefined>): { rows: Row[]; clashes: Clash[] } | null {
  const [base, ours, theirs] = versions.map((rows = [], i) => {
    // The starting version can be from before questions had ids: each got its number (withQuestionIds).
    const idOf = (r: Row) => norm(r[id]) || (i === 0 ? norm(r[number]) : "");
    const inOrder = [...rows].sort((a, b) => Number(a[number]) - Number(b[number]));
    const questions = new Map(inOrder.filter((r) => idOf(r) && norm(r[number])).map((r) => [idOf(r), r]));
    return questions.size === rows.length ? questions : new Map<string, Row>();
  });
  if ([base, ours, theirs].some((questions) => questions.size === 0)) return null;
  const values = columns.filter((c) => ![test, number, id].includes(c));
  const rows: Row[] = [];
  const clashes: Clash[] = [];
  // The data folder's order first, then questions only this computer has.
  for (const k of new Set([...theirs.keys(), ...ours.keys()])) {
    const [b, o, t] = [base, ours, theirs].map((questions) => questions.get(k));
    const either = (o ?? t)!;
    const clash = (differ: string[]): Clash => ({
      what: either[test],
      ours: describe(o, differ),
      theirs: describe(t, differ),
      row: { ...either, [number]: (b ?? either)[number] },
    });
    if (o && t) rows.push(joinValues([b, o, t], values, (differ) => clashes.push({ ...clash(differ), columns: differ })));
    else if (!b) rows.push(either);
    else if (!sameRow(either, b, values)) clashes.push(o ? { ...clash(values), keptTheirs: true } : clash(values));
  }
  return rows.length > 0 ? { rows: rows.map((r, i) => ({ ...r, [number]: String(i + 1) })), clashes } : null;
}

function mergeGrouped(rule: Extract<MergeRule, { kind: "grouped" }>, rel: string, base: string | null, ours: string, theirs: string): MergeResult {
  const parsed = tables(rel, base, ours, theirs);
  if (typeof parsed === "string") return { status: "refused", reason: parsed };
  const [b, o, t] = parsed;
  const groups = (x: Table) => {
    const m = new Map<string, Row[]>();
    for (const r of x.rows) {
      const g = keyOf(r, rule.group);
      m.set(g, [...(m.get(g) ?? []), r]);
    }
    return m;
  };
  // Questions given their ids haven't changed: each got its number (withQuestionIds).
  const value = (r: Row, c: string) => norm(r[c]) || (c === rule.numbered?.id ? norm(r[rule.numbered.number]) : "");
  const sig = (rows: Row[] | undefined) =>
    rows === undefined ? undefined : JSON.stringify(rows.map((r) => rule.columns.map((c) => value(r, c))));
  const size = (rows: Row[] | undefined) => {
    if (rows === undefined) return "(removed)";
    return rule.each ? `${rows.length} ${rule.each}${rows.length === 1 ? "" : "s"}` : "changed";
  };
  const [bg, og, tg] = [b, o, t].map(groups);
  const clashes: Clash[] = [];
  const out: Row[] = [];
  const keys = [...tg.keys(), ...[...og.keys()].filter((k) => !tg.has(k))];
  for (const k of keys) {
    const [bs, os, ts] = [sig(bg.get(k)), sig(og.get(k)), sig(tg.get(k))];
    let rows: Row[] | undefined;
    if (os === bs) rows = tg.get(k);
    else if (ts === bs) rows = og.get(k);
    else if (os === ts) rows = og.get(k);
    else {
      const joined = rule.numbered && joinQuestions(rule.columns, rule.numbered, [bg, og, tg].map((side) => side.get(k)));
      rows = joined ? joined.rows : og.get(k);
      if (joined) clashes.push(...joined.clashes);
      else {
        const [first] = (og.get(k) ?? tg.get(k))!;
        // Of a whole test, not of its first question.
        const row = rule.numbered ? Object.fromEntries(rule.group.map((c) => [c, first[c] ?? ""])) : first;
        const [ours, theirs] = [og, tg].map((side) => size(side.get(k)));
        clashes.push({ what: rule.group.map((c) => row[c] ?? "").join(", "), ...(ours === theirs ? { ours: "", theirs: "" } : { ours, theirs }), row });
      }
    }
    if (rows) out.push(...rows);
  }
  return { status: "merged", text: stringifyCsv(out, outputColumns(rule.columns, o, t)), clashes };
}

const sameText = (a: string | null, b: string | null) =>
  a === null || b === null ? a === b : a.replace(/\r\n/g, "\n").trimEnd() === b.replace(/\r\n/g, "\n").trimEnd();

function mergeWhole(base: string | null, ours: string, theirs: string): MergeResult {
  if (sameText(ours, base) || sameText(ours, theirs)) return { status: "merged", text: theirs, clashes: [] };
  if (sameText(theirs, base)) return { status: "merged", text: ours, clashes: [] };
  return { status: "merged", text: ours, clashes: [{ what: "", ours: "", theirs: "" }] };
}

const CLASS_FIELDS: Array<keyof ClassInfo> = ["year", "subject", "room", "archived", "color", "layout", "notes"];

function mergeClassMd(rel: string, base: string | null, ours: string, theirs: string): MergeResult {
  const name = rel.split("/")[1] ?? "";
  const [b, o, t] = [base ?? "", ours, theirs].map((x) => parseClassMd(name, x));
  const merged: ClassInfo = { ...t };
  const clashes: Clash[] = [];
  for (const f of CLASS_FIELDS) {
    const [bv, ov, tv] = [String(b[f]), String(o[f]), String(t[f])];
    if (ov === bv) continue;
    (merged as unknown as Record<string, unknown>)[f] = o[f];
    if (tv !== bv && tv !== ov) clashes.push({ what: `class ${f === "layout" ? "shared room" : f}`, ours: ov, theirs: tv });
  }
  return { status: "merged", text: serializeClassMd(merged), clashes };
}

/**
 * Join a file's three versions. `rel` is its path in the data folder (forward
 * slashes), which picks the rule; `base` is null when the file didn't exist
 * when the two copies parted.
 */
export function mergeFile(rel: string, base: string | null, ours: string, theirs: string): MergeResult {
  const rule = mergeRuleFor(rel);
  switch (rule.kind) {
    case "keyed":
      return mergeKeyed(rule, rel, base, ours, theirs);
    case "grouped":
      return mergeGrouped(rule, rel, base, ours, theirs);
    case "classMd":
      return mergeClassMd(rel, base, ours, theirs);
    case "whole":
      return mergeWhole(base, ours, theirs);
  }
}
