import { describe, expect, it } from "vitest";
import { readIcs } from "./ics";

const SAST = "Africa/Johannesburg";
const YEAR = { from: "2027-01-01", to: "2027-12-31", zone: SAST };
/** A calendar with these events in it, each a list of its lines. */
const calendar = (events: string[][], head: string[] = []) =>
  ["BEGIN:VCALENDAR", "VERSION:2.0", ...head, ...events.flatMap((e) => ["BEGIN:VEVENT", ...e, "END:VEVENT"]), "END:VCALENDAR", ""].join("\r\n");
/** When each event is: "2027-01-18 08:00-08:45 10A". */
const whens = (text: string, range: Partial<typeof YEAR> = {}) =>
  readIcs(text, { ...YEAR, ...range }).events.map((e) => [e.date, e.lastDate !== e.date && `to ${e.lastDate}`, e.start && `${e.start}-${e.end}`, e.title].filter(Boolean).join(" "));
const datesOf = (text: string, range: Partial<typeof YEAR> = {}) => readIcs(text, { ...YEAR, ...range }).events.map((e) => e.date);

// As Outlook saves a calendar (File → Save Calendar).
const OUTLOOK = [
  "METHOD:PUBLISH",
  "X-WR-CALNAME:Calendar",
  "BEGIN:VTIMEZONE",
  "TZID:South Africa Standard Time",
  "BEGIN:STANDARD",
  "DTSTART:16010101T000000",
  "TZOFFSETFROM:+0200",
  "TZOFFSETTO:+0200",
  "END:STANDARD",
  "END:VTIMEZONE",
];
const TZ = ';TZID="South Africa Standard Time"';

describe("reading a calendar", () => {
  it("reads Outlook's: its own names for time zones, lessons every second week, and reminders left alone", () => {
    const text = calendar(
      [
        [
          "CLASS:PUBLIC",
          "DESCRIPTION:\\n",
          `DTEND${TZ}:20270118T084500`,
          "DTSTAMP:20270104T071243Z",
          `DTSTART${TZ}:20270118T080000`,
          "LOCATION:Lab 2",
          "RRULE:FREQ=WEEKLY;UNTIL=20270301T060000Z;INTERVAL=2;BYDAY=MO",
          "SUMMARY;LANGUAGE=en-za:10A PHSC",
          "UID:040000008200E00074C5B7101A82E008",
          "BEGIN:VALARM",
          "TRIGGER:-PT15M",
          "DESCRIPTION:Reminder",
          "SUMMARY:Reminder",
          "END:VALARM",
        ],
      ],
      OUTLOOK,
    );
    const { name, events } = readIcs(text, YEAR);
    expect(name).toBe("Calendar");
    expect(whens(text)).toEqual(["2027-01-18 08:00-08:45 10A PHSC", "2027-02-01 08:00-08:45 10A PHSC", "2027-02-15 08:00-08:45 10A PHSC", "2027-03-01 08:00-08:45 10A PHSC"]);
    expect(events[0]).toEqual({ title: "10A PHSC", place: "Lab 2", notes: "", date: "2027-01-18", lastDate: "2027-01-18", start: "08:00", end: "08:45" });
  });

  it("reads Google's: single events by UTC, and whole days", () => {
    const text = calendar([
      ["DTSTART:20270120T070000Z", "DTEND:20270120T074500Z", "UID:1@google.com", "SUMMARY:11B"],
      ["DTSTART;VALUE=DATE:20270319", "DTEND;VALUE=DATE:20270406", "SUMMARY:School holidays"],
      ["DTSTART;VALUE=DATE:20270121", "SUMMARY:Day 4"],
    ]);
    expect(whens(text)).toEqual(["2027-01-20 09:00-09:45 11B", "2027-01-21 Day 4", "2027-03-19 to 2027-04-05 School holidays"]);
  });

  it("puts long lines together, and the signs in them back", () => {
    const text = calendar([
      ["DTSTART:20270120T080000", "DURATION:PT1H30M", "SUMMARY:10A\\, Physical", "  Sciences\\; Lab 2", "DESCRIPTION:Period: 3\\nTeacher:", "  me<br>Room <b>Lab 2</b> &amp; store", "LOCATION:Lab \\\\ 2"],
    ]);
    expect(readIcs(text, YEAR).events[0]).toMatchObject({
      title: "10A, Physical Sciences; Lab 2",
      notes: "Period: 3\nTeacher: me\nRoom Lab 2 & store",
      place: "Lab \\ 2",
      start: "08:00",
      end: "09:30",
    });
  });

  it("leaves out what was cancelled, and dates that were taken out of a series", () => {
    const text = calendar([
      ["DTSTART;TZID=Africa/Johannesburg:20270118T080000", "DURATION:PT45M", "RRULE:FREQ=WEEKLY;COUNT=5", "EXDATE;TZID=Africa/Johannesburg:20270125T080000", "EXDATE:20270201T060000Z", "UID:a", "SUMMARY:10A"],
      ["RECURRENCE-ID;TZID=Africa/Johannesburg:20270208T080000", "DTSTART;TZID=Africa/Johannesburg:20270209T100000", "DURATION:PT45M", "UID:a", "SUMMARY:10A"],
      ["RECURRENCE-ID;TZID=Africa/Johannesburg:20270215T080000", "DTSTART;TZID=Africa/Johannesburg:20270215T080000", "DURATION:PT45M", "UID:a", "SUMMARY:10A", "STATUS:CANCELLED"],
      ["DTSTART:20270120T080000", "DURATION:PT45M", "SUMMARY:Canceled: 10A"],
    ]);
    expect(whens(text)).toEqual(["2027-01-18 08:00-08:45 10A", "2027-02-09 10:00-10:45 10A"]);
  });

  it("takes dates out that are given without a time, and adds others", () => {
    const text = calendar([["DTSTART:20270118T080000", "DURATION:PT45M", "RRULE:FREQ=DAILY;COUNT=4", "EXDATE;VALUE=DATE:20270119", "RDATE:20270301T080000,20270302T100000/PT45M", "SUMMARY:10A"]]);
    expect(whens(text)).toEqual(["2027-01-18", "2027-01-20", "2027-01-21", "2027-03-01"].map((d) => `${d} 08:00-08:45 10A`).concat("2027-03-02 10:00-10:45 10A"));
  });

  it("counts everything that repeats from its first date, and shows what falls in the time asked for", () => {
    const text = calendar([["DTSTART:20260112T080000", "DURATION:PT45M", "RRULE:FREQ=WEEKLY;INTERVAL=2;COUNT=30;BYDAY=MO,WE", "SUMMARY:x"]]);
    // 30 lessons in 15 fortnights: the last is on 29 July 2026.
    expect(datesOf(text, { from: "2026-07-20", to: "2026-12-31" })).toEqual(["2026-07-27", "2026-07-29"]);
  });

  it("knows the first Monday of the month, the last Friday and a day that comes back every year", () => {
    const range = { from: "2027-01-01", to: "2027-04-30" };
    const every = (rule: string, from = "20260105T140000") => datesOf(calendar([[`DTSTART:${from}`, "DURATION:PT1H", `RRULE:${rule}`, "SUMMARY:x"]]), range);
    expect(every("FREQ=MONTHLY;BYDAY=1MO")).toEqual(["2027-01-04", "2027-02-01", "2027-03-01", "2027-04-05"]);
    expect(every("FREQ=MONTHLY;BYDAY=-1FR")).toEqual(["2027-01-29", "2027-02-26", "2027-03-26", "2027-04-30"]);
    expect(every("FREQ=MONTHLY;BYDAY=MO,TU,WE,TH,FR;BYSETPOS=-1")).toEqual(["2027-01-29", "2027-02-26", "2027-03-31", "2027-04-30"]);
    expect(every("FREQ=MONTHLY;BYMONTHDAY=31")).toEqual(["2027-01-31", "2027-03-31"]);
    expect(every("FREQ=MONTHLY", "20260131T140000")).toEqual(["2027-01-31", "2027-03-31"]);
    expect(every("FREQ=YEARLY", "20200427T140000")).toEqual(["2027-04-27"]);
    expect(every("FREQ=YEARLY;BYMONTH=3;BYDAY=3SU", "20200315T140000")).toEqual(["2027-03-21"]);
  });

  it("starts a fortnight where the file says that weeks start", () => {
    const every = (weekStart: string) => datesOf(calendar([["DTSTART:20270119T080000", "DURATION:PT1H", `RRULE:FREQ=WEEKLY;INTERVAL=2;COUNT=4;BYDAY=TU,SU;WKST=${weekStart}`, "SUMMARY:x"]]));
    expect(every("MO")).toEqual(["2027-01-19", "2027-01-24", "2027-02-02", "2027-02-07"]);
    expect(every("SU")).toEqual(["2027-01-19", "2027-01-31", "2027-02-02", "2027-02-14"]);
  });

  it("goes by the clock of the place it's in, and by the teacher's own", () => {
    const at = (about: string, head: string[] = []) => whens(calendar([[`DTSTART${about}`, "DURATION:PT1H", "SUMMARY:x"]], head));
    expect(at(";TZID=Europe/London:20270120T080000")).toEqual(["2027-01-20 10:00-11:00 x"]);
    expect(at(";TZID=Europe/London:20270720T080000")).toEqual(["2027-07-20 09:00-10:00 x"]);
    expect(at(";TZID=/freeassociation.sourceforge.net/Africa/Johannesburg:20270120T080000")).toEqual(["2027-01-20 08:00-09:00 x"]);
    expect(at(";TZID=America/Argentina/Buenos_Aires:20270120T080000")).toEqual(["2027-01-20 13:00-14:00 x"]);
    // No place by that name, and nothing about it in the file: as it's written.
    expect(at(";TZID=Our school:20270120T080000")).toEqual(["2027-01-20 08:00-09:00 x"]);
    // 23:30 by UTC is the next day here.
    expect(at(":20270120T223000Z")).toEqual(["2027-01-21 00:30-01:30 x"]);
  });

  it("keeps lessons at their time when the clocks change", () => {
    const text = calendar([["DTSTART;TZID=Europe/London:20270322T080000", "DURATION:PT1H", "RRULE:FREQ=WEEKLY;COUNT=2", "SUMMARY:x"]]);
    expect(whens(text, { zone: "Europe/London" })).toEqual(["2027-03-22 08:00-09:00 x", "2027-03-29 08:00-09:00 x"]);
    expect(whens(text)).toEqual(["2027-03-22 10:00-11:00 x", "2027-03-29 09:00-10:00 x"]);
  });

  it("has something twice in a file only once, and lasts over midnight", () => {
    const one = ["DTSTART:20270120T080000", "DTEND:20270120T084500", "SUMMARY:10A"];
    expect(whens(calendar([one, one]))).toHaveLength(1);
    expect(whens(calendar([["DTSTART:20270120T180000", "DTEND:20270122T120000", "SUMMARY:Camp"]]))).toEqual(["2027-01-20 to 2027-01-22 18:00-12:00 Camp"]);
    expect(whens(calendar([["DTSTART:20270120T180000", "DTEND:20270121T000000", "SUMMARY:Play"]]))).toEqual(["2027-01-20 18:00-00:00 Play"]);
  });

  it("isn't put off by what it doesn't know, or by a file that's been cut short", () => {
    const text = "BEGIN:VCALENDAR\nrubbish\n:\nBEGIN:VEVENT\nDTSTART:soon\nSUMMARY:?\nEND:VEVENT\nBEGIN:VEVENT\nDTSTART:20270120T0800\nSUMMARY:10A\nRRULE:FREQ=HOURLY";
    expect(whens(text)).toEqual(["2027-01-20 08:00-08:00 10A"]);
    expect(readIcs("", YEAR)).toEqual({ name: "", events: [] });
  });
});
