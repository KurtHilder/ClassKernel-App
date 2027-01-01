import { addDays, weekdayOf } from "../src/lib/dates";
import { schoolDay } from "../src/lib/schoolDays";
import { DEFAULT_SCHOOL_CALENDAR, SchoolCalendar } from "../src/lib/types";

// Two made-up calendars (.ics), written the way Outlook and school systems
// write them: a teacher's own, with lessons among other appointments, and a
// school's year calendar. Also for the pictures in the guide (scripts/screenshots).

/** A school with a cycle of 10 days, where every second Monday is Day 1. After the holidays, the school says which day it is. */
export const SCHOOL: SchoolCalendar = {
  ...DEFAULT_SCHOOL_CALENDAR,
  terms: [
    { name: "Term 1", from: "2027-01-13", to: "2027-03-19", day: 3 },
    { name: "Term 2", from: "2027-04-06", to: "2027-06-25", day: 7 },
    { name: "Term 3", from: "2027-07-20", to: "2027-10-01", day: 2 },
    { name: "Term 4", from: "2027-10-12", to: "2027-12-03", day: 2 },
  ],
  daysOff: [{ name: "Mid-term break", from: "2027-02-19", to: "2027-02-22" }],
};

const PERIODS = [["07:45", "08:30"], ["08:30", "09:15"], ["09:15", "10:00"], ["10:25", "11:10"], ["11:10", "11:55"], ["12:25", "13:10"], ["13:10", "13:55"]];
/** The teacher's lessons on each day of the cycle, by period. */
const LESSONS: Record<number, Record<number, string>> = {
  1: { 1: "10A PHSC", 2: "10A PHSC", 4: "12C PHSC", 6: "8D NS" },
  2: { 2: "11B PHSC", 3: "12C PHSC", 5: "10F PHSC", 7: "9E NS" },
  3: { 1: "12C PHSC", 2: "12C PHSC", 4: "10A PHSC", 5: "11B PHSC" },
  4: { 3: "10F PHSC", 4: "9E NS", 6: "11B PHSC", 7: "11B PHSC" },
  5: { 1: "8D NS", 3: "10A PHSC", 5: "12C PHSC" },
  6: { 1: "11B PHSC", 2: "10F PHSC", 4: "10A PHSC", 7: "12C PHSC" },
  7: { 2: "9E NS", 3: "12C PHSC", 5: "10A PHSC", 6: "10A PHSC" },
  8: { 1: "10F PHSC", 2: "10F PHSC", 4: "11B PHSC", 5: "8D NS" },
  9: { 3: "11B PHSC", 4: "12C PHSC", 6: "9E NS", 7: "10F PHSC" },
  10: { 1: "10A PHSC", 2: "12C PHSC", 3: "8D NS", 5: "11B PHSC" },
};
const ROOMS: Record<string, string> = { "12C PHSC": "Lab 2", "8D NS": "Lab 5" };

const compact = (date: string) => date.replace(/-/g, "");
const event = (lines: string[]) => ["BEGIN:VEVENT", "DTSTAMP:20270104T060000Z", ...lines, "END:VEVENT"];
const timed = (date: string, [start, end]: string[], title: string, place = "", notes = "") =>
  event([
    `UID:${date}-${start}@made-up`,
    `DTSTART;TZID=Africa/Johannesburg:${compact(date)}T${start.replace(":", "")}00`,
    `DTEND;TZID=Africa/Johannesburg:${compact(date)}T${end.replace(":", "")}00`,
    `SUMMARY:${title}`,
    ...(place ? [`LOCATION:${place}`] : []),
    ...(notes ? [`DESCRIPTION:${notes}`] : []),
  ]);
const allDay = (from: string, to: string, title: string) =>
  event([`UID:${from}-${title.replace(/\W/g, "")}@made-up`, `DTSTART;VALUE=DATE:${compact(from)}`, `DTEND;VALUE=DATE:${compact(addDays(to, 1))}`, `SUMMARY:${title}`]);
const file = (events: string[][]) => ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Made up//EN", ...events.flat(), "END:VCALENDAR", ""].join("\r\n");

/** The teacher's own calendar: every lesson of two terms, a meeting every week, a duty, and a few things that are nobody's business. */
export function teacherCalendar(): string {
  const events: string[][] = [timed("2027-01-20", ["16:30", "17:15"], "Dentist"), timed("2027-02-10", ["18:00", "20:00"], "Parents' evening G10", "Hall")];
  for (let date = SCHOOL.terms[0].from; date <= SCHOOL.terms[1].to; date = addDays(date, 1)) {
    const { day } = schoolDay(date, SCHOOL);
    if (day === null) continue;
    for (const [period, title] of Object.entries(LESSONS[day])) events.push(timed(date, PERIODS[Number(period) - 1], title, ROOMS[title] ?? "Lab 4", `Period ${period}`));
    if (weekdayOf(date) === 2) events.push(timed(date, ["14:15", "15:15"], "Department meeting", "Staff room"));
    if (day === 4) events.push(timed(date, ["10:00", "10:25"], "Break duty", "Quad"));
  }
  return file(events);
}

/** The school's year calendar: when the terms begin and end, the days off, and an evening out. */
export const schoolCalendarFile = (): string =>
  file([
    ...SCHOOL.terms.flatMap(({ name, from, to }) => [allDay(from, from, `${name} begins`), allDay(to, to, `${name} ends`)]),
    ...SCHOOL.daysOff.map(({ name, from, to }) => allDay(from, to, name)),
    allDay("2027-04-27", "2027-04-27", "Freedom Day"),
    timed("2027-03-05", ["18:00", "21:00"], "Music evening"),
  ]);
