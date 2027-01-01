// Reads calendars as Outlook, Google and school systems save them: .ics files
// (iCalendar, RFC 5545). What comes out is every event on each of its dates,
// with its times on the teacher's own clock.

import { dateOf, dayNumber, timeOf, weekdayOf } from "./dates";
import { isValidTimeZone } from "./time";

/** Something in a calendar, on one date. */
export interface CalendarEvent {
  title: string;
  place: string;
  /** What else it says. */
  notes: string;
  /** YYYY-MM-DD: the first day, and the last one of something that goes on for longer. */
  date: string;
  lastDate: string;
  /** HH:MM; "" for something that takes the whole day. */
  start: string;
  end: string;
}

export interface Calendar {
  /** What it calls itself; "" if it doesn't. */
  name: string;
  events: CalendarEvent[];
}

const DAY = 1440;

// ---------- lines ----------

/** One line: what it's about, what's said about that, and its value. */
interface Line {
  name: string;
  about: Record<string, string>;
  value: string;
}

function lineOf(text: string): Line | null {
  // (What stands in quotes can have a colon in it.)
  let isQuoted = false;
  let at = -1;
  for (let i = 0; i < text.length && at < 0; i++) {
    if (text[i] === '"') isQuoted = !isQuoted;
    else if (text[i] === ":" && !isQuoted) at = i;
  }
  if (at < 0) at = text.indexOf(":");
  if (at < 1) return null;
  const [name, ...about] = text.slice(0, at).match(/(?:"[^"]*"?|[^;"])+/g) ?? [];
  if (!name) return null;
  return {
    name: name.trim().toUpperCase(),
    about: Object.fromEntries(
      about.map((a) => {
        const is = a.indexOf("=");
        return [a.slice(0, is).trim().toUpperCase(), a.slice(is + 1).replace(/"/g, "").trim()];
      }),
    ),
    value: text.slice(at + 1),
  };
}

/** Text with its signs put back, and a web page's tags taken out: Google's notes have them. */
const textOf = (line: Line | undefined): string =>
  (line?.value ?? "")
    .replace(/\\([\\;,nN])/g, (_, sign: string) => (/n/i.test(sign) ? "\n" : sign))
    .replace(/<(?:br|\/p|\/div|\/li)\b[^>]*>/gi, "\n")
    .replace(/<\/?[a-z][^>]*>/gi, "")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .trim();

// ---------- clocks ----------

/**
 * A moment as the file writes it: minutes since 1970, by the clock of `zone`.
 * That's a place ("Africa/Johannesburg"), the minutes it's ahead of UTC, or ""
 * for any clock: as it's written.
 */
interface Moment {
  at: number;
  zone: string | number;
  /** Only a date. */
  isDate: boolean;
}

const offsets = new Map<string, number>();
const clocks = new Map<string, Intl.DateTimeFormat>();
/** How many minutes a place's clock is ahead of UTC at a moment (by UTC). */
function offsetOf(zone: string, at: number): number {
  // (A clock only changes on the hour, or half past.)
  const key = `${zone} ${Math.floor(at / 30)}`;
  const known = offsets.get(key);
  if (known !== undefined) return known;
  let clock = clocks.get(zone);
  if (!clock) {
    clock = new Intl.DateTimeFormat("en-US", { timeZone: zone, hourCycle: "h23", year: "numeric", month: "numeric", day: "numeric", hour: "numeric", minute: "numeric" });
    clocks.set(zone, clock);
  }
  const at30 = Math.floor(at / 30) * 30;
  const says = Object.fromEntries(clock.formatToParts(new Date(at30 * 60_000)).map((p) => [p.type, Number(p.value)]));
  const offset = Date.UTC(says.year, says.month - 1, says.day, says.hour, says.minute) / 60_000 - at30;
  offsets.set(key, offset);
  return offset;
}

/** The same moment by the teacher's clock. */
function onClock({ at, zone, isDate }: Moment, mine: string): number {
  if (isDate || zone === "" || zone === mine) return at;
  const utc = typeof zone === "number" ? at - zone : at - offsetOf(zone, at - offsetOf(zone, at));
  return utc + offsetOf(mine, utc);
}

/** Finds the place that a name of a time zone stands for, among those that the file explains. */
type FindZone = (name: string) => string | number;

const momentOf = (value: string, about: Record<string, string>, zoneOf: FindZone): Moment | null => {
  const m = /^(\d{4})(\d\d)(\d\d)(?:T(\d\d)(\d\d)\d{0,2}(Z?))?$/i.exec(value.trim());
  if (!m) return null;
  const day = dayNumber(`${m[1]}-${m[2]}-${m[3]}`);
  if (!Number.isFinite(day)) return null;
  if (m[4] === undefined) return { at: day * DAY, zone: "", isDate: true };
  return { at: day * DAY + Number(m[4]) * 60 + Number(m[5]), zone: m[6] ? 0 : about.TZID ? zoneOf(about.TZID) : "", isDate: false };
};
const momentsIn = (line: Line, zoneOf: FindZone): Moment[] =>
  // (An added date can come with how long it takes: 20270118T080000/PT45M.)
  line.value.split(",").flatMap((v) => momentOf(v.split("/")[0], line.about, zoneOf) ?? []);

/** "PT45M", "P1DT2H", "P2W" in minutes. */
function lengthOf(value: string): number {
  const m = /^\+?P(?:(\d+)W)?(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:\d+S)?)?$/i.exec(value.trim());
  if (!m) return 0;
  const [weeks, days, hours, minutes] = m.slice(1).map((n) => Number(n ?? 0));
  return (weeks * 7 + days) * DAY + hours * 60 + minutes;
}

// ---------- what repeats ----------

interface Rule {
  every: "DAILY" | "WEEKLY" | "MONTHLY" | "YEARLY";
  interval: number;
  count: number;
  until: Moment | null;
  /** The days of the week, and which one of them in the month: 1 for the first, -1 for the last, 0 for all. */
  days: Array<{ nth: number; weekday: number }>;
  monthDays: number[];
  months: number[];
  /** Which ones of those found in a month or a year count. */
  places: number[];
  weekStart: number;
}

const WEEKDAYS = ["MO", "TU", "WE", "TH", "FR", "SA", "SU"];

function ruleOf({ value, about }: Line, zoneOf: FindZone): Rule | null {
  const says = Object.fromEntries(value.split(";").map((part) => part.trim().toUpperCase().split("=")));
  const numbers = (key: string): number[] => (says[key] ?? "").split(",").filter(Boolean).map(Number).filter(Number.isFinite);
  const every = says.FREQ;
  if (every !== "DAILY" && every !== "WEEKLY" && every !== "MONTHLY" && every !== "YEARLY") return null;
  return {
    every,
    interval: Math.max(1, numbers("INTERVAL")[0] ?? 1),
    count: numbers("COUNT")[0] ?? Infinity,
    until: says.UNTIL ? momentOf(says.UNTIL, about, zoneOf) : null,
    days: [...(says.BYDAY ?? "").matchAll(/([+-]?\d+)?(MO|TU|WE|TH|FR|SA|SU)/g)].map((m) => ({ nth: Number(m[1] ?? 0), weekday: WEEKDAYS.indexOf(m[2]) })),
    monthDays: numbers("BYMONTHDAY"),
    months: numbers("BYMONTH"),
    places: numbers("BYSETPOS"),
    weekStart: Math.max(0, WEEKDAYS.indexOf(says.WKST ?? "MO")),
  };
}

const monthOf = (day: number): number => Number(dateOf(day).slice(5, 7));
const weekday = (day: number): number => weekdayOf(dateOf(day));

/** The days of one month (counted from January 1970) that a rule means. */
function daysInMonth(rule: Rule, month: number, first: number): number[] {
  const start = Date.UTC(1970, month, 1) / 86_400_000;
  const end = Date.UTC(1970, month + 1, 1) / 86_400_000;
  const all = Array.from({ length: end - start }, (_, i) => start + i);
  let days = all;
  if (rule.monthDays.length > 0) days = days.filter((d) => rule.monthDays.some((n) => d === (n > 0 ? start + n - 1 : end + n)));
  if (rule.days.length > 0) {
    days = days.filter((d) =>
      rule.days.some(({ nth, weekday: w }) => weekday(d) === w && (nth === 0 || (nth > 0 ? Math.floor((d - start) / 7) + 1 === nth : Math.floor((end - 1 - d) / 7) + 1 === -nth))),
    );
  }
  return rule.monthDays.length + rule.days.length > 0 ? days : all.filter((d) => dateOf(d).slice(8) === dateOf(first).slice(8));
}

/** The days that something repeats on, in order: from the `first` one to the `last` that matters. */
function* repeats(rule: Rule, first: number, last: number): Generator<number> {
  const { interval, months } = rule;
  const inMonth = (d: number) => months.length === 0 || months.includes(monthOf(d));
  const chosen = (days: number[]) => (rule.places.length > 0 ? rule.places.flatMap((n) => days[n > 0 ? n - 1 : days.length + n] ?? []).sort((a, b) => a - b) : days);
  const from = (days: number[]) => days.filter((d) => d >= first && d <= last);

  if (rule.every === "DAILY") {
    const isOn = (d: number) => rule.days.length === 0 || rule.days.some((x) => x.weekday === weekday(d));
    for (let d = first; d <= last; d += interval) if (isOn(d) && inMonth(d)) yield d;
  } else if (rule.every === "WEEKLY") {
    const place = (w: number) => (w - rule.weekStart + 7) % 7;
    const on = rule.days.length > 0 ? [...new Set(rule.days.map((x) => place(x.weekday)))].sort((a, b) => a - b) : [place(weekday(first))];
    for (let week = first - place(weekday(first)); week <= last; week += 7 * interval) yield* from(on.map((n) => week + n).filter(inMonth));
  } else {
    const [year, month] = dateOf(first).split("-").map(Number);
    const isYearly = rule.every === "YEARLY";
    const start = (year - 1970) * 12 + (isYearly ? 0 : month - 1);
    const end = (Number(dateOf(last).slice(0, 4)) - 1970) * 12 + 11;
    for (let m = start; m <= end; m += isYearly ? 12 * interval : interval) {
      // (Days of the week without a month: in all of them.)
      const its = isYearly ? (months.length > 0 ? [...months].sort((a, b) => a - b) : rule.days.length > 0 ? [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12] : [month]).map((n) => m + n - 1) : [m];
      yield* from(chosen(its.flatMap((n) => daysInMonth(rule, n, first)).filter(inMonth)));
    }
  }
}

// ---------- the file ----------

type Event = Map<string, Line[]>;

/** The events, the file's own name, and how it explains its time zones. */
function partsOf(text: string): { name: string; events: Event[]; zones: Map<string, number[]> } {
  const events: Event[] = [];
  const zones = new Map<string, number[]>();
  const open: string[] = [];
  let name = "";
  let zone = "";
  // A long line goes on in the next one, which then starts with a space.
  for (const raw of text.replace(/\r\n?/g, "\n").replace(/\n[ \t]/g, "").split("\n")) {
    const line = lineOf(raw);
    if (!line) continue;
    const within = open[open.length - 1];
    if (line.name === "BEGIN") {
      const what = line.value.trim().toUpperCase();
      open.push(what);
      if (what === "VEVENT") events.push(new Map());
      if (what === "VTIMEZONE") zone = "";
    } else if (line.name === "END") {
      open.pop();
    } else if (within === "VEVENT") {
      const event = events[events.length - 1];
      event.set(line.name, [...(event.get(line.name) ?? []), line]);
    } else if (within === "VTIMEZONE" && line.name === "TZID") {
      zone = line.value.replace(/"/g, "").trim();
      zones.set(zone, []);
    } else if ((within === "STANDARD" || within === "DAYLIGHT") && line.name === "TZOFFSETTO") {
      const m = /^([+-]?)(\d\d)(\d\d)/.exec(line.value.trim());
      if (m) zones.get(zone)?.push((m[1] === "-" ? -1 : 1) * (Number(m[2]) * 60 + Number(m[3])));
    } else if (within === "VCALENDAR" && line.name === "X-WR-CALNAME") {
      name ||= textOf(line);
    }
  }
  return { name, events, zones };
}

/** Finds time zones by the names in this file: a place, one behind an address, or one that the file explains (as Outlook does). */
function zonesBy(zones: Map<string, number[]>): FindZone {
  const known = new Map<string, string | number>();
  return (name) => {
    let zone = known.get(name);
    if (zone === undefined) {
      const place = name.split("/").slice(-3).join("/");
      const places = [name, place, name.split("/").slice(-2).join("/")];
      const ahead = new Set(zones.get(name) ?? []);
      // Where the clock changes with the seasons, and it isn't a place that's known, the times are as they're written.
      zone = places.find((p) => p.includes("/") && isValidTimeZone(p)) ?? (ahead.size === 1 ? [...ahead][0] : "");
      known.set(name, zone);
    }
    return zone;
  };
}

/**
 * What's in a calendar from one date to another, in order. `zone`: the
 * teacher's time zone. What was cancelled is left out.
 */
export function readIcs(text: string, { from, to, zone }: { from: string; to: string; zone: string }): Calendar {
  const parts = partsOf(text);
  const zoneOf = zonesBy(parts.zones);
  const [first, last] = [dayNumber(from), dayNumber(to)];
  const one = (event: Event, name: string): Line | undefined => event.get(name)?.[0];
  const moments = (event: Event, name: string): Moment[] => (event.get(name) ?? []).flatMap((l) => momentsIn(l, zoneOf));
  const clock = (m: Moment) => onClock(m, zone);

  // One of those that repeat can have been moved or cancelled by itself: then the others leave it out.
  const moved = new Map<string, Set<number>>();
  for (const event of parts.events) {
    const was = moments(event, "RECURRENCE-ID")[0];
    const id = one(event, "UID")?.value ?? "";
    if (was) moved.set(id, (moved.get(id) ?? new Set()).add(clock(was)));
  }

  const found: CalendarEvent[] = [];
  const seen = new Set<string>();
  for (const event of parts.events) {
    const begins = moments(event, "DTSTART")[0];
    const title = textOf(one(event, "SUMMARY")).replace(/\s+/g, " ");
    if (!begins || /^cancelled$/i.test(one(event, "STATUS")?.value.trim() ?? "") || /^(?:cancell?ed|gekanselleer): /i.test(title)) continue;
    const ends = moments(event, "DTEND")[0];
    const length = one(event, "DURATION");
    const whole = begins.isDate || /^true$/i.test(one(event, "X-MICROSOFT-CDO-ALLDAYEVENT")?.value.trim() ?? "");
    const takes = Math.max(0, ends ? clock(ends) - clock(begins) : length ? lengthOf(length.value) : whole ? DAY : 0);

    const isOne = event.has("RECURRENCE-ID");
    const rules = isOne ? [] : (event.get("RRULE") ?? []).flatMap((l) => ruleOf(l, zoneOf) ?? []);
    const [startDay, startTime] = [Math.floor(begins.at / DAY), begins.at % DAY];
    const starts = new Set([clock(begins)]);
    for (const rule of rules) {
      const until = rule.until && clock(rule.until) + (rule.until.isDate ? DAY - 1 : 0);
      let n = 0;
      for (const day of repeats(rule, startDay, last + 1)) {
        if (++n > rule.count) break;
        // (Something can have been on every day for years.)
        if (day < first - takes / DAY - 1) continue;
        const at = clock({ ...begins, at: day * DAY + startTime });
        if (until !== null && at > until) break;
        starts.add(at);
      }
    }
    if (!isOne) {
      for (const m of moments(event, "RDATE")) starts.add(clock(m.isDate && !begins.isDate ? { ...begins, at: m.at + startTime } : m));
      for (const m of moments(event, "EXDATE")) {
        // (Only a date: whatever is on that day.)
        if (m.isDate) for (const at of [...starts]) if (Math.floor(at / DAY) === m.at / DAY) starts.delete(at);
        starts.delete(clock(m));
      }
      for (const at of moved.get(one(event, "UID")?.value ?? "") ?? []) starts.delete(at);
    }

    const place = textOf(one(event, "LOCATION")).replace(/\s+/g, " ");
    const notes = textOf(one(event, "DESCRIPTION")).slice(0, 2000);
    for (const at of starts) {
      const day = Math.floor(at / DAY);
      const lastDay = Math.max(day, Math.floor((at + takes - 1) / DAY));
      if (lastDay < first || day > last) continue;
      const time = (minutes: number) => (whole ? "" : timeOf(((minutes % DAY) + DAY) % DAY));
      const e = { title, place, notes, date: dateOf(day), lastDate: dateOf(lastDay), start: time(at), end: time(at + takes) };
      const key = [e.date, e.lastDate, e.start, e.end, e.title, e.place].join("|");
      if (!seen.has(key)) found.push(e);
      seen.add(key);
    }
  }
  return { name: parts.name, events: found.sort((a, b) => a.date.localeCompare(b.date) || a.start.localeCompare(b.start) || a.title.localeCompare(b.title)) };
}
