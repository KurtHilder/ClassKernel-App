import { describe, expect, it } from "vitest";
import { termsIn } from "./calendarTerms";
import { CalendarEvent } from "./ics";

/** "2027-01-13 Term 1 begins", or "2027-02-19 to 2027-02-22 Half-term". */
const event = (line: string): CalendarEvent => {
  const m = /^(\S+)(?: to (\S+))? (.*)$/.exec(line)!;
  return { title: m[3], place: "", notes: "", date: m[1], lastDate: m[2] ?? m[1], start: "", end: "" };
};
const found = (...lines: string[]) => {
  const { terms, daysOff } = termsIn(lines.map(event));
  return { terms: terms.map((t) => `${t.name}: ${t.from} to ${t.to || "?"}`), off: daysOff.map((d) => `${d.name}: ${d.from}${d.to !== d.from ? ` to ${d.to}` : ""}`) };
};

const FOUR_TERMS = ["Term 1: 2027-01-13 to 2027-03-19", "Term 2: 2027-04-06 to 2027-06-25", "Term 3: 2027-07-20 to 2027-09-17", "Term 4: 2027-10-05 to 2027-12-03"];

describe("the terms in a school's calendar", () => {
  it("knows them by where they begin and end", () => {
    const lines = ["2027-01-13 Term 1 begins", "2027-03-19 Term 1 ends", "2027-04-06 TERM 2 COMMENCES", "2027-06-25 End of Term 2", "2027-07-20 First day of Term 3", "2027-09-17 Last day of Term 3", "2027-10-05 Term 4 starts for all pupils", "2027-12-03 Term 4 closes"];
    expect(found(...lines)).toEqual({ terms: FOUR_TERMS, off: [] });
  });

  it("knows them by when the school opens and closes", () => {
    const lines = ["2027-01-13 Schools open", "2027-03-19 School closes at 12:00", "2027-04-06 School re-opens", "2027-06-25 School breaks up", "2027-07-20 All boys return", "2027-09-17 School closes", "2027-10-05 Back to school", "2027-12-03 Last day of school"];
    expect(found(...lines).terms).toEqual(FOUR_TERMS);
  });

  it("knows them as one long thing, or by the holidays between them", () => {
    expect(found("2027-01-13 to 2027-03-19 Term 1", "2027-04-06 to 2027-06-25 Term 2 2027").terms).toEqual(FOUR_TERMS.slice(0, 2));
    expect(found("2027-01-13 Term 1 begins", "2027-03-20 to 2027-04-05 April holidays", "2027-06-26 to 2027-07-19 School Holidays", "2027-09-17 End of Term 3").terms).toEqual(FOUR_TERMS.slice(0, 3));
  });

  it("isn't confused by what's for some of them only, nor by other things that begin and end", () => {
    const noise = [
      "2027-01-08 Staff return",
      "2027-01-11 Term 1 starts for staff",
      "2027-01-12 Term 1 begins for Grade 8",
      "2027-01-12 Boarders return",
      "2027-02-01 Exams begin",
      "2027-02-15 Term 1 reports",
      "2027-02-26 End of Term 1 marks",
      "2027-03-01 Camp starts",
      "2027-03-12 School play opens",
      "2027-05-10 to 2027-05-14 Mid-year exams",
      "2027-04-20 Term 2 sport starts",
      "2027-10-15 Matric: last day of school",
    ];
    const lines = ["2027-01-13 Term 1 begins (Grades 8 to 12)", "2027-03-19 Term 1 ends", "2027-04-06 Pupils return", "2027-04-07 Term 2 begins", "2027-06-25 School closes"];
    expect(found(...lines, ...noise).terms).toEqual(["Term 1: 2027-01-13 to 2027-03-19", "Term 2: 2027-04-07 to 2027-06-25"]);
  });

  it("has a term without a last day if the calendar doesn't say", () => {
    expect(found("2027-01-13 Term 1 begins").terms).toEqual(["Term 1: 2027-01-13 to ?"]);
    expect(found("2027-01-18 10A", "2027-01-19 Dentist")).toEqual({ terms: [], off: [] });
  });

  it("starts on a weekday", () => {
    expect(found("2027-04-04 School opens", "2027-06-26 School closes").terms).toEqual(["Term 1: 2027-04-05 to 2027-06-25"]);
  });
});

describe("the days off in a school's calendar", () => {
  const TERM = ["2027-01-13 Term 1 begins", "2027-03-19 Term 1 ends"];
  it("has the breaks in a term", () => {
    expect(found(...TERM, "2027-02-19 to 2027-02-22 Half-term").off).toEqual(["Half-term: 2027-02-19 to 2027-02-22"]);
    expect(found(...TERM, "2027-02-19 Mid-term break begins", "2027-02-22 Mid-term break ends").off).toEqual(["Mid-term break: 2027-02-19 to 2027-02-22"]);
    // It closes on the Thursday, after the lessons, and opens on the Tuesday.
    expect(found(...TERM, "2027-02-18 School closes for half term", "2027-02-23 School re-opens")).toEqual({ terms: ["Term 1: 2027-01-13 to 2027-03-19"], off: ["School closes for half term: 2027-02-19 to 2027-02-22"] });
    expect(found(...TERM, "2027-02-18 School closes for half term", "2027-02-23 Return from half term").off).toEqual(["School closes for half term: 2027-02-19 to 2027-02-22"]);
    expect(found(...TERM, "2027-02-19 Half term starts").off).toEqual(["Half term: 2027-02-19"]);
  });

  it("has single days, but not the public holidays that ClassKernel knows itself", () => {
    const lines = ["2027-02-05 Staff development day (no school)", "2027-03-15 School closed", "2027-03-18 Special school holiday", "2027-03-08 Public holiday: election day", "2027-03-22 Public holiday", "2027-02-10 No school uniform today", "2027-02-12 Sports day"];
    expect(found("2027-01-13 Term 1 begins", "2027-03-25 Term 1 ends", ...lines).off).toEqual(["Staff development day (no school): 2027-02-05", "Public holiday: election day: 2027-03-08", "School closed: 2027-03-15", "Special school holiday: 2027-03-18"]);
  });

  it("has each once, and none in the holidays", () => {
    expect(found(...TERM, "2027-02-19 to 2027-02-22 Half-term", "2027-02-22 No school", "2027-03-29 No school").off).toEqual(["Half-term: 2027-02-19 to 2027-02-22"]);
  });
});
