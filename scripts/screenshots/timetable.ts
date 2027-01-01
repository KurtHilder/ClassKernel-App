import { Page } from "@playwright/test";
import { schoolCalendarFile, teacherCalendar } from "../../e2e/calendars";
import { classTab, nav } from "../../e2e/fixtures";
import { modal } from "./camera";

// A teacher's classes and calendars, for the pictures of the timetable. All of it is made up.

const CLASSES = [
  ["8D-NS", "8", "Natural Sciences", "Lab 5", "Green"],
  ["12C-Science", "12", "Physical Sciences", "Lab 2", "Orange"],
  ["11B-Science", "11", "Physical Sciences", "Lab 4", "Purple"],
  ["10F-Science", "10", "Physical Sciences", "Lab 4", "Teal"],
  ["10A-Science", "10", "Physical Sciences", "Lab 4", "Blue"],
];

/** The clock of the page. */
export const at = (page: Page, time: string) => page.clock.setFixedTime(new Date(`${time}:00+02:00`));
/** Day 6 of the cycle, in the second lesson. */
export const MONDAY = "2027-01-18T08:52";

/** The classes that have lessons in the calendar, but for one. */
export async function addClasses(page: Page) {
  for (const [name, grade, subject, room, colour] of CLASSES) {
    await nav(page, "Home");
    await page.locator("main").getByRole("button", { name: "New class" }).click();
    for (const [i, text] of [name, grade, subject, room].entries()) await modal(page).locator("input").nth(i).fill(text);
    await modal(page).locator("button.primary").click();
    await classTab(page, "Details");
    await page.locator(`main button.swatch[title*='${colour}']`).first().click();
  }
}

/** Give the page that reads calendars the teacher's own one and the school's. */
export async function readCalendars(page: Page) {
  const file = (name: string, text: string) => ({ name, mimeType: "text/calendar", buffer: Buffer.from(text) });
  await page.getByTestId("calendar-files").setInputFiles([file("My calendar.ics", teacherCalendar()), file("School calendar 2027.ics", schoolCalendarFile())]);
  await page.locator(".tt-review").waitFor();
}
