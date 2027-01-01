// The terms and the days off in a school's calendar: "Term 1 begins", "School
// closes", "Half-term", "No school". Schools write these in their own words, so
// what's found is shown to the teacher, who can put it right, before it's used.

import { addDays, dayNumber, weekdayOf } from "./dates";
import { CalendarEvent } from "./ics";
import { publicHolidayOn } from "./publicHolidays";
import { DayOff, Term } from "./types";

/** Terms have no number for their first day yet: 0, unless the calendar says. */
export interface FoundTerms {
  terms: Term[];
  daysOff: DayOff[];
}

const TERM = "(?:term|kwartaal)";
const NUMBER = "(?:\\s*(\\d|i{1,3}|iv|one|two|three|four))?";
const YEAR = "(?:,?\\s*(?:of\\s*)?20\\d\\d)?";
const SCHOOL = "(?:(?:the )?(?:school|schools|skool|skole|college|campus|classes|lessons|academic year|school year))";
const PUPILS = "(?:(?:all )?(?:pupils|learners|students|boys|girls|scholars|leerders))";

const STARTS = [
  new RegExp(`^(?:(?:the )?(?:first|1st) day|start|beginning|commencement|opening) (?:of|for) (?:the )?(?:(?:new )?${TERM}${NUMBER}|${SCHOOL})\\b`, "i"),
  new RegExp(`^${TERM}${NUMBER}${YEAR}\\s*[:–-]?\\s*(?:begins?|starts?|commences?|opens?|resumes?|re-?opens?|first day)\\b`, "i"),
  new RegExp(`^${SCHOOL} (?:begins?|starts?|commences?|opens?|resumes?|re-?opens?)\\b(?:.*?\\b${TERM}${NUMBER})?`, "i"),
  new RegExp(`^(?:${PUPILS} (?:return|back)|back to school|return to school|skole? (?:begin|open))\\b(?:.*?\\b${TERM}${NUMBER})?`, "i"),
];
const ENDS = [
  new RegExp(`^(?:(?:the )?last day|end|close|closing) (?:of|for) (?:the )?(?:${TERM}${NUMBER}|${SCHOOL})\\b`, "i"),
  new RegExp(`^${TERM}${NUMBER}${YEAR}\\s*[:–-]?\\s*(?:ends?|closes?|finishes|concludes|last day)\\b`, "i"),
  new RegExp(`^${SCHOOL} (?:ends?|closes?|breaks? up|finishes|sluit)\\b(?:.*?\\b${TERM}${NUMBER})?`, "i"),
  new RegExp(`^${PUPILS} (?:break up|last day)\\b(?:.*?\\b${TERM}${NUMBER})?`, "i"),
];
const WHOLE_TERM = new RegExp(`^${TERM}${NUMBER}${YEAR}$`, "i");
const HOLIDAYS = /^(?:(?:the|school|public school|term|[a-z]+(?:\/[a-z]+)?|20\d\d) )*(?:holidays?|vacation|recess|vakansie)(?: \(.*\)| (?:begins?|starts?))?$/i;
const MID_TERM = /\b(?:half|mid)[ -]?term\b|\bmid-?terms? break\b|\blong weekend\b|\blang naweek\b/i;
const NO_SCHOOL = /\b(?:no (?:school|classes|lessons)(?! uniform)|school(?:s| is| will be)? closed|(?:pupils?'?|learners?'?|students?'?|boys'?|girls'?)[ -]?(?:free|off)\b|(?:special |extra )?school holiday|public holiday|geen skool)/i;

/** What isn't about all of the pupils: a grade by itself, the staff, the boarders, or other things that start and end. */
function isForSome(title: string): boolean {
  if (/\b(?:staff|teachers?|educators?|personeel|board(?:er|ing)s?|hostel|matrics?|new (?:pupils|learners|students|boys|girls)|exams?|examinations?|tests?|marks?|reports?|applications?|registrations?|sports?|uniform|after-?care|library|tuck ?shop|office)\b/i.test(title)) return !NO_SCHOOL.test(title);
  const grades = [...title.matchAll(/\b(?:grades?|gr|g)\.?\s*(\d{1,2})(?:\s*(?:-|–|to|tot)\s*(?:grade|gr|g)?\.?\s*(\d{1,2}))?/gi)];
  return grades.length > 0 && !grades.some((m) => m[2] && Number(m[2]) - Number(m[1]) > 1);
}

const numberOf = (text: string | undefined): number => {
  const t = (text ?? "").toLowerCase();
  return Number(t) || ["", "i", "ii", "iii", "iv"].indexOf(t) || ["", "one", "two", "three", "four"].indexOf(t);
};
const matchIn = (ways: RegExp[], title: string): number | null => {
  for (const way of ways) {
    const m = way.exec(title);
    if (m) return Math.max(0, numberOf(m[1]));
  }
  return null;
};

const isWeekend = (date: string) => weekdayOf(date) > 4;
/** The same date, or the next weekday; or the last one before it. */
const onWeekday = (date: string, by: 1 | -1): string => (isWeekend(date) ? onWeekday(addDays(date, by), by) : date);
const daysBetween = (a: string, b: string): number => dayNumber(b) - dayNumber(a);

interface Edge {
  date: string;
  /** The term's number: 0 if it isn't said. */
  n: number;
  /** Only known from the holidays before or after it. */
  isGuess: boolean;
}

/** One for those that are a few days from each other: "Pupils return" and "Term 2 begins". The one that has the term's number is the best. */
function eachOnce(edges: Edge[]): Edge[] {
  const found: Edge[] = [];
  const worth = (e: Edge) => (e.isGuess ? 0 : e.n > 0 ? 2 : 1);
  for (const e of edges.sort((a, b) => a.date.localeCompare(b.date))) {
    const before = found[found.length - 1];
    if (!before || daysBetween(before.date, e.date) > 6) found.push(e);
    else if (worth(e) > worth(before)) found[found.length - 1] = e;
  }
  return found;
}

/** The terms, and the days off in them, that a calendar names. */
export function termsIn(events: CalendarEvent[]): FoundTerms {
  const starts: Edge[] = [];
  const ends: Edge[] = [];
  const off: DayOff[] = [];
  /** A break in a term that only its first day, or its last one, is known of. */
  let open: DayOff | null = null;

  for (const e of [...events].sort((a, b) => a.date.localeCompare(b.date))) {
    const title = e.title.replace(/[*!]+/g, "").trim();
    if (!title || title.length > 90 || isForSome(title)) continue;
    const length = daysBetween(e.date, e.lastDate) + 1;

    if (MID_TERM.test(title)) {
      if (/\b(?:closes?|break up|breaks up)\b/i.test(title) && length === 1) open = { name: title, from: onWeekday(addDays(e.date, 1), 1), to: "" };
      else if (/\b(?:ends?|eindig)\b/i.test(title) && open) {
        off.push({ ...open, to: e.lastDate });
        open = null;
      } else if (/\b(?:re-?opens?|resumes?|returns?|back|begins after)\b/i.test(title)) {
        if (open) off.push({ ...open, to: onWeekday(addDays(e.date, -1), -1) });
        open = null;
      } else if (/\b(?:begins?|starts?)\b/i.test(title) && length === 1) open = { name: title.replace(/\s*\b(?:begins?|starts?)\b.*$/i, ""), from: e.date, to: "" };
      else if (length < 15) off.push({ name: title, from: e.date, to: e.lastDate });
      continue;
    }
    const whole = WHOLE_TERM.exec(title);
    if (whole && length > 13) {
      starts.push({ date: e.date, n: Math.max(0, numberOf(whole[1])), isGuess: false });
      ends.push({ date: e.lastDate, n: Math.max(0, numberOf(whole[1])), isGuess: false });
      continue;
    }
    if (HOLIDAYS.test(title) && length > 4) {
      ends.push({ date: onWeekday(addDays(e.date, -1), -1), n: 0, isGuess: true });
      starts.push({ date: onWeekday(addDays(e.lastDate, 1), 1), n: 0, isGuess: true });
      continue;
    }
    const start = matchIn(STARTS, title);
    if (start !== null && length < 8) {
      // "School re-opens" a few days after it closed for half-term isn't a new term.
      if (open && daysBetween(open.from, e.date) < 12 && start === 0) {
        off.push({ ...open, to: onWeekday(addDays(e.date, -1), -1) });
        open = null;
      } else starts.push({ date: onWeekday(e.date, 1), n: start, isGuess: false });
      continue;
    }
    const end = matchIn(ENDS, title);
    if (end !== null && length < 8) {
      ends.push({ date: onWeekday(e.date, -1), n: end, isGuess: false });
      continue;
    }
    if (NO_SCHOOL.test(title) && length < 15) off.push({ name: title, from: e.date, to: e.lastDate });
  }
  if (open) off.push({ ...open, to: open.from });

  const terms: Term[] = [];
  const ending = eachOnce(ends);
  const starting = eachOnce(starts);
  starting.forEach(({ date, n }, i) => {
    const until = starting[i + 1]?.date ?? "9999";
    const end = ending.find((e) => e.date > date && e.date < until && daysBetween(date, e.date) > 13);
    const inYear = terms.filter((t) => t.from.slice(0, 4) === date.slice(0, 4)).length;
    // (Without a last day, and with another start soon after, it was something else.)
    if (end || until === "9999" || daysBetween(date, until) > 120) terms.push({ name: `Term ${n || end?.n || inYear + 1}`, from: date, to: end?.date ?? "", day: 0 });
  });

  const isInTerm = (d: DayOff) => terms.length === 0 || terms.some((t) => d.from <= (t.to || "9999") && d.to >= t.from);
  /** A weekend or a public holiday is a day off by itself. */
  const isNew = (d: DayOff) => Array.from({ length: daysBetween(d.from, d.to) + 1 }, (_, i) => addDays(d.from, i)).some((date) => !isWeekend(date) && !publicHolidayOn(date));
  const daysOff = off
    .filter((d, i) => isInTerm(d) && isNew(d) && !off.some((x, j) => x !== d && x.from <= d.from && x.to >= d.to && (j < i || x.from < d.from || x.to > d.to)))
    .sort((a, b) => a.from.localeCompare(b.from));
  return { terms, daysOff };
}
