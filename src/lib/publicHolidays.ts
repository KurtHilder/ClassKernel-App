// South Africa's public holidays, worked out for any year from the Public
// Holidays Act 36 of 1994. When one is on a Sunday, the Monday after it is a
// public holiday too. Days that the President declares once, such as for an
// election, can't be known here: the teacher adds those as other days off.

import { addDays, weekdayOf } from "./dates";

const SAME_DATE: Array<[string, string]> = [
  ["01-01", "New Year's Day"],
  ["03-21", "Human Rights Day"],
  ["04-27", "Freedom Day"],
  ["05-01", "Workers' Day"],
  ["06-16", "Youth Day"],
  ["08-09", "National Women's Day"],
  ["09-24", "Heritage Day"],
  ["12-16", "Day of Reconciliation"],
  ["12-25", "Christmas Day"],
  ["12-26", "Day of Goodwill"],
];

/** Easter Sunday (the "anonymous" Gregorian reckoning). */
export function easter(year: number): string {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = (19 * a + b - Math.floor(b / 4) - Math.floor((b - Math.floor((b + 8) / 25) + 1) / 3) + 15) % 30;
  const e = (32 + 2 * (b % 4) + 2 * Math.floor(c / 4) - d - (c % 4)) % 7;
  const f = d + e - 7 * Math.floor((a + 11 * d + 22 * e) / 451) + 114;
  return `${year}-${String(Math.floor(f / 31)).padStart(2, "0")}-${String((f % 31) + 1).padStart(2, "0")}`;
}

const years = new Map<number, Map<string, string>>();

/** A year's public holidays: what each is called, by its date, from the first to the last. */
export function publicHolidays(year: number): Map<string, string> {
  const known = years.get(year);
  if (known) return known;
  const sunday = easter(year);
  const all: Array<[string, string]> = [
    ...SAME_DATE.map(([date, name]): [string, string] => [`${year}-${date}`, name]),
    [addDays(sunday, -2), "Good Friday"],
    [addDays(sunday, 1), "Family Day"],
  ];
  const found = new Map<string, string>();
  // (In 2008 Good Friday was on Human Rights Day.)
  for (const [date, name] of all.sort(([a], [b]) => a.localeCompare(b))) found.set(date, found.has(date) ? `${found.get(date)} and ${name}` : name);
  for (const [date, name] of [...found]) if (weekdayOf(date) === 6 && !found.has(addDays(date, 1))) found.set(addDays(date, 1), `${name} (observed)`);
  const sorted = new Map([...found].sort(([a], [b]) => a.localeCompare(b)));
  years.set(year, sorted);
  return sorted;
}

/** The public holiday on a date: "" if there's none. */
export const publicHolidayOn = (date: string): string => publicHolidays(Number(date.slice(0, 4))).get(date) ?? "";
