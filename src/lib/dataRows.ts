// Reading the rows of a data file that may have been corrected in Excel. With
// South African settings Excel saves 12,5 for 12.5 and 2026/11/02 for
// 2026-11-02, and TRUE for true; and people type "a" or "Absent" for A. Here
// those become what the app itself would have saved, before anything else sees
// them: the app's own reading (repo.ts) and joining with another computer's
// version (merge.ts), which would otherwise take them for changes.
//
// What can't be read isn't guessed at. unreadableIn names each one, with the
// row it's in, so the teacher can put it right.

import Papa from "papaparse";
import { CsvRecord, delimiterOf, numOrNull, parseCsv } from "./csv";

interface Column {
  /** What the app saves for this value, or null if it can't be read. */
  read: (value: string) => string | null;
  /** What's wrong with one that can't be, and what the app goes by then. Left out: nothing is said of it. */
  problem?: string;
}

const number = (instead: string): Column => ({
  read: (value) => {
    const n = numOrNull(value);
    // As it stands if the app could have saved it: 1.50 is no change.
    return n === null ? null : Number.isFinite(Number(value)) ? value : String(n);
  },
  problem: `isn't a number, so ${instead}`,
});

const date = (instead: string): Column => ({
  read: (value) => {
    const [, y, m, d] = value.trim().match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/) ?? [];
    if (!y) return null;
    const day = `${y}-${m.padStart(2, "0")}-${d.padStart(2, "0")}`;
    // (30 February would become 2 March.)
    const at = new Date(`${day}T00:00:00Z`);
    return !Number.isNaN(at.getTime()) && at.toISOString().startsWith(day) ? day : null;
  },
  problem: `isn't a date like 2026-11-02, so ${instead}`,
});

/** A time of day: Excel can make 8:00, 08:00:00 or 1:15 PM of 08:00. */
const time = (instead: string): Column => ({
  read: (value) => {
    const [, h, m, half] = value.trim().match(/^(\d{1,2})[:.hH](\d\d)(?::\d\d)?(?:\s*([ap])\.?m\.?)?$/i) ?? [];
    if (!h) return null;
    const hour = half ? (Number(h) % 12) + (half.toLowerCase() === "p" ? 12 : 0) : Number(h);
    return hour < 24 && Number(m) < 60 ? `${String(hour).padStart(2, "0")}:${m}` : null;
  },
  problem: `isn't a time like 08:45, so ${instead}`,
});

const STATUSES: Record<string, string> = { p: "P", present: "P", a: "A", absent: "A", l: "L", late: "L", e: "E", excused: "E" };
const status: Column = {
  read: (value) => STATUSES[value.trim().toLowerCase()] ?? null,
  problem: "isn't P, A, L or E, so the student isn't marked for that day",
};

/** One of a few words, in any capitals. (Another one can be from a newer version of the app.) */
const oneOf = (...words: string[]): Column => ({
  read: (value) => words.find((w) => w.toLowerCase() === value.trim().toLowerCase()) ?? null,
});
const yesNo = oneOf("true", "false");

const zero = number("it counts as 0");
const blank = number("the mark is blank here");

/** The columns that Excel, or someone typing in it, can leave in another form, by the file's name. */
const COLUMNS: Record<string, Record<string, Column>> = {
  "assessment_questions.csv": { q_number: zero, marks: zero },
  "assessments.csv": {
    date: date("the test has no proper date"),
    total_marks: number("the test is out of 100 here"),
    question_count: number("it counts as 1"),
    weight: number("the weight is 1 here"),
    kind: oneOf("informal", "exam"),
  },
  "attendance.csv": { date: date("it isn't in the register of any day"), status },
  "bathroom.csv": { date: date("the trip isn't listed under a day") },
  "behaviour.csv": { points: zero },
  "behaviours.csv": { kind: oneOf("positive", "negative"), points: zero },
  "desks.csv": {
    shape: oneOf("single", "double", "group4", "group6", "teacher", "door", "window", "label"),
    x: zero,
    y: zero,
    w: number("the usual size is used"),
    h: number("the usual size is used"),
    rotation: zero,
    number: number("the desk is given a new one"),
  },
  "lessons.csv": { date: date("the lesson has no proper date"), points: zero, positives: zero, negatives: zero },
  "marks.csv": { mark: blank },
  "notes.csv": { kind: oneOf("quick", "detailed", "formF") },
  "question_marks.csv": { q_number: zero, mark: blank },
  "room.csv": { value: yesNo },
  "school_calendar.csv": {
    kind: oneOf("cycle", "public_holidays", "term", "day_off"),
    from: date("those dates aren't counted"),
    to: date("the last day isn't known here"),
    day: number("it's Day 1 here"),
  },
  "seating.csv": { seat_index: zero },
  "seating_prefs.csv": { type: oneOf("apart", "together", "front") },
  "settings.csv": { value: yesNo },
  "timetable.csv": { day: number("the lesson isn't on any day"), start: time("the lesson isn't shown"), end: time("the lesson isn't shown") },
  "timer_presets.csv": { reading_minutes: zero, writing_minutes: zero, display: oneOf("circle", "hourglass", "flip"), chime: yesNo },
};

/** `file`: its path, or only its name. */
const columnsOf = (file: string) => Object.entries(COLUMNS[file.slice(file.lastIndexOf("/") + 1)] ?? {});
const isBlank = (value: string | undefined) => (value ?? "").trim() === "";

/** Rows with their values as the app saves them. One that can't be read stays as it is. */
export function asSaved(file: string, rows: CsvRecord[]): CsvRecord[] {
  const columns = columnsOf(file);
  return rows.map((row) => {
    let out = row;
    for (const [name, column] of columns) {
      const value = row[name];
      const read = isBlank(value) ? value : (column.read(value) ?? value);
      if (read !== value) out = { ...out, [name]: read };
    }
    return out;
  });
}

/** A data file's rows (none for a file that isn't there). */
export const readRows = (file: string, text: string | null): CsvRecord[] => (text === null ? [] : asSaved(file, parseCsv(text)));

/** A value in a data file that the app can't read. */
export interface Unreadable {
  /** The row as Excel numbers it: the column names are row 1. */
  row: number;
  column: string;
  value: string;
  problem: string;
}

export function unreadableIn(file: string, text: string): Unreadable[] {
  const columns = columnsOf(file).filter(([, { problem }]) => problem);
  const isUnreadable = (column: Column, value: string | undefined) => !isBlank(value) && column.read(value!) === null;
  if (columns.length === 0 || !parseCsv(text).some((row) => columns.some(([name, column]) => isUnreadable(column, row[name])))) return [];
  // Read again with its blank rows, for the row numbers.
  const [names = [], ...rows] = Papa.parse<string[]>(text, { delimiter: delimiterOf(text) }).data;
  const at = new Map(names.map((name, i) => [name.trim(), i]));
  return rows.flatMap((cells, i) =>
    columns.flatMap(([name, column]) => {
      const value = cells[at.get(name) ?? -1];
      return isUnreadable(column, value) ? [{ row: i + 2, column: name, value: value.trim(), problem: column.problem! }] : [];
    }),
  );
}
